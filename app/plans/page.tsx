import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { CalendarClock, Landmark } from 'lucide-react'
import { PlanGrid } from '@/components/plan-grid'
import { SiteHeader } from '@/components/site-header'
import { getSubscription } from '@/lib/payments'
import { formatDateOnly, getPlan, PLANS } from '@/lib/plans'
import { getServerSession } from '@/lib/session'

export const metadata: Metadata = {
  title: 'Passes',
  description: 'Choose a Daily, Weekly, Monthly or Yearly pass and pay in naira.',
}

export default async function PlansPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string | string[] }>
}) {
  const session = await getServerSession()
  if (!session?.user) redirect('/sign-in')

  const params = await searchParams
  const requestedPlan = typeof params.plan === 'string' ? getPlan(params.plan) : undefined
  const subscription = await getSubscription(session.user.id)
  const activeSubscription =
    subscription && new Date(subscription.expiresAt).getTime() > Date.now() ? subscription : null

  return (
    <>
      <SiteHeader user={{ email: session.user.email }} variant="app" current="plans" />

      <main id="main" className="app-main">
        <div className="container">
          <div className="page-head">
            <div>
              <h1 className="page-title">Choose your pass</h1>
              <p className="page-lede">
                Unlimited renders until your pass expires. Pay in naira with card or bank transfer
                &mdash; checkout is handled on the payment provider&apos;s secure page.
              </p>
            </div>
          </div>

          <div className="plans-layout">
            {activeSubscription ? (
              <p className="notice">
                <CalendarClock size={16} aria-hidden="true" />
                <span>
                  Your <strong>{activeSubscription.planName}</strong> is active until{' '}
                  <strong>{formatDateOnly(new Date(activeSubscription.expiresAt))}</strong>. Buying
                  another pass adds its days on top of your current expiry date.
                </span>
              </p>
            ) : null}

            <PlanGrid plans={PLANS} selectedPlanId={requestedPlan?.id ?? null} />

            <p className="notice">
              <Landmark size={16} aria-hidden="true" />
              <span>
                Prefer to pay directly from your bank app? Use our bank transfer option on the{' '}
                <Link href="/pay-bank" className="history-row-link">
                  bank transfer page
                </Link>{' '}
                and activation is confirmed on WhatsApp.
              </span>
            </p>

            <p className="fine-print">
              Passes do not auto-renew. Prices are in Nigerian Naira (NGN). Your pass activates as
              soon as your payment is confirmed, usually within seconds. Every payment is saved
              with its reference in your dashboard. Bank transfer payments are confirmed manually
              on WhatsApp after the transfer is received.
            </p>
          </div>
        </div>
      </main>
    </>
  )
}
