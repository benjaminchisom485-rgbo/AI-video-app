import { randomBytes, randomUUID } from 'node:crypto'
import { and, count, desc, eq, gt, inArray, ne } from 'drizzle-orm'
import { db } from '@/lib/db'
import { paymentEvents, payments, subscriptions } from '@/lib/db/schema'
import { getPlan } from '@/lib/plans'
import {
  getMonnifyTransactionStatus,
  initializeMonnifyTransaction,
  MonnifyError,
} from '@/lib/monnify'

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

const OPEN_STATUSES = ['pending', 'initialized', 'processing']
const TERMINAL_FAILURE_STATUSES = ['failed', 'cancelled', 'expired', 'amount_mismatch', 'init_failed']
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
  origin: string
}) {
  const plan = getPlan(input.planId)
  if (!plan) throw new MonnifyError('That plan does not exist.', 'UNKNOWN_PLAN')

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
    status: 'pending',
    customerEmail: input.customerEmail,
  })
  await logPaymentEvent(reference, 'created', 'checkout', { planId: plan.id, amount: plan.price })

  try {
    const initialized = await initializeMonnifyTransaction({
      amount: plan.price,
      reference,
      customerName: input.customerName || 'Customer',
      customerEmail: input.customerEmail,
      description: `AI Video App - ${plan.name}`,
      redirectUrl: `${input.origin}/payments/${encodeURIComponent(reference)}`,
      metadata: { planId: plan.id, paymentReference: reference },
    })

    const [updated] = await db
      .update(payments)
      .set({
        status: 'initialized',
        providerTransactionReference: initialized.transactionReference || null,
        checkoutUrl: initialized.checkoutUrl,
        updatedAt: new Date(),
      })
      .where(eq(payments.id, id))
      .returning()

    await logPaymentEvent(reference, 'initialized', 'checkout', {
      transactionReference: initialized.transactionReference || null,
    })

    return { payment: updated, checkoutUrl: initialized.checkoutUrl }
  } catch (error) {
    const message =
      error instanceof MonnifyError ? error.message : 'Could not start your payment. Please try again.'
    await db
      .update(payments)
      .set({ status: 'init_failed', failureReason: message.slice(0, 500), updatedAt: new Date() })
      .where(eq(payments.id, id))
    await logPaymentEvent(reference, 'init_failed', 'checkout', { message })
    throw error
  }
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

export async function attachProviderReference(payment: PaymentRow, transactionReference: string) {
  if (!transactionReference || payment.providerTransactionReference) return payment
  const [updated] = await db
    .update(payments)
    .set({ providerTransactionReference: transactionReference, updatedAt: new Date() })
    .where(and(eq(payments.id, payment.id), ne(payments.status, 'paid')))
    .returning()
  return updated ?? payment
}

async function fulfillPayment(
  payment: PaymentRow,
  info: { amountPaid: number; paymentMethod: string | null; source: VerificationSource },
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
        failureReason: null,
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
        extendedExisting: isActive,
      },
    })

    return updated ?? null
  })
}

function pendingVerdictFor(status: string): VerificationVerdict {
  if (status === 'amount_mismatch') return 'amount_mismatch'
  if (status === 'failed' || status === 'cancelled' || status === 'expired' || status === 'init_failed') {
    return 'failed'
  }
  return 'pending'
}

export async function verifyPayment(
  reference: string,
  options: { source: VerificationSource; force?: boolean },
): Promise<{ payment: PaymentRow | null; verdict: VerificationVerdict }> {
  const payment = await getPaymentByReference(reference)
  if (!payment) return { payment: null, verdict: 'unverified' }
  if (payment.status === 'paid') return { payment, verdict: 'paid' }

  const transactionReference = payment.providerTransactionReference
  if (!transactionReference) return { payment, verdict: 'unverified' }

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

  let provider
  try {
    provider = await getMonnifyTransactionStatus(transactionReference)
  } catch (error) {
    await logPaymentEvent(reference, 'verify_error', options.source, {
      message: error instanceof Error ? error.message : 'Unknown verification error',
    })
    return { payment, verdict: 'error' }
  }

  if (provider.paymentReference && provider.paymentReference !== payment.reference) {
    await logPaymentEvent(reference, 'reference_mismatch', options.source, {
      providerPaymentReference: provider.paymentReference,
    })
    return { payment, verdict: 'reference_mismatch' }
  }

  const status = provider.paymentStatus

  if (status === 'PAID' || status === 'OVERPAID') {
    const expectedKobo = payment.amount * 100
    const paidKobo = Math.round(provider.amountPaid * 100)

    if (paidKobo < expectedKobo) {
      if (payment.status !== 'amount_mismatch') {
        const [updated] = await db
          .update(payments)
          .set({
            status: 'amount_mismatch',
            paidAmount: provider.amountPaid.toFixed(2),
            paymentMethod: provider.paymentMethod,
            failureReason: `Paid ${provider.amountPaid} but the plan costs ${payment.amount}.`,
            verificationSource: options.source,
            verifiedAt: new Date(),
            updatedAt: new Date(),
          })
          .where(and(eq(payments.id, payment.id), ne(payments.status, 'paid')))
          .returning()
        await logPaymentEvent(reference, 'amount_mismatch', options.source, {
          paid: provider.amountPaid,
          expected: payment.amount,
        })
        return { payment: updated ?? payment, verdict: 'amount_mismatch' }
      }
      return { payment, verdict: 'amount_mismatch' }
    }

    const fulfilled = await fulfillPayment(payment, {
      amountPaid: provider.amountPaid,
      paymentMethod: provider.paymentMethod,
      source: options.source,
    })
    return { payment: fulfilled ?? payment, verdict: 'paid' }
  }

  if (['FAILED', 'CANCELLED', 'EXPIRED', 'REVERSED'].includes(status)) {
    const mapped = status === 'CANCELLED' ? 'cancelled' : status === 'EXPIRED' ? 'expired' : 'failed'
    if (isOpenPaymentStatus(payment.status)) {
      const [updated] = await db
        .update(payments)
        .set({
          status: mapped,
          failureReason: `Monnify reported this transaction as ${status.toLowerCase()}.`,
          verificationSource: options.source,
          verifiedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(and(eq(payments.id, payment.id), inArray(payments.status, OPEN_STATUSES)))
        .returning()
      await logPaymentEvent(reference, 'provider_failed', options.source, { providerStatus: status })
      return { payment: updated ?? payment, verdict: 'failed' }
    }
    return { payment, verdict: 'failed' }
  }

  return { payment, verdict: 'pending' }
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
