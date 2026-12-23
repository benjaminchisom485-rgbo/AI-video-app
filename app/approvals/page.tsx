import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { ApprovalsBoard } from '@/components/approvals-board'
import { SiteHeader } from '@/components/site-header'
import { getServerSession } from '@/lib/session'
import { isOwner } from '@/lib/owner'

export const metadata: Metadata = {
  title: 'Payment approvals',
  description: 'Approve bank transfer payments in one click.',
}

export default async function ApprovalsPage() {
  const session = await getServerSession()
  if (!session?.user) redirect('/sign-in')
  if (!isOwner(session.user.email)) redirect('/dashboard')

  return (
    <>
      <SiteHeader user={{ email: session.user.email }} variant="app" />
      <main id="main" className="app-main">
        <div className="container">
          <div className="page-head">
            <div>
              <h1 className="page-title">Payment approvals</h1>
              <p className="page-lede">
                When you see the money in your OPay account, match it to a row here and press
                Approve. The buyer&apos;s pass activates immediately.
              </p>
            </div>
          </div>
          <div className="dash-grid">
            <section className="history-card approvals-card" aria-labelledby="approvals-title">
              <div className="history-head">
                <h2 className="history-title" id="approvals-title">
                  Waiting for approval
                </h2>
              </div>
              <div className="studio-body">
                <ApprovalsBoard />
              </div>
            </section>
          </div>
        </div>
      </main>
    </>
  )
}
