'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, CircleAlert, Info, RotateCw } from 'lucide-react'
import { PlanCard } from '@/components/plan-card'
import { formatNaira, type Plan } from '@/lib/plans'

type InitializeResponse = { checkoutUrl?: string; reference?: string; error?: string }

export function PlanGrid({
  plans,
  selectedPlanId,
}: {
  plans: readonly Plan[]
  selectedPlanId?: string | null
}) {
  const router = useRouter()
  const [busyPlanId, setBusyPlanId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)

  async function startCheckout(plan: Plan) {
    if (busyPlanId) return
    setError(null)
    setInfo(null)
    setBusyPlanId(plan.id)

    try {
      const response = await fetch('/api/payments/initialize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planId: plan.id }),
      })
      const data = (await response.json().catch(() => null)) as InitializeResponse | null

      if (!response.ok || !data?.checkoutUrl) {
        setError(data?.error || 'Could not start checkout. Please try again.')
        return
      }

      if (window.self !== window.top) {
        // Monnify's checkout cannot render inside the preview iframe, so open it in a new tab.
        const tab = window.open(data.checkoutUrl, '_blank')
        if (!tab) {
          setError('Your browser blocked the payment tab. Allow pop-ups for this site and try again.')
          return
        }
        tab.opener = null
        setInfo(
          'Checkout opened in a new tab. Finish the payment there, then come back here and refresh your pass status.',
        )
        return
      }

      window.location.assign(data.checkoutUrl)
    } catch {
      setError('Network error while starting checkout. Check your connection and try again.')
    } finally {
      setBusyPlanId(null)
    }
  }

  function refreshPass() {
    setRefreshing(true)
    router.refresh()
    window.setTimeout(() => setRefreshing(false), 1500)
  }

  return (
    <>
      {error ? (
        <p className="plan-grid-message" role="alert">
          <CircleAlert size={17} aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : null}

      {info ? (
        <div className="notice" role="status">
          <Info size={16} aria-hidden="true" />
          <div className="notice-body">
            <span>{info}</span>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={refreshPass}
              disabled={refreshing}
            >
              <RotateCw size={14} aria-hidden="true" />
              {refreshing ? 'Refreshing…' : 'Refresh pass status'}
            </button>
          </div>
        </div>
      ) : null}

      <div className="plans plans--app">
        {plans.map((plan) => {
          const busy = busyPlanId === plan.id
          return (
            <PlanCard key={plan.id} plan={plan} selected={selectedPlanId === plan.id}>
              <button
                type="button"
                className="btn btn-primary btn-block"
                onClick={() => startCheckout(plan)}
                disabled={busyPlanId !== null}
                aria-busy={busy}
              >
                {busy ? (
                  <>
                    <span className="spinner" aria-hidden="true" />
                    Opening Monnify…
                  </>
                ) : (
                  <>
                    Pay {formatNaira(plan.price)}
                    <ArrowRight size={16} aria-hidden="true" />
                  </>
                )}
              </button>
            </PlanCard>
          )
        })}
      </div>
    </>
  )
}
