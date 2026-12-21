import { headers } from 'next/headers'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { PLAN_IDS } from '@/lib/plans'
import { countRecentPayments, createCheckout, getAppOrigin, PaymentError } from '@/lib/payments'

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

    await createCheckout({
      userId: session.user.id,
      customerName: session.user.name,
      customerEmail: session.user.email,
      planId: parsed.data.planId,
      origin: getAppOrigin(req),
    })

    return Response.json(
      { error: 'Payments are temporarily unavailable. Please try again shortly.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (error) {
    if (error instanceof PaymentError) {
      if (error.code === 'PAYMENTS_NOT_CONFIGURED') {
        console.error('Payments are not usable with the current configuration:', error.code)
        return Response.json(
          { error: 'Payments are temporarily unavailable. Please try again shortly.' },
          { status: 503 },
        )
      }
      if (error.code === 'UNKNOWN_PLAN') {
        return Response.json({ error: 'Choose a valid plan.' }, { status: 400 })
      }
      return Response.json({ error: error.message }, { status: 502 })
    }
    console.error('Payment initialization failed:', error)
    return Response.json(
      { error: 'Could not start your payment. Please try again.' },
      { status: 500 },
    )
  }
}
