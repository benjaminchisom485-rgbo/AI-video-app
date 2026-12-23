import { randomBytes, randomUUID } from 'node:crypto'
import { and, count, desc, eq, gt, inArray, ne } from 'drizzle-orm'
import { db } from '@/lib/db'
import { paymentEvents, payments, subscriptions } from '@/lib/db/schema'
import { getPlan } from '@/lib/plans'

export type PaymentRow = typeof payments.$inferSelect
export type SubscriptionRow = typeof subscriptions.$inferSelect
export type VerificationSource = 'checkout' | 'callback' | 'poll' | 'webhook' | 'system'

export type VerificationVerdict =
  | 'paid'
  | 'amount_mismatch'
  | 'failed'
  | 'pending'
  | 'reference_mismatch'
  | 'unverified'
  | 'error'

export const BANK_ACCOUNT_NUMBER = '8034051759'
export const BANK_ACCOUNT_NAME = 'Benjamin Chukwuniwke'
export const BANK_NAME = 'OPay Digital Services'
export const OWNER_WHATSAPP = '2348034051759'

export const OPEN_STATUSES = ['pending', 'awaiting_transfer', 'confirming']
const TERMINAL_FAILURE_STATUSES = ['failed', 'cancelled', 'expired']
const VERIFY_THROTTLE_MS = 4000

export function isOpenPaymentStatus(status: string) {
  return OPEN_STATUSES.includes(status)
}

export function isTerminalPaymentStatus(status: string) {
  return status === 'paid' || TERMINAL_FAILURE_STATUSES.includes(status)
}

export async function logPaymentEvent(
  reference: string,
  type: string,
  source: string,
  detail?: Record<string, unknown> | null,
) {
  try {
    await db.insert(paymentEvents).values({ reference, type, source, detail: detail ?? null })
  } catch (error) {
    console.error('Failed to write payment event:', type, error)
  }
}

export function getAppOrigin(req: Request): string {
  const rawHost = (req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? '')
    .split(',')[0]
    .trim()
  const rawProto = (req.headers.get('x-forwarded-proto') ?? '').split(',')[0].trim().toLowerCase()

  if (rawHost && /^[a-z0-9.-]+(?::\d{1,5})?$/i.test(rawHost)) {
    const isLocal = rawHost.startsWith('localhost') || rawHost.startsWith('127.0.0.1')
    const proto = rawProto === 'http' || rawProto === 'https' ? rawProto : isLocal ? 'http' : 'https'
    return `${proto}://${rawHost}`
  }

  const fallback =
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : process.env.VERCEL_URL
        ? `https://${process.env.VERCEL_URL}`
        : process.env.BETTER_AUTH_URL?.trim())

  return (fallback || 'http://localhost:3000').replace(/\/+$/, '')
}

function generateReference() {
  return `AIV-${randomBytes(10).toString('hex').toUpperCase()}`
}

export async function countRecentPayments(userId: string) {
  const [row] = await db
    .select({ value: count() })
    .from(payments)
    .where(and(eq(payments.userId, userId), gt(payments.createdAt, new Date(Date.now() - 60_000))))
  return Number(row?.value ?? 0)
}

export async function createCheckout(input: {
  userId: string
  customerName: string
  customerEmail: string
  planId: string
}) {
  const plan = getPlan(input.planId)
  if (!plan) throw new Error('That plan does not exist.')

  const id = randomUUID()
  const reference = generateReference()

  await db.insert(payments).values({
    id,
    userId: input.userId,
    reference,
    planId: plan.id,
    planName: plan.name,
    amount: plan.price,
    currency: 'NGN',
    status: 'awaiting_transfer',
    customerEmail: input.customerEmail,
  })
  await logPaymentEvent(reference, 'created', 'checkout', { planId: plan.id, amount: plan.price })

  const [payment] = await db.select().from(payments).where(eq(payments.id, id)).limit(1)
  return { payment, reference }
}

export async function getPaymentByReference(reference: string) {
  const [payment] = await db.select().from(payments).where(eq(payments.reference, reference)).limit(1)
  return payment ?? null
}

export async function getPaymentForUser(reference: string, userId: string) {
  const [payment] = await db
    .select()
    .from(payments)
    .where(and(eq(payments.reference, reference), eq(payments.userId, userId)))
    .limit(1)
  return payment ?? null
}

export async function getSubscription(userId: string) {
  const [subscription] = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.userId, userId))
    .limit(1)
  return subscription ?? null
}

export async function listPaymentsForUser(userId: string, limit = 25) {
  return db
    .select()
    .from(payments)
    .where(eq(payments.userId, userId))
    .orderBy(desc(payments.createdAt))
    .limit(limit)
}

