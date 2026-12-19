import { betterAuth } from 'better-auth'
import { pool } from '@/lib/db'

function resolveBaseUrl() {
  if (process.env.BETTER_AUTH_URL) return process.env.BETTER_AUTH_URL
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  }
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`
  return process.env.V0_RUNTIME_URL
}

const extraTrustedOrigins = (process.env.BETTER_AUTH_TRUSTED_ORIGINS ?? '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean)

const PREVIEW_HOST_SUFFIXES = ['.v0.build', '.v0.app', '.vercel.run']

// The v0 preview proxy forwards to the dev server with an internal Host
// header, so the public preview origin only shows up in the browser's Origin
// header. Wildcard patterns cover those v0-owned preview hosts in development.
const previewOriginPatterns = PREVIEW_HOST_SUFFIXES.map((suffix) => `https://*${suffix}`)

const staticTrustedOrigins = [
  ...(process.env.NODE_ENV === 'development'
    ? [
        'http://localhost:3000',
        'http://127.0.0.1:3000',
        ...previewOriginPatterns,
        ...(process.env.V0_RUNTIME_URL ? [process.env.V0_RUNTIME_URL] : []),
        ...(process.env.V0_DEV_APP_URL ? [process.env.V0_DEV_APP_URL] : []),
        ...(process.env.V0_BUILD_URL ? [process.env.V0_BUILD_URL] : []),
        ...(process.env.V0_SANDBOX_URL ? [process.env.V0_SANDBOX_URL] : []),
      ]
    : []),
  ...(process.env.NODE_ENV === 'production'
    ? [
        ...(process.env.VERCEL_URL ? [`https://${process.env.VERCEL_URL}`] : []),
        ...(process.env.VERCEL_PROJECT_PRODUCTION_URL
          ? [`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`]
          : []),
      ]
    : []),
  ...extraTrustedOrigins,
]

function firstHeaderValue(value: string | null) {
  return value?.split(',')[0]?.trim() || null
}

// A workspace preview can be served through a proxy host (for example
// *.v0.build) that is not present in the dev server's environment, leaving the
// V0_* variables above unset. In development, accept an Origin only when it
// matches the exact host this request was addressed to, so a cross-site origin
// can never become trusted.
function developmentRequestOrigin(request?: Request) {
  if (process.env.NODE_ENV !== 'development' || !request) return []
  const origin = request.headers.get('origin')
  if (!origin) return []

  let requestUrl: URL | null = null
  try {
    requestUrl = new URL(request.url)
  } catch {
    requestUrl = null
  }

  const protocols = new Set<string>(['https'])
  if (requestUrl) protocols.add(requestUrl.protocol.slice(0, -1))
  const forwardedProto = firstHeaderValue(request.headers.get('x-forwarded-proto'))
  if (forwardedProto === 'http' || forwardedProto === 'https') protocols.add(forwardedProto)

  const hosts = [
    requestUrl?.host,
    firstHeaderValue(request.headers.get('host')),
    firstHeaderValue(request.headers.get('x-forwarded-host')),
  ]

  for (const host of hosts) {
    if (!host) continue
    for (const protocol of protocols) {
      try {
        const candidate = new URL(`${protocol}://${host}`)
        const hostname = candidate.hostname.toLowerCase()
        const isPreviewHost =
          hostname === 'localhost' ||
          hostname === '127.0.0.1' ||
          PREVIEW_HOST_SUFFIXES.some((suffix) => hostname.endsWith(suffix))
        if (isPreviewHost && candidate.origin === origin) return [origin]
      } catch {
        // Ignore malformed host header values.
      }
    }
  }

  return []
}

const staticBaseUrl = resolveBaseUrl()

// In development there is no static public URL to configure, so let Better
// Auth resolve the base URL per request from the allowed hosts instead of
// leaving it unset. The preview wildcards also register as trusted origins.
const developmentBaseUrl = {
  allowedHosts: ['localhost:3000', '127.0.0.1:3000', ...PREVIEW_HOST_SUFFIXES.map((suffix) => `*${suffix}`)],
  fallback: 'http://localhost:3000',
}

export const auth = betterAuth({
  database: pool,
  baseURL:
    staticBaseUrl ?? (process.env.NODE_ENV === 'development' ? developmentBaseUrl : undefined),
  emailAndPassword: {
    enabled: true,
    autoSignIn: true,
  },
  trustedOrigins: (request) => [
    ...staticTrustedOrigins,
    ...developmentRequestOrigin(request),
  ],
  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
  },
  ...(process.env.NODE_ENV === 'development'
    ? {
        advanced: {
          // The v0 preview renders inside a cross-site iframe, so the session
          // cookie must be SameSite=None; Secure to survive navigation.
          defaultCookieAttributes: {
            sameSite: 'none' as const,
            secure: true,
          },
        },
      }
    : {}),
})
