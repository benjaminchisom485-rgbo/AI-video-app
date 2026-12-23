'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  ArrowRight,
  CircleAlert,
  Copy,
  Check,
  Info,
  Landmark,
  MessageCircle,
  RotateCw,
  X,
} from 'lucide-react'
import { PlanCard } from '@/components/plan-card'
import { formatNaira, type Plan } from '@/lib/plans'

type InitializeResponse = { reference?: string; error?: string }

const BANK_ACCOUNT_NUMBER = '8034051759'
const BANK_ACCOUNT_NAME = 'Benjamin Chukwuniwke'
const BANK_NAME = 'OPay Digital Services'
const OWNER_WHATSAPP = '2348034051759'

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
  const [checkout, setCheckout] = useState<{ plan: Plan; reference: string } | null>(null)
  const [senderName, setSenderName] = useState('')
  const [copied, setCopied] = useState(false)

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

      if (!response.ok || !data?.reference) {
        setError(data?.error || 'Could not start checkout. Please try again.')
        return
      }

      setCheckout({ plan, reference: data.reference })
    } catch {
      setError('Network error while starting checkout. Check your connection and try again.')
    } finally {
      setBusyPlanId(null)
    }
  }

  function copyNumber() {
    navigator.clipboard.writeText(BANK_ACCOUNT_NUMBER)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 2000)
  }

  function confirmOnWhatsApp() {
    if (!checkout) return
    if (!senderName.trim()) {
      setError('Enter the name you used for the transfer first.')
      return
    }
    setError(null)
    const message = `Hello, I just paid for ${checkout.plan.name} (${formatNaira(checkout.plan.price)}) via bank transfer. Payment reference: ${checkout.reference}. Sender name: ${senderName.trim()}. Please activate my pass.`
    window.open(
      `https://wa.me/${OWNER_WHATSAPP}?text=${encodeURIComponent(message)}`,
      '_blank',
      'noopener',
    )
    setInfo(
      'WhatsApp opened to send your confirmation. Your pass activates after the transfer is confirmed — press "Refresh pass status" here in a few minutes.',
    )
  }

  function closeCheckout() {
    setCheckout(null)
    setSenderName('')
    setCopied(false)
    setError(null)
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
                    Starting checkout…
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

      {checkout ? (
        <div className="checkout-overlay" role="dialog" aria-modal="true" aria-labelledby="checkout-title">
          <div className="checkout-modal">
            <button type="button" className="checkout-close" onClick={closeCheckout} aria-label="Close checkout">
              <X size={18} aria-hidden="true" />
            </button>

            <h2 className="checkout-title" id="checkout-title">
              Pay {formatNaira(checkout.plan.price)} &mdash; {checkout.plan.name}
            </h2>
            <p className="checkout-ref">
              Reference <span className="mono">{checkout.reference}</span>
            </p>

            <div className="checkout-bank">
              <p className="checkout-bank-label">Transfer to this account</p>
              <p className="checkout-number mono">{BANK_ACCOUNT_NUMBER}</p>
              <p className="checkout-bank-name">{BANK_ACCOUNT_NAME}</p>
              <p className="checkout-bank-bank">{BANK_NAME}</p>
              <button type="button" className="btn btn-ghost btn-sm" onClick={copyNumber}>
                {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                {copied ? 'Copied!' : 'Copy account number'}
              </button>
            </div>

            <label className="checkout-label" htmlFor="sender-name">
              Name you used for the transfer
            </label>
            <input
              id="sender-name"
              className="checkout-input"
              value={senderName}
              onChange={(event) => setSenderName(event.target.value)}
              placeholder="e.g. Chidi Okafor"
              maxLength={100}
            />

            <button type="button" className="btn btn-primary btn-block" onClick={confirmOnWhatsApp}>
              <MessageCircle size={16} aria-hidden="true" />
              I have paid — confirm on WhatsApp
            </button>

            <p className="checkout-note">
              <Landmark size={13} aria-hidden="true" />
              Your pass activates after the transfer is received and confirmed, usually within
              minutes. Keep this reference.
            </p>
          </div>
        </div>
      ) : null}
    </>
  )
}
