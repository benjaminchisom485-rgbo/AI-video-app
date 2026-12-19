import { headers } from 'next/headers'
import { auth } from '@/lib/auth'
import {
  getPaymentForUser,
  getSubscription,
  isOpenPaymentStatus,
  isTerminalPaymentStatus,
  verifyPayment,
} from '@/lib/payments'

export const runtime = 'nodejs'

const REFERENCE_PATTERN = /^AIV-[0-9A-F]{20}$/

export async function GET(_req: Request, context: { params: Promise<{ reference: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) {
    return Response.json({ error: 'Please sign in to continue.' }, { status: 401 })
  }

  const { reference } = await context.params
  if (!REFERENCE_PATTERN.test(reference)) {
    return Response.json({ error: 'Payment not found.' }, { status: 404 })
  }

  let payment = await getPaymentForUser(reference, session.user.id)
  if (!payment) {
    return Response.json({ error: 'Payment not found.' }, { status: 404 })
  }

  if (!isTerminalPaymentStatus(payment.status)) {
    await verifyPayment(reference, { source: 'poll' })
    payment = (await getPaymentForUser(reference, session.user.id)) ?? payment
  }

  const subscription = payment.status === 'paid' ? await getSubscription(session.user.id) : null

  return Response.json(
    {
      reference: payment.reference,
      status: payment.status,
      planId: payment.planId,
      planName: payment.planName,
      amount: payment.amount,
      currency: payment.currency,
      checkoutUrl: isOpenPaymentStatus(payment.status) ? payment.checkoutUrl : null,
      paidAt: payment.paidAt,
      paymentMethod: payment.paymentMethod,
      subscriptionExpiresAt: subscription?.expiresAt ?? null,
      createdAt: payment.createdAt,
    },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}
