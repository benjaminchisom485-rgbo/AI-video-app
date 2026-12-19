import { and, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { webhookEvents } from '@/lib/db/schema'
import { verifyMonnifyWebhookSignature } from '@/lib/monnify'
import {
  attachProviderReference,
  getPaymentByReference,
  isOpenPaymentStatus,
  logPaymentEvent,
  markPaymentFailed,
  verifyPayment,
} from '@/lib/payments'

export const runtime = 'nodejs'

const SUCCESS_EVENTS = new Set(['SUCCESSFUL_TRANSACTION'])
const FAILURE_EVENTS = new Set(['FAILED_TRANSACTION', 'REJECTED_TRANSACTION', 'TRANSACTION_FAILED'])

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
}

function asString(value: unknown) {
  return typeof value === 'string' ? value : ''
}

export async function POST(req: Request) {
  const rawBody = await req.text().catch(() => null)
  if (rawBody === null) return new Response('Bad request', { status: 400 })
  if (rawBody.length > 1_000_000) return new Response('Payload too large', { status: 413 })

  // Monnify signs the exact raw body with HMAC-SHA512 using the secret key.
  if (!verifyMonnifyWebhookSignature(rawBody, req.headers.get('monnify-signature'))) {
    return new Response('Invalid signature', { status: 401 })
  }

  let parsedBody: unknown
  try {
    parsedBody = JSON.parse(rawBody)
  } catch {
    return new Response('Invalid JSON', { status: 400 })
  }

  const payload = asRecord(parsedBody)
  const eventType = asString(payload.eventType).toUpperCase() || 'UNKNOWN'
  const eventData = asRecord(payload.eventData)
  const paymentReference = asString(eventData.paymentReference)
  const transactionReference = asString(eventData.transactionReference)

  let eventRowId: number | null = null

  try {
    const inserted = await db
      .insert(webhookEvents)
      .values({
        provider: 'monnify',
        eventType,
        providerTransactionReference: transactionReference,
        paymentReference,
        signatureValid: true,
        payload,
      })
      .onConflictDoNothing()
      .returning({ id: webhookEvents.id })

    if (inserted.length > 0) {
      eventRowId = inserted[0].id
    } else {
      const [existing] = await db
        .select()
        .from(webhookEvents)
        .where(
          and(
            eq(webhookEvents.provider, 'monnify'),
            eq(webhookEvents.eventType, eventType),
            eq(webhookEvents.providerTransactionReference, transactionReference),
          ),
        )
        .limit(1)

      if (existing?.processedAt) return new Response('OK', { status: 200 })
      eventRowId = existing?.id ?? null
    }
  } catch (error) {
    console.error('Failed to record Monnify webhook:', error)
    return new Response('Temporary failure', { status: 500 })
  }

  const finish = async (error?: string) => {
    if (eventRowId === null) return
    try {
      await db
        .update(webhookEvents)
        .set({ processedAt: error ? null : new Date(), processingError: error ?? null })
        .where(eq(webhookEvents.id, eventRowId))
    } catch (updateError) {
      console.error('Failed to update Monnify webhook record:', updateError)
    }
  }

  try {
    if (!paymentReference) {
      await finish()
      return new Response('OK', { status: 200 })
    }

    const payment = await getPaymentByReference(paymentReference)
    if (!payment) {
      await logPaymentEvent(paymentReference, 'webhook_unknown_payment', 'webhook', {
        eventType,
        transactionReference,
      })
      await finish()
      return new Response('OK', { status: 200 })
    }

    const linkedPayment = transactionReference
      ? await attachProviderReference(payment, transactionReference)
      : payment

    if (SUCCESS_EVENTS.has(eventType)) {
      const { verdict } = await verifyPayment(linkedPayment.reference, {
        source: 'webhook',
        force: true,
      })

      if (
        verdict === 'paid' ||
        verdict === 'amount_mismatch' ||
        verdict === 'failed' ||
        verdict === 'reference_mismatch'
      ) {
        await finish(verdict === 'reference_mismatch' ? 'Payment reference mismatch' : undefined)
        return new Response('OK', { status: 200 })
      }

      // Not settled yet according to Monnify: ask Monnify to retry this delivery.
      await finish('Payment not yet verified as successful')
      return new Response('Retry later', { status: 503 })
    }

    if (FAILURE_EVENTS.has(eventType)) {
      const { verdict } = await verifyPayment(linkedPayment.reference, {
        source: 'webhook',
        force: true,
      })

      if (verdict === 'error' && isOpenPaymentStatus(linkedPayment.status)) {
        await markPaymentFailed(
          linkedPayment.reference,
          'failed',
          `Monnify webhook reported ${eventType}`,
          'webhook',
        )
      }

      await finish()
      return new Response('OK', { status: 200 })
    }

    await finish()
    return new Response('OK', { status: 200 })
  } catch (error) {
    console.error('Monnify webhook processing failed:', error)
    await finish(error instanceof Error ? error.message : 'Unhandled webhook error')
    return new Response('Temporary failure', { status: 500 })
  }
}
