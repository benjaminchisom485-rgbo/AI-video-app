'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { LogOut } from 'lucide-react'
import { authClient } from '@/lib/auth-client'

export function SignOutButton() {
  const router = useRouter()
  const [busy, setBusy] = useState(false)

  async function handleSignOut() {
    if (busy) return
    setBusy(true)
    try {
      await authClient.signOut()
      router.replace('/')
      router.refresh()
    } catch (error) {
      console.error('Sign out failed:', error)
      setBusy(false)
    }
  }

  return (
    <button
      type="button"
      className="btn btn-ghost btn-sm"
      onClick={handleSignOut}
      disabled={busy}
      aria-label="Sign out"
      title="Sign out"
    >
      <LogOut size={15} aria-hidden="true" />
      <span className="signout-label">{busy ? 'Signing out…' : 'Sign out'}</span>
    </button>
  )
}
