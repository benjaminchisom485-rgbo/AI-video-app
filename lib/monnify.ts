import { createHash, createHmac, timingSafeEqual } from 'node:crypto'

const DEFAULT_BASE_URL = 'https://api.monnify.com'

export class MonnifyError extends Error {
  code: string

  constructor(message: string, code = 'MONNIFY_ERROR') {
    super(message)
    this.name = 'MonnifyError'
    this.code = code
  }
}

function getConfig() {
  const apiKey = process.env.MONNIFY_API_KEY?.trim()
  const secretKey = process.env.MONNIFY_SECRET_KEY?.trim()
  const contractCode = process.env.MONNIFY_CONTRACT_CODE?.trim()

  if (!apiKey || !secretKey || !contractCode) {
    throw new MonnifyError('Monnify is not configured on this deployment.', 'MONNIFY_NOT_CONFIGURED')
  }

  // Monnify rejects test credentials on the live host and vice versa, so pick the
  // matching host from the key prefix unless MONNIFY_BASE_URL overrides it.
  const inferredBaseUrl = apiKey.startsWith('MK_TEST') ? 'https://sandbox.monnify.com' : DEFAULT_BASE_URL

  return {
    apiKey,
    secretKey,
    contractCode,
    baseUrl: (process.env.MONNIFY_BASE_URL?.trim() || inferredBaseUrl).replace(/\/+$/, ''),
  }
}

type TokenCache = { token: string; expiresAt: number; credentialKey: string }
const globalCache = globalThis as unknown as { __monnifyToken?: TokenCache }

async function getAccessToken(): Promise<string> {
  const { apiKey, secretKey, baseUrl } = getConfig()
  const credentialKey = createHash('sha256').update(`${apiKey}:${secretKey}`).digest('hex')
  const cached = globalCache.__monnifyToken

  if (cached && cached.credentialKey === credentialKey && cached.expiresAt > Date.now()) {
    return cached.token
  }

  const basic = Buffer.from(`${apiKey}:${secretKey}`).toString('base64')
  let res: Response
  try {
    res = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { Authorization: `Basic ${basic}`, 'Content-Type': 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(20000),
    })
  } catch {
    throw new MonnifyError('Could not reach Monnify. Please try again.', 'MONNIFY_UNREACHABLE')
  }

  const data = (await res.json().catch(() => null)) as
    | { requestSuccessful?: boolean; responseMessage?: string; responseBody?: { accessToken?: string; expiresIn?: number } }
    | null

  const token = data?.responseBody?.accessToken
  if (!res.ok || !data?.requestSuccessful || !token) {
    throw new MonnifyError('Monnify authentication failed. Check the API credentials.', 'MONNIFY_AUTH_FAILED')
  }

  const expiresInSeconds = Number(data.responseBody?.expiresIn) || 3000
  globalCache.__monnifyToken = {
    token,
    credentialKey,
    expiresAt: Date.now() + Math.max(60, expiresInSeconds - 120) * 1000,
  }
  return token
}

async function monnifyFetch(path: string, init: { method: string; body?: string }) {
  const { baseUrl } = getConfig()

  for (let attempt = 0; attempt < 2; attempt++) {
    const token = await getAccessToken()
    let res: Response
    try {
      res = await fetch(`${baseUrl}${path}`, {
        method: init.method,
        body: init.body,
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        cache: 'no-store',
        signal: AbortSignal.timeout(25000),
      })
    } catch {
      throw new MonnifyError('Could not reach Monnify. Please try again.', 'MONNIFY_UNREACHABLE')
    }

    if (res.status === 401 && attempt === 0) {
      globalCache.__monnifyToken = undefined
      continue
    }
    return res
  }

  throw new MonnifyError('Monnify request failed.', 'MONNIFY_REQUEST_FAILED')
}

export type InitializedTransaction = {
  checkoutUrl: string
  transactionReference: string
  paymentReference: string
}

