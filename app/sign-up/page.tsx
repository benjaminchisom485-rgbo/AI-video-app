import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { AuthForm } from '@/components/auth-form'
import { AuthShell } from '@/components/auth-shell'
import { getPlan } from '@/lib/plans'
import { getServerSession } from '@/lib/session'

export const metadata: Metadata = {
  title: 'Create account',
  description: 'Create your AI Video App account and choose a pass to start rendering.',
}

export default async function SignUpPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string | string[] }>
}) {
  const session = await getServerSession()
  const params = await searchParams
  const requestedPlan = typeof params.plan === 'string' ? getPlan(params.plan) : undefined
  const nextPath = requestedPlan ? `/plans?plan=${requestedPlan.id}` : '/dashboard'

  if (session?.user) redirect(nextPath)

  return (
    <AuthShell
      title="Create your account"
      lede={
        requestedPlan
          ? `Almost there — create an account and we will take you straight to the ${requestedPlan.name}.`
          : 'Create a free account and render 2 videos on us — no payment needed until you want unlimited.'
      }
    >
      <AuthForm mode="sign-up" nextPath={nextPath} />
    </AuthShell>
  )
}
