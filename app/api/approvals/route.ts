import { headers } from 'next/headers'
import { desc, inArray } from 'drizzle-orm'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { ensureVideosTable } from '@/lib/db/ensure-schema'
import { user } from '@/lib/db/schema'
import { isOwner } from '@/lib/owner'
import {
  confirmBankTransfer,
  isOpenPaymentStatus,
  logPaymentEvent,
  markPaymentFailed,
  OPEN_STATUSES,
} from '@/lib/payments'
import { payments } from '@/lib/db/schema'

export const runtime = 'nodejs'

const bodySchema = z.object({
  reference: z.string().regex(/^AIV-[0-9A-F]{20}$/),
  action: z.enum(['approve', 'cancel']),
  senderName: z.string().trim().max(120).optional(),
})

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!isOwner(session?.user?.email)) {
    return Response.json({ error: 'Not allowed.' }, { status: 403 })
  }

  await ensureVideosTable()

  const pending = await db
    .select()
    .from(payments)
    .where(inArray(payments.status, OPEN_STATUSES))
    .orderBy(desc(payments.createdAt))
    .limit(100)

  const userIds = [...new Set(pending.map((payment) => payment.userId))]
  const buyers =
    userIds.length > 0
      ? await db
          .select({ id: user.id, email: user.email, name: user.name })
          .from(user)
          .where(inArray(user.id, userIds))
      : []
  const buyerById = new Map(buyers.map((buyer) => [buyer.id, buyer]))

  return Response.json(
    {
      pending: pending.map((payment) => ({
        reference: payment.reference,
        planName: payment.planName,
        amount: payment.amount,
        status: payment.status,
        customerEmail: payment.customerEmail,
        buyerName: buyerById.get(payment.userId)?.name ?? '',
        createdAt: payment.createdAt,
      })),
    },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}

export async function POST(req: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!isOwner(session?.user?.email)) {
    return Response.json({ error: 'Not allowed.' }, { status: 403 })
  }

  let json: unknown
  try {
    json = await req.json()
  } catch {
    return Response.json({ error: 'Invalid request.' }, { status: 400 })
  }

  const parsed = bodySchema.safeParse(json)
  if (!parsed.success) {
    return Response.json({ error: 'Invalid request.' }, { status: 400 })
  }

  const { reference, action, senderName } = parsed.data

  if (action === 'approve') {
    const result = await confirmBankTransfer({
      reference,
      senderName: senderName || 'Bank transfer',
      source: 'system',
    })
    if (!result.payment) {
      return Response.json({ error: 'Payment not found.' }, { status: 404 })
    }
    await logPaymentEvent(reference, 'owner_approved', 'approvals', { senderName: senderName ?? null })
    return Response.json({ ok: true, status: 'paid' })
  }

  const cancelled = await markPaymentFailed(
    reference,
    'cancelled',
    'Owner marked this payment as not received.',
    'system',
  )
  if (!cancelled) {
    return Response.json({ error: 'Payment not found or already closed.' }, { status: 404 })
  }
  return Response.json({ ok: true, status: 'cancelled' })
}
