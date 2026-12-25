import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ArrowRight, ChevronRight, CreditCard, Sparkles } from 'lucide-react'
import { SiteHeader } from '@/components/site-header'
import { VideoStudio } from '@/components/video-studio'
import { getSubscription, listPaymentsForUser } from '@/lib/payments'
import { getRenderEntitlement, listVideosForUser } from '@/lib/videos'
import { formatDate, formatDateOnly, formatNaira, paymentStatusLabel } from '@/lib/plans'
import { getServerSession } from '@/lib/session'
import { isOwner } from '@/lib/owner'

export const metadata: Metadata = {
  title: 'Dashboard',
  description: 'Manage your AI Video App pass and review every payment.',
}

const DAY_MS = 24 * 60 * 60 * 1000

function clampPercent(value: number) {
  return Math.min(100, Math.max(0, Math.round(value)))
}

export default async function DashboardPage() {
  const session = await getServerSession()
  if (!session?.user) redirect('/sign-in')

  const user = session.user
  const owner = isOwner(user.email)
  const [subscription, history, entitlement, videos] = await Promise.all([
    getSubscription(user.id),
    listPaymentsForUser(user.id),
    getRenderEntitlement(user.id),
    listVideosForUser(user.id),
  ])

  const now = new Date()
  const expiresAt = subscription ? new Date(subscription.expiresAt) : null
  const active = Boolean(expiresAt && expiresAt.getTime() > now.getTime())
  const firstName = (user.name || user.email).trim().split(/\s+/)[0]

  let percentLeft = 0
  let daysLeft = 0
  if (active && subscription && expiresAt) {
    const startedAt = new Date(subscription.startedAt).getTime()
    const total = Math.max(expiresAt.getTime() - startedAt, 1)
    const remaining = expiresAt.getTime() - now.getTime()
    percentLeft = clampPercent((remaining / total) * 100)
    daysLeft = Math.max(1, Math.ceil(remaining / DAY_MS))
  }

  return (
    <>
      <SiteHeader user={{ email: user.email }} variant="app" current="dashboard" />

      <main id="main" className="app-main">
        <div className="container">
          <div className="page-head">
            <div>
              <h1 className="page-title">Welcome back, {firstName}</h1>
              <p className="page-lede">Render videos, manage your pass and review every payment.</p>
            </div>
            {owner ? (
              <Link href="/approvals" className="btn btn-ghost">
                Payment approvals
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
            ) : null}
          </div>

          <div className="dash-grid">
            <div className="dash-side">
              <section
              className={`pass-card${active ? ' pass-card--active' : ''}`}
              aria-labelledby="pass-title"
            >
              <p className="pass-label" data-active={active}>
                {active ? 'Active pass' : 'Membership'}
              </p>

              {active && subscription && expiresAt ? (
                <>
                  <h2 className="pass-plan" id="pass-title">
                    {subscription.planName}
                  </h2>
                  <p className="pass-expiry">
                    Unlimited renders until <strong>{formatDateOnly(expiresAt)}</strong>.
                  </p>
                  <div
                    className="pass-progress"
                    role="progressbar"
                    aria-label="Time remaining on this pass"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={percentLeft}
                  >
                    <span style={{ width: `${percentLeft}%` }} />
                  </div>
                  <div className="pass-days">
                    <span>
                      {daysLeft} {daysLeft === 1 ? 'day' : 'days'} left
                    </span>
                    <span>Ends {formatDate(expiresAt)}</span>
                  </div>
                  <Link href="/plans" className="btn btn-primary">
                    Extend or upgrade
                    <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                </>
              ) : subscription && expiresAt ? (
                <>
                  <h2 className="pass-plan" id="pass-title">
                    Your pass has ended
                  </h2>
                  <p className="pass-expiry">
                    Your {subscription.planName} expired on{' '}
                    <strong>{formatDateOnly(expiresAt)}</strong>. Pick a new pass to start rendering
                    again.
                  </p>
                  <Link href="/plans" className="btn btn-primary">
                    Get a new pass
                    <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                </>
              ) : (
                <>
                  <h2 className="pass-plan" id="pass-title">
                    No active pass yet
                  </h2>
                  <p className="pass-expiry">
                    Choose a pass to unlock unlimited renders. Daily passes start at{' '}
                    {formatNaira(2000)} and activate as soon as your payment is confirmed.
                  </p>
                  <Link href="/plans" className="btn btn-primary">
                    Choose a pass
                    <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                </>
              )}
              </section>

              <section className="free-rent-card pass-card" aria-labelledby="free-tier-title">
                <p className="pass-label">
                  <Sparkles size={13} aria-hidden="true" /> Free tier
                </p>
                <h2 className="pass-plan" id="free-tier-title">
                  {entitlement.hasActivePass ? 'Pass active' : `${entitlement.freeRemaining} free left`}
                </h2>
                <p className="pass-expiry">
                  {entitlement.hasActivePass
                    ? 'Your pass covers every render. Free videos are kept for accounts without a pass.'
                    : 'Every new account gets 2 free videos, no payment details needed.'}
                </p>
              </section>
            </div>

            <div className="dash-main">
              <VideoStudio
                initialEntitlement={entitlement}
                initialVideos={videos.map((video) => ({
                  id: video.id,
                  prompt: video.prompt,
                  billingSource: video.billingSource,
                  durationSeconds: video.durationSeconds,
                  style: video.style,
                  status: video.status,
                  fileData: video.fileData,
                  createdAt: video.createdAt.toISOString(),
                }))}
              />

              <section className="history-card" aria-labelledby="history-title">
              <div className="history-head">
                <h2 className="history-title" id="history-title">
                  Payment history
                </h2>
                <span className="history-count">
                  {history.length} {history.length === 1 ? 'payment' : 'payments'}
                </span>
              </div>

              {history.length === 0 ? (
                <div className="empty-state">
                  <CreditCard size={22} aria-hidden="true" />
                  <p>
                    No payments yet. When you buy a pass, every receipt and its status will appear
                    here.
                  </p>
                  <Link href="/plans" className="btn btn-ghost btn-sm">
                    See passes
                  </Link>
                </div>
              ) : (
                <ul className="history-list">
                  {history.map((payment) => (
                    <li key={payment.id}>
                      <Link href={`/payments/${payment.reference}`} className="history-row">
                        <span className="history-main">
                          <span className="history-plan">{payment.planName}</span>
                          <span className="history-sub">
                            {payment.reference} &middot; {formatDate(new Date(payment.createdAt))}
                          </span>
                        </span>
                        <span className="history-side">
                          <span className="history-amount">{formatNaira(payment.amount)}</span>
                          <span className="status-badge" data-status={payment.status}>
                            {paymentStatusLabel(payment.status)}
                          </span>
                          <ChevronRight size={16} aria-hidden="true" />
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            </div>
          </div>
        </div>
      </main>
    </>
  )
}
