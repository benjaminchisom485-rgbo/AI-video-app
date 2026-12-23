import { headers } from 'next/headers'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { PLAN_IDS } from '@/lib/plans'
import { countRecentPayments, createCheckout } from '@/lib/payments'

export const runtime = 'nodejs'

const bodySchema = z.object({ planId: z.enum(PLAN_IDS) })

export async function POST(req: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) {
    return Response.json({ error: 'Please sign in to continue.' }, { status: 401 })
  }

  let json: unknown
  try {
    json = await req.json()
  } catch {
    return Response.json({ error: 'Invalid request.' }, { status: 400 })
  }

  const parsed = bodySchema.safeParse(json)
  if (!parsed.success) {
    return Response.json({ error: 'Choose a valid plan.' }, { status: 400 })
  }

  try {
    const recentAttempts = await countRecentPayments(session.user.id)
    if (recentAttempts >= 6) {
      return Response.json(
        { error: 'Too many checkout attempts. Please wait a minute and try again.' },
        { status: 429 },
      )
    }

    const result = await createCheckout({
      userId: session.user.id,
      customerName: session.user.name,
      customerEmail: session.user.email,
      planId: parsed.data.planId,
    })

    return Response.json(
      { reference: result.reference },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (error) {
    console.error('Payment initialization failed:', error)
    return Response.json(
      { error: error instanceof Error && error.message === 'That plan does not exist.' ? 'Choose a valid plan.' : 'Could not start your payment. Please try again.' },
      { status: error instanceof Error && error.message === 'That plan does not exist.' ? 400 : 500 },
    )
  }
}