export async function initializeMonnifyTransaction(input: {
  amount: number
  reference: string
  customerName: string
  customerEmail: string
  description: string
  redirectUrl: string
  metadata?: Record<string, string>
}): Promise<InitializedTransaction> {
  const { contractCode } = getConfig()

  const res = await monnifyFetch('/api/v1/merchant/transactions/init-transaction', {
    method: 'POST',
    body: JSON.stringify({
      amount: input.amount,
      currencyCode: 'NGN',
      paymentReference: input.reference,
      paymentDescription: input.description,
      contractCode,
      customerName: input.customerName,
      customerEmail: input.customerEmail,
      redirectUrl: input.redirectUrl,
      paymentMethods: ['CARD', 'ACCOUNT_TRANSFER'],
      ...(input.metadata ? { metaData: input.metadata } : {}),
    }),
  })

  const data = (await res.json().catch(() => null)) as
    | {
        requestSuccessful?: boolean
        responseMessage?: string
        responseBody?: {
          checkoutUrl?: string
          transactionReference?: string
          paymentReference?: string
        }
      }
    | null

  const body = data?.responseBody
  const checkoutUrl = typeof body?.checkoutUrl === 'string' ? body.checkoutUrl.trim() : ''

  if (!res.ok || !data?.requestSuccessful || !checkoutUrl) {
    const message =
      typeof data?.responseMessage === 'string' && data.responseMessage
        ? data.responseMessage
        : 'Monnify could not start this payment.'
    throw new MonnifyError(message, 'MONNIFY_INIT_FAILED')
  }

  if (!/^https:\/\//i.test(checkoutUrl)) {
    throw new MonnifyError('Monnify returned an insecure checkout link.', 'MONNIFY_INIT_FAILED')
  }

  return {
    checkoutUrl,
    transactionReference: typeof body?.transactionReference === 'string' ? body.transactionReference : '',
    paymentReference:
      typeof body?.paymentReference === 'string' && body.paymentReference
        ? body.paymentReference
        : input.reference,
  }
}

export type MonnifyTransactionStatus = {
  transactionReference: string
  paymentReference: string
  paymentStatus: string
  amountPaid: number
  paymentMethod: string | null
}

export async function getMonnifyTransactionStatus(
  transactionReference: string,
): Promise<MonnifyTransactionStatus> {
  const res = await monnifyFetch(`/api/v2/transactions/${encodeURIComponent(transactionReference)}`, {
    method: 'GET',
  })

  const data = (await res.json().catch(() => null)) as
    | {
        requestSuccessful?: boolean
        responseMessage?: string
        responseBody?: {
          transactionReference?: string
          paymentReference?: string
          paymentStatus?: string
          amountPaid?: number | string
          totalPayable?: number | string
          paymentMethod?: string
        }
      }
    | null

  const body = data?.responseBody
  if (!res.ok || !data?.requestSuccessful || !body) {
    throw new MonnifyError(
      typeof data?.responseMessage === 'string' && data.responseMessage
        ? data.responseMessage
        : 'Could not verify this transaction with Monnify.',
      'MONNIFY_VERIFY_FAILED',
    )
  }

  const rawAmount = Number(body.amountPaid ?? body.totalPayable ?? 0)

  return {
    transactionReference: String(body.transactionReference ?? transactionReference),
    paymentReference: String(body.paymentReference ?? ''),
    paymentStatus: String(body.paymentStatus ?? '').toUpperCase(),
    amountPaid: Number.isFinite(rawAmount) ? rawAmount : 0,
    paymentMethod: body.paymentMethod ? String(body.paymentMethod) : null,
  }
}

export function verifyMonnifyWebhookSignature(rawBody: string, signature: string | null): boolean {
  if (!signature) return false
  const secret = process.env.MONNIFY_SECRET_KEY?.trim()
  if (!secret) return false

  const expected = createHmac('sha512', secret).update(rawBody, 'utf8').digest('hex')
  const provided = signature.trim().toLowerCase()

  if (provided.length !== expected.length || !/^[0-9a-f]+$/.test(provided)) return false

  return timingSafeEqual(Buffer.from(expected, 'utf8'), Buffer.from(provided, 'utf8'))
}
