import { useState } from 'react'

type Plan = {
  name: string
  price: number
  desc: string
}

export default function Plans() {
  const [selected, setSelected] = useState<Plan | null>(null)
  const [senderName, setSenderName] = useState('')
  const [showPay, setShowPay] = useState(false)

  const BANK_NUMBER = '8034051759'
  const BANK_NAME = 'Benjamin Chukwuniwke'
  const BANK = 'OPay Digital Services'
  const WHATSAPP = '2348034051759'

  const PLANS: Plan[] = [
    { name: 'Daily', price: 1000, desc: '1 day unlimited videos' },
    { name: 'Weekly', price: 7500, desc: '7 days unlimited videos' },
    { name: 'Monthly', price: 15000, desc: '30 days unlimited videos' },
    { name: 'Yearly', price: 60000, desc: '365 days + VIP' },
  ]

  const copyNumber = () => {
    navigator.clipboard.writeText(BANK_NUMBER)
    alert('Account Number Copied: ' + BANK_NUMBER)
  }

  const iHavePaid = () => {
    if (!selected) return
    if (!senderName) { alert('Please enter the name you used to transfer'); return }
    const msg = `Hello, I just paid for ${selected.name} Plan - ₦${selected.price} via Bank Transfer. My name is ${senderName}. Please activate me.`
    window.open(`https://wa.me/${WHATSAPP}?text=${encodeURIComponent(msg)}`, '_blank')
  }

  return (
    <div style={{ background: '#0a0a0a', color: 'white', minHeight: '100vh', padding: 20 }}>
      <h1 style={{ textAlign: 'center' }}>Choose Plan</h1>
      <p style={{ textAlign: 'center', color: '#aaa' }}>Pay with Bank Transfer - Fast Activation</p>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(250px,1fr))', gap: 15, maxWidth: 1000, margin: '30px auto' }}>
        {PLANS.map((p) => (
          <div key={p.name} style={{ background: '#111', border: '1px solid #333', borderRadius: 12, padding: 20, textAlign: 'center' }}>
            <h2>{p.name}</h2>
            <h1>₦{p.price.toLocaleString()}</h1>
            <p style={{ color: '#aaa' }}>{p.desc}</p>
            <button 
              onClick={() => { setSelected(p); setShowPay(true) }}
              style={{ width: '100%', padding: 12, background: '#00ff88', color: 'black', borderRadius: 8, fontWeight: 'bold', border: 'none', cursor: 'pointer', marginTop: 15 }}
            >
              Pay with Bank
            </button>
          </div>
        ))}
      </div>

      {showPay && selected && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.9)', display: 'flex', justifyContent: 'center', alignItems: 'center', padding: 15, zIndex: 100 }}>
          <div style={{ background: '#1a1a1a', padding: 25, borderRadius: 15, width: '100%', maxWidth: 400, textAlign: 'center', border: '1px solid #00ff88' }}>
            <h2>Pay ₦{selected.price.toLocaleString()} - {selected.name} Plan</h2>
            <p style={{ color: '#aaa' }}>Transfer to this Bank Account:</p>
            
            <div style={{ background: '#000', padding: 15, borderRadius: 10, margin: '15px 0' }}>
              <p style={{ margin: 0, color: '#888', fontSize: 12 }}>ACCOUNT NUMBER</p>
              <h1 style={{ margin: '5px 0', color: '#00ff88' }}>{BANK_NUMBER}</h1>
              <p style={{ margin: 0 }}>{BANK_NAME}</p>
              <p style={{ margin: '5px 0 0', fontSize: 12, color: '#aaa' }}>Bank: {BANK}</p>
              <p style={{ margin: '5px 0 0', fontSize: 11, color: '#666' }}>You can pay from any bank app</p>
            </div>

            <button onClick={copyNumber} style={{ width: '100%', padding: 12, background: 'white', color: 'black', borderRadius: 8, fontWeight: 'bold', border: 'none', cursor: 'pointer' }}>
              Copy Account Number
            </button>

            <input 
              value={senderName}
              onChange={(e) => setSenderName(e.target.value)}
              placeholder="Enter name you used to transfer"
              style={{ width: '100%', padding: 12, marginTop: 15, borderRadius: 8, border: '1px solid #333', background: '#000', color: 'white', boxSizing: 'border-box' }}
            />

            <button onClick={iHavePaid} style={{ width: '100%', padding: 12, background: '#25D366', color: 'white', borderRadius: 8, fontWeight: 'bold', border: 'none', cursor: 'pointer', marginTop: 10 }}>
              I Have Paid - Send on WhatsApp
            </button>

            <button onClick={() => setShowPay(false)} style={{ background: 'none', border: 'none', color: '#888', marginTop: 10, cursor: 'pointer' }}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
