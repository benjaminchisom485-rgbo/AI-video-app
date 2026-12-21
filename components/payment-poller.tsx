'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, RotateCw } from 'lucide-react'

type StatusResponse = { status?: string; checkoutUrl?: string | null; error?: string }

const TERMINAL_STATUSES = new Set([
  'paid',
  'failed',
  'cancelled',
  'expired',
  'amount_mismatch',
  'init_failed',
])
const POLL_INTERVAL_MS = 3000
const MAX_POLL_MS = 20 * 60 * 1000

export function PaymentPoller({
  reference,
  status: initialStatus,
  checkoutUrl: initialCheckoutUrl,
}: {
  reference: string
  status: string
  checkoutUrl: string | null
}) {
  const router = useRouter()
  const [status, setStatus] = useState(initialStatus)
  const [checkoutUrl, setCheckoutUrl] = useState(initialCheckoutUrl)
  const [manualChecking, setManualChecking] = useState(false)
  const [connectionIssue, setConnectionIssue] = useState(false)
  const [timedOut, setTimedOut] = useState(false)
  const [openError, setOpenError] = useState<string | null>(null)
  const inFlight = useRef(false)
  const stopped = useRef(false)
  const startedAt = useRef(0)

  const check = useCallback(
    async (manual = false) => {
      if (inFlight.current || stopped.current) return
      inFlight.current = true
      if (manual) setManualChecking(true)

      try {
        const response = await fetch(`/api/payments/${encodeURIComponent(reference)}`, {
          cache: 'no-store',
        })
        if (response.status === 401) {
          window.location.assign('/sign-in')
          return
        }
        if (!response.ok) throw new Error(`Status request failed with ${response.status}`)

        const data = (await response.json()) as StatusResponse
        setConnectionIssue(false)

        if (data.checkoutUrl !== undefined) setCheckoutUrl(data.checkoutUrl)
        if (typeof data.status === 'string') {
          setStatus(data.status)
          if (TERMINAL_STATUSES.has(data.status)) {
            stopped.current = true
            router.refresh()
          }
        }
      } catch {
        setConnectionIssue(true)
      } finally {
        inFlight.current = false
        if (manual) setManualChecking(false)
      }
    },
    [reference, router],
  )

  useEffect(() => {
    stopped.current = false
    startedAt.current = Date.now()

    const tick = () => {
      if (stopped.current) return
      if (Date.now() - startedAt.current > MAX_POLL_MS) {
        setTimedOut(true)
        return
      }
      if (document.visibilityState === 'visible') void check()
      timer = window.setTimeout(tick, POLL_INTERVAL_MS)
    }

    let timer = window.setTimeout(tick, POLL_INTERVAL_MS)
    return () => {
      window.clearTimeout(timer)
      stopped.current = true
    }
  }, [check])

  function openCheckout() {
    if (!checkoutUrl) return
    setOpenError(null)
    if (window.self !== window.top) {
      // Checkout cannot render inside the preview iframe, so use a new tab.
      const tab = window.open(checkoutUrl, '_blank')
      if (!tab) {
        setOpenError('Your browser blocked the payment tab. Allow pop-ups for this site and try again.')
        return
      }
      tab.opener = null
      return
    }
    window.location.assign(checkoutUrl)
  }

  const note = timedOut
    ? 'Still waiting? If you were debited, your pass will activate as soon as your payment is confirmed. You can close this page and check your dashboard later.'
    : connectionIssue
      ? 'Connection hiccup. We are still trying to reach the server — you can also check again below.'
      : status === 'processing'
        ? 'Confirming your payment with the payment provider.'
        : 'Waiting for your payment to be confirmed. This page updates on its own.'

  return (
    <>
      <div className="poll-note" role="status" aria-live="polite">
        {timedOut || connectionIssue ? (
          <RotateCw size={15} aria-hidden="true" />
        ) : (
          <span className="spinner" aria-hidden="true" />
        )}
        <span>{note}</span>
      </div>

      {openError ? (
        <p className="form-error" role="alert">
          {openError}
        </p>
      ) : null}

      <div className="pay-actions">
        {checkoutUrl ? (
          <button type="button" className="btn btn-primary" onClick={openCheckout}>
            Complete payment
            <ArrowRight size={16} aria-hidden="true" />
          </button>
        ) : null}
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => void check(true)}
          disabled={manualChecking}
        >
          {manualChecking ? (
            <span className="spinner" aria-hidden="true" />
          ) : (
            <RotateCw size={15} aria-hidden="true" />
          )}
          {manualChecking ? 'Checking…' : 'Check status now'}
        </button>
      </div>
    </>
  )
}