// Called from the server after the owner confirms a transfer on WhatsApp.
// SenderName is what the buyer typed on the payment screen; the owner matches
// it against the incoming bank alert before calling this.
export async function confirmBankTransfer(input: {
  reference: string
  senderName: string
  source?: VerificationSource
}) {
  const payment = await getPaymentByReference(input.reference)
  if (!payment) return { payment: null, verdict: 'unverified' as const }
  if (payment.status === 'paid') return { payment, verdict: 'paid' as const }

  const plan = getPlan(payment.planId)
  if (!plan) return { payment, verdict: 'error' as const }

  return fulfillPayment(payment, {
    amountPaid: payment.amount,
    paymentMethod: 'BANK_TRANSFER',
    senderName: input.senderName,
    source: input.source ?? 'system',
  }).then((updated) => ({ payment: updated, verdict: 'paid' as const }))
}

async function fulfillPayment(
  payment: PaymentRow,
  info: { amountPaid: number; paymentMethod: string | null; senderName?: string; source: VerificationSource },
): Promise<PaymentRow | null> {
  const plan = getPlan(payment.planId)
  if (!plan) throw new Error(`Unknown plan on payment ${payment.reference}`)

  return db.transaction(async (tx) => {
    const [locked] = await tx.select().from(payments).where(eq(payments.id, payment.id)).for('update')
    if (!locked) return null
    if (locked.status === 'paid') return locked

    const now = new Date()
    const [existing] = await tx
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.userId, locked.userId))
      .for('update')

    const isActive = existing ? new Date(existing.expiresAt).getTime() > now.getTime() : false
    const base = isActive ? new Date(existing!.expiresAt) : now
    const expiresAt = new Date(base.getTime() + plan.days * 24 * 60 * 60 * 1000)

    if (existing) {
      await tx
        .update(subscriptions)
        .set({
          planId: plan.id,
          planName: plan.name,
          startedAt: isActive ? existing.startedAt : now,
          expiresAt,
          lastPaymentReference: locked.reference,
          updatedAt: now,
        })
        .where(eq(subscriptions.id, existing.id))
    } else {
      await tx.insert(subscriptions).values({
        id: randomUUID(),
        userId: locked.userId,
        planId: plan.id,
        planName: plan.name,
        startedAt: now,
        expiresAt,
        lastPaymentReference: locked.reference,
        updatedAt: now,
      })
    }

    const [updated] = await tx
      .update(payments)
      .set({
        status: 'paid',
        paidAmount: info.amountPaid.toFixed(2),
        paidAt: now,
        paymentMethod: info.paymentMethod,
        verificationSource: info.source,
        verifiedAt: now,
        failureReason: info.senderName ? `Sender: ${info.senderName}` : null,
        updatedAt: now,
      })
      .where(eq(payments.id, locked.id))
      .returning()

    await tx.insert(paymentEvents).values({
      reference: locked.reference,
      type: 'fulfilled',
      source: info.source,
      detail: {
        planId: plan.id,
        days: plan.days,
        expiresAt: expiresAt.toISOString(),
        amountPaid: info.amountPaid,
        senderName: info.senderName ?? null,
        extendedExisting: isActive,
      },
    })

    return updated ?? null
  })
}

function pendingVerdictFor(status: string): VerificationVerdict {
  if (status === 'failed' || status === 'cancelled' || status === 'expired') return 'failed'
  return 'pending'
}

export async function verifyPayment(
  reference: string,
  options: { source: VerificationSource; force?: boolean },
): Promise<{ payment: PaymentRow | null; verdict: VerificationVerdict }> {
  const payment = await getPaymentByReference(reference)
  if (!payment) return { payment: null, verdict: 'unverified' }
  if (payment.status === 'paid') return { payment, verdict: 'paid' }

  const now = Date.now()
  if (
    !options.force &&
    payment.lastCheckedAt &&
    now - new Date(payment.lastCheckedAt).getTime() < VERIFY_THROTTLE_MS
  ) {
    return { payment, verdict: pendingVerdictFor(payment.status) }
  }

  await db
    .update(payments)
    .set({ lastCheckedAt: new Date(now), updatedAt: new Date(now) })
    .where(eq(payments.id, payment.id))

  // Bank transfers are confirmed manually by the owner, so there is no
  // automatic provider to ask; the payment stays open until then.
  return { payment, verdict: pendingVerdictFor(payment.status) }
}

export async function markPaymentFailed(
  reference: string,
  status: 'failed' | 'cancelled' | 'expired',
  reason: string,
  source: VerificationSource,
) {
  const [updated] = await db
    .update(payments)
    .set({
      status,
      failureReason: reason.slice(0, 500),
      verificationSource: source,
      verifiedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(and(eq(payments.reference, reference), inArray(payments.status, OPEN_STATUSES)))
    .returning()

  await logPaymentEvent(reference, 'marked_failed', source, { status, reason })
  return updated ?? null
}

export async function attachProviderReference(payment: PaymentRow, transactionReference: string) {
  if (!transactionReference || payment.providerTransactionReference) return payment
  const [updated] = await db
    .update(payments)
    .set({ providerTransactionReference: transactionReference, updatedAt: new Date() })
    .where(and(eq(payments.id, payment.id), ne(payments.status, 'paid')))
    .returning()
  return updated ?? payment
}
