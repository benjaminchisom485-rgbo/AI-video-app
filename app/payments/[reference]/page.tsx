import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { ArrowRight, CircleAlert, CircleCheck, Clock } from 'lucide-react'
import { PaymentPoller } from '@/components/payment-poller'
import { SiteHeader } from '@/components/site-header'
import {
  getPaymentForUser,
  getSubscription,
  isTerminalPaymentStatus,
  verifyPayment,
} from '@/lib/payments'
import { formatDate, formatDateOnly, formatNaira, paymentStatusLabel } from '@/lib/plans'
import { getServerSession } from '@/lib/session'

export const metadata: Metadata = {
  title: 'Payment',
  description: 'Track the status of your AI Video App pass payment.',
}

const REFERENCE_PATTERN = /^AIV-[0-9A-F]{20}$/

const FAILED_COPY: Record<string, { title: string; lede: string }> = {
  init_failed: {
    title: 'Checkout did not open',
    lede: 'We could not start the Monnify checkout for this attempt, so you were not charged. Please try again in a moment.',
  },
  failed: {
    title: 'Payment failed',
    lede: 'Monnify reported this transaction as failed, so your pass was not activated. If your bank debited you, the reversal is usually automatic. You can safely start a new payment.',
  },
  cancelled: {
    title: 'Payment cancelled',
    lede: 'This checkout was cancelled before the payment completed, so no pass was activated.',
  },
  expired: {
    title: 'Checkout expired',
    lede: 'This checkout expired before the payment was completed. Start a new payment to get your pass.',
  },
  amount_mismatch: {
    title: 'Amount could not be verified',
    lede: 'The amount Monnify confirmed does not match the price of this plan, so the pass was not activated. Keep this reference and do not pay again until this is resolved.',
  },
}

function methodLabel(method: string | null) {
  if (!method) return null
  const upper = method.toUpperCase()
  if (upper === 'CARD') return 'Card'
  if (upper === 'ACCOUNT_TRANSFER') return 'Bank transfer'
  if (upper === 'USSD') return 'USSD'
  if (upper === 'ACCOUNT') return 'Bank account'
  const lower = method.replaceAll('_', ' ').toLowerCase()
  return lower.charAt(0).toUpperCase() + lower.slice(1)
}

export default async function PaymentPage({
  params,
}: {
  params: Promise<{ reference: string }>
}) {
  const session = await getServerSession()
  if (!session?.user) redirect('/sign-in')

  const { reference } = await params
  if (!REFERENCE_PATTERN.test(reference)) notFound()

  const initial = await getPaymentForUser(reference, session.user.id)
  if (!initial) notFound()

  if (!isTerminalPaymentStatus(initial.status)) {
    await verifyPayment(reference, { source: 'callback' })
  }

  const payment = (await getPaymentForUser(reference, session.user.id)) ?? initial
  const subscription = payment.status === 'paid' ? await getSubscription(session.user.id) : null
  const state = payment.status === 'paid' ? 'paid' : isTerminalPaymentStatus(payment.status) ? 'failed' : 'open'

  const paidLabel = payment.paidAmount ? formatNaira(Number(payment.paidAmount)) : formatNaira(payment.amount)
  const method = methodLabel(payment.paymentMethod)

  return (
    <>
      <SiteHeader user={{ email: session.user.email }} variant="app" />

      <main id="main" className="app-main">
        <div className="container pay-page">
          <section
            className={`pay-card${state === 'paid' ? ' pay-card--paid' : ''}`}
            aria-labelledby="pay-title"
          >
            {state === 'paid' ? (
              <span className="pay-icon" aria-hidden="true">
                <CircleCheck size={26} />
              </span>
            ) : state === 'open' ? (
              <span className="pay-icon pay-icon--wait" aria-hidden="true">
                <Clock size={26} />
              </span>
            ) : (
              <span className="pay-icon pay-icon--bad" aria-hidden="true">
                <CircleAlert size={26} />
              </span>
            )}

            <div>
              <h1 id="pay-title" className="pay-title">
                {state === 'paid'
                  ? 'Payment confirmed'
                  : state === 'open'
                    ? 'Complete your payment'
                    : (FAILED_COPY[payment.status]?.title ?? 'Payment not completed')}
              </h1>
              <p className="pay-lede">
                {state === 'paid'
                  ? `Your ${payment.planName} is active. Enjoy unlimited renders until it expires.`
                  : state === 'open'
                    ? payment.checkoutUrl
                      ? `Finish checkout on Monnify's secure page. Your ${payment.planName} activates automatically once Monnify confirms the ${formatNaira(payment.amount)} payment.`
                      : `We are waiting for Monnify to confirm the ${formatNaira(payment.amount)} payment for your ${payment.planName}.`
                    : (FAILED_COPY[payment.status]?.lede ??
                      'This payment was not completed, so no pass was activated.')}
              </p>
            </div>

            <div className="pay-amount-row">
              <span className="pay-amount-label">
                {payment.planName} &middot;{' '}
                {state === 'paid' ? 'paid' : state === 'open' ? 'amount due' : 'amount'}
              </span>
              <span className="pay-amount">
                {state === 'paid' ? paidLabel : formatNaira(payment.amount)}
              </span>
            </div>

            <dl className="pay-details">
              <dt>Reference</dt>
              <dd className="mono">{payment.reference}</dd>
              <dt>Started</dt>
              <dd>{formatDate(new Date(payment.createdAt))}</dd>
              {payment.paidAt ? (
                <>
                  <dt>Paid on</dt>
                  <dd>{formatDate(new Date(payment.paidAt))}</dd>
                </>
              ) : null}
              {method ? (
                <>
                  <dt>Method</dt>
                  <dd>{method}</dd>
                </>
              ) : null}
              <dt>Status</dt>
              <dd>
                <span className="status-badge" data-status={payment.status}>
                  {paymentStatusLabel(payment.status)}
                </span>
              </dd>
            </dl>

            {state === 'paid' ? (
              <>
                {subscription ? (
                  <p className="notice">
                    <CircleCheck size={16} aria-hidden="true" />
                    <span>
                      Your pass is active until{' '}
                      <strong>{formatDateOnly(new Date(subscription.expiresAt))}</strong>. Every
                      new payment adds its days on top of this date.
                    </span>
                  </p>
                ) : null}
                <div className="pay-actions">
                  <Link href="/dashboard" className="btn btn-primary">
                    Go to dashboard
                    <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                  <Link href="/plans" className="btn btn-ghost">
                    Buy another pass
                  </Link>
                </div>
              </>
            ) : state === 'open' ? (
              <PaymentPoller
                reference={payment.reference}
                status={payment.status}
                checkoutUrl={payment.checkoutUrl}
              />
            ) : (
              <div className="pay-actions">
                <Link href="/plans" className="btn btn-primary">
                  Try another payment
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
                <Link href="/dashboard" className="btn btn-ghost">
                  Back to dashboard
                </Link>
              </div>
            )}
          </section>
        </div>
      </main>
    </>
  )
}
