'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { CircleAlert, CircleCheck, Loader2, RotateCw, X } from 'lucide-react'
import { formatNaira } from '@/lib/plans'

type PendingPayment = {
  reference: string
  planName: string
  amount: number
  status: string
  customerEmail: string
  buyerName: string
  createdAt: string
}

export function ApprovalsBoard() {
  const router = useRouter()
  const [pending, setPending] = useState<PendingPayment[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [busyReference, setBusyReference] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [justApproved, setJustApproved] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const response = await fetch('/api/approvals', { cache: 'no-store' })
      if (response.status === 403) {
        setLoadError('This screen is only for the account owner.')
        setPending(null)
        return
      }
      const data = (await response.json().catch(() => null)) as
        | { pending?: PendingPayment[] }
        | null
      if (!response.ok || !data?.pending) {
        setLoadError('Could not load the waiting list. Try again.')
        return
      }
      setLoadError(null)
      setPending(data.pending)
    } catch {
      setLoadError('Could not load the waiting list. Try again.')
    }
  }, [])

  useEffect(() => {
    void load()
    const timer = window.setInterval(() => void load(), 20_000)
    return () => window.clearInterval(timer)
  }, [load])

  async function act(reference: string, action: 'approve' | 'cancel') {
    setBusyReference(reference)
    setActionError(null)
    try {
      const response = await fetch('/api/approvals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reference, action }),
      })
      const data = (await response.json().catch(() => null)) as { error?: string } | null
      if (!response.ok) {
        setActionError(data?.error ?? 'That did not go through. Try again.')
        return
      }
      setPending((current) => current?.filter((item) => item.reference !== reference) ?? null)
      if (action === 'approve') {
        setJustApproved(reference)
        window.setTimeout(() => setJustApproved(null), 4000)
        router.refresh()
      }
    } catch {
      setActionError('Network error. Try again.')
    } finally {
      setBusyReference(null)
    }
  }

  if (loadError) {
    return (
      <p className="plan-grid-message" role="alert">
        <CircleAlert size={17} aria-hidden="true" />
        <span>{loadError}</span>
      </p>
    )
  }

  if (pending === null) {
    return (
      <div className="empty-state" aria-live="polite">
        <span className="spinner" aria-hidden="true" />
        <p>Loading payments waiting for approval…</p>
      </div>
    )
  }

  return (
    <>
      {justApproved ? (
        <p className="notice" role="status">
          <CircleCheck size={16} aria-hidden="true" />
          <span>
            Approved <strong className="mono">{justApproved}</strong> — the buyer&apos;s pass is
            active now.
          </span>
        </p>
      ) : null}

      {actionError ? (
        <p className="plan-grid-message" role="alert">
          <CircleAlert size={17} aria-hidden="true" />
          <span>{actionError}</span>
        </p>
      ) : null}

      {pending.length === 0 ? (
        <div className="empty-state">
          <CircleCheck size={22} aria-hidden="true" />
          <p>
            Nothing waiting. When someone starts a bank transfer checkout, it appears here for
            one-click approval.
          </p>
        </div>
      ) : (
        <ul className="history-list approvals-list">
          {pending.map((payment) => (
            <li key={payment.reference} className="approvals-row">
              <div className="history-main">
                <span className="history-plan">
                  {payment.planName} &middot; {formatNaira(payment.amount)}
                </span>
                <span className="history-sub">
                  {payment.reference} &middot; {payment.buyerName || payment.customerEmail} &middot;{' '}
                  {new Date(payment.createdAt).toLocaleString('en-NG', {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}
                </span>
              </div>
              <div className="approvals-actions">
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => void act(payment.reference, 'approve')}
                  disabled={busyReference !== null}
                >
                  {busyReference === payment.reference ? (
                    <Loader2 size={14} className="spin" aria-hidden="true" />
                  ) : (
                    <CircleCheck size={14} aria-hidden="true" />
                  )}
                  Approve
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => void act(payment.reference, 'cancel')}
                  disabled={busyReference !== null}
                >
                  <X size={14} aria-hidden="true" />
                  Not received
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <button type="button" className="btn btn-ghost btn-sm" onClick={() => void load()}>
        <RotateCw size={14} aria-hidden="true" />
        Refresh now
      </button>
    </>
  )
}
