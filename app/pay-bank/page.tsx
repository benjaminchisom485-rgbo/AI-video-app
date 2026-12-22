'use client'

import { useSearchParams } from 'next/navigation'
import { Suspense, useState } from 'react'
import { PLANS } from '@/lib/plans'

const BANK_NUMBER = '8034051759'
const BANK_NAME = 'Benjamin Chukwuniwke'
const BANK = 'OPay Digital Services'
const WHATSAPP = '2348034051759'

function BankTransferCheckout() {
  const searchParams = useSearchParams()
  const requested = searchParams.get('plan')
  const [selectedName, setSelectedName] = useState(
    PLANS.find((plan) => plan.id === requested)?.name ?? '',
  )
  const [senderName, setSenderName] = useState('')
  const [copied, setCopied] = useState(false)

  const selected = PLANS.find((plan) => plan.name === selectedName) ?? null

  const copyNumber = () => {
    navigator.clipboard.writeText(BANK_NUMBER)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 2000)
  }

  const iHavePaid = () => {
    if (!selected) return
    if (!senderName.trim()) {
      window.alert('Please enter the name you used to transfer')
      return
    }
    const msg = `Hello, I just paid for ${selected.name} Plan - ₦${selected.price.toLocaleString()} via Bank Transfer. My name is ${senderName.trim()}. Please activate me.`
    window.open(`https://wa.me/${WHATSAPP}?text=${encodeURIComponent(msg)}`, '_blank')
  }

  return (
    <div
      style={{
        background: '#0a0a0a',
        color: 'white',
        minHeight: '100vh',
        padding: 20,
        fontFamily: 'system-ui, sans-serif',
      }}
    >
      <h1 style={{ textAlign: 'center' }}>Choose Plan</h1>
      <p style={{ textAlign: 'center', color: '#aaa' }}>Pay with Bank Transfer - Fast Activation</p>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit,minmax(250px,1fr))',
          gap: 15,
          maxWidth: 1000,
          margin: '30px auto',
        }}
      >
        {PLANS.map((p) => (
          <div
            key={p.id}
            style={{
              background: '#111',
              border: selectedName === p.name ? '1px solid #00ff88' : '1px solid #333',
              borderRadius: 12,
              padding: 20,
              textAlign: 'center',
            }}
          >
            <h2>{p.name}</h2>
            <h1>₦{p.price.toLocaleString()}</h1>
            <p style={{ color: '#aaa' }}>{p.summary}</p>
            <button
              onClick={() => setSelectedName(p.name)}
              style={{
                width: '100%',
                padding: 12,
                background: '#00ff88',
                color: 'black',
                borderRadius: 8,
                fontWeight: 'bold',
                border: 'none',
                cursor: 'pointer',
                marginTop: 15,
              }}
            >
              Pay with Bank
            </button>
          </div>
        ))}
      </div>

      {selected && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(0,0,0,0.9)',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            padding: 15,
            zIndex: 100,
          }}
        >
          <div
            style={{
              background: '#1a1a1a',
              padding: 25,
              borderRadius: 15,
              width: '100%',
              maxWidth: 400,
              textAlign: 'center',
              border: '1px solid #00ff88',
            }}
          >
            <h2>
              Pay ₦{selected.price.toLocaleString()} - {selected.name} Plan
            </h2>
            <p style={{ color: '#aaa' }}>Transfer to this Bank Account:</p>

            <div style={{ background: '#000', padding: 15, borderRadius: 10, margin: '15px 0' }}>
              <p style={{ margin: 0, color: '#888', fontSize: 12 }}>ACCOUNT NUMBER</p>
              <h1 style={{ margin: '5px 0', color: '#00ff88' }}>{BANK_NUMBER}</h1>
              <p style={{ margin: 0 }}>{BANK_NAME}</p>
              <p style={{ margin: '5px 0 0', fontSize: 12, color: '#aaa' }}>Bank: {BANK}</p>
              <p style={{ margin: '5px 0 0', fontSize: 11, color: '#666' }}>
                You can pay from any bank app
              </p>
            </div>

            <button
              onClick={copyNumber}
              style={{
                width: '100%',
                padding: 12,
                background: 'white',
                color: 'black',
                borderRadius: 8,
                fontWeight: 'bold',
                border: 'none',
                cursor: 'pointer',
              }}
            >
              {copied ? 'Copied!' : 'Copy Account Number'}
            </button>

            <input
              value={senderName}
              onChange={(e) => setSenderName(e.target.value)}
              placeholder="Enter name you used to transfer"
              style={{
                width: '100%',
                padding: 12,
                marginTop: 15,
                borderRadius: 8,
                border: '1px solid #333',
                background: '#000',
                color: 'white',
                boxSizing: 'border-box',
              }}
            />

            <button
              onClick={iHavePaid}
              style={{
                width: '100%',
                padding: 12,
                background: '#25D366',
                color: 'white',
                borderRadius: 8,
                fontWeight: 'bold',
                border: 'none',
                cursor: 'pointer',
                marginTop: 10,
              }}
            >
              I Have Paid - Send on WhatsApp
            </button>

            <button
              onClick={() => setSelectedName('')}
              style={{ background: 'none', border: 'none', color: '#888', marginTop: 10, cursor: 'pointer' }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export default function PayBankPage() {
  return (
    <Suspense fallback={<div style={{ background: '#0a0a0a', minHeight: '100vh' }} />}>
      <BankTransferCheckout />
    </Suspense>
  )
}
