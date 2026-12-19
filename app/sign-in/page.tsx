import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { AuthForm } from '@/components/auth-form'
import { AuthShell } from '@/components/auth-shell'
import { getServerSession } from '@/lib/session'

export const metadata: Metadata = {
  title: 'Sign in',
  description: 'Sign in to AI Video App to manage your pass and payments.',
}

export default async function SignInPage() {
  const session = await getServerSession()
  if (session?.user) redirect('/dashboard')

  return (
    <AuthShell
      title="Welcome back"
      lede="Sign in to manage your pass, check your receipts and keep creating."
    >
      <AuthForm mode="sign-in" nextPath="/dashboard" />
    </AuthShell>
  )
}
