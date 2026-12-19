'use client'

import { useState, type FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowRight } from 'lucide-react'
import { authClient } from '@/lib/auth-client'

type Mode = 'sign-in' | 'sign-up'

type AuthErrorLike = { code?: string; message?: string; status?: number }

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function friendlyAuthError(error: AuthErrorLike | null, mode: Mode) {
  const code = error?.code ?? ''
  const message = error?.message ?? ''

  if (code === 'INVALID_EMAIL_OR_PASSWORD' || /invalid email or password/i.test(message)) {
    return 'That email and password combination does not match an account.'
  }
  if (code === 'USER_ALREADY_EXISTS' || /already exists/i.test(message)) {
    return mode === 'sign-up'
      ? 'An account with this email already exists. Sign in instead.'
      : 'That email and password combination does not match an account.'
  }
  if (code === 'PASSWORD_TOO_SHORT' || /password.*(short|8)/i.test(message)) {
    return 'Use a password with at least 8 characters.'
  }
  if (code === 'INVALID_EMAIL' || /invalid email/i.test(message)) {
    return 'Enter a valid email address.'
  }
  if (code === 'TOO_MANY_REQUESTS' || error?.status === 429) {
    return 'Too many attempts. Please wait a moment and try again.'
  }

  return mode === 'sign-in'
    ? 'We could not sign you in. Check your details and try again.'
    : 'We could not create your account. Please try again.'
}

export function AuthForm({ mode, nextPath }: { mode: Mode; nextPath: string }) {
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  const isSignUp = mode === 'sign-up'

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setError(null)

    const form = new FormData(event.currentTarget)
    const email = String(form.get('email') ?? '')
      .trim()
      .toLowerCase()
    const password = String(form.get('password') ?? '')
    const name = String(form.get('name') ?? '').trim()

    if (isSignUp && (name.length < 2 || name.length > 80)) {
      setError('Enter your name so we know who to greet on the dashboard.')
      return
    }
    if (!EMAIL_PATTERN.test(email) || email.length > 254) {
      setError('Enter a valid email address, like you@example.com.')
      return
    }
    if (isSignUp && password.length < 8) {
      setError('Use a password with at least 8 characters.')
      return
    }
    if (!isSignUp && password.length === 0) {
      setError('Enter your password.')
      return
    }

    setBusy(true)
    try {
      const result = isSignUp
        ? await authClient.signUp.email({ email, password, name })
        : await authClient.signIn.email({ email, password })

      if (result.error) {
        setError(friendlyAuthError(result.error as AuthErrorLike, mode))
        setBusy(false)
        return
      }

      router.replace(nextPath)
      router.refresh()
    } catch (submitError) {
      console.error('Auth request failed:', submitError)
      setError('We could not reach the server. Check your connection and try again.')
      setBusy(false)
    }
  }

  return (
    <>
      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        {error ? (
          <p className="form-error" role="alert" id="auth-error">
            {error}
          </p>
        ) : null}

        {isSignUp ? (
          <div className="field">
            <label className="field-label" htmlFor="name">
              Your name
            </label>
            <input
              className="field-input"
              id="name"
              name="name"
              type="text"
              autoComplete="name"
              placeholder="Ada Obi"
              maxLength={80}
              required
              aria-describedby={error ? 'auth-error' : undefined}
            />
          </div>
        ) : null}

        <div className="field">
          <label className="field-label" htmlFor="email">
            Email address
          </label>
          <input
            className="field-input"
            id="email"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="you@example.com"
            maxLength={254}
            required
            aria-describedby={error ? 'auth-error' : undefined}
          />
        </div>

        <div className="field">
          <label className="field-label" htmlFor="password">
            Password
          </label>
          <div className="field-wrap">
            <input
              className="field-input"
              id="password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete={isSignUp ? 'new-password' : 'current-password'}
              placeholder={isSignUp ? 'At least 8 characters' : 'Your password'}
              maxLength={128}
              required
              aria-describedby={isSignUp ? 'password-hint' : error ? 'auth-error' : undefined}
            />
            <button
              type="button"
              className="field-toggle"
              onClick={() => setShowPassword((value) => !value)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              aria-pressed={showPassword}
            >
              {showPassword ? 'Hide' : 'Show'}
            </button>
          </div>
          {isSignUp ? (
            <p className="form-hint" id="password-hint">
              8 characters or more. A passphrase you will remember works best.
            </p>
          ) : null}
        </div>

        <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
          {busy ? (
            <>
              <span className="spinner" aria-hidden="true" />
              {isSignUp ? 'Creating your account…' : 'Signing you in…'}
            </>
          ) : (
            <>
              {isSignUp ? 'Create account' : 'Sign in'}
              <ArrowRight size={16} aria-hidden="true" />
            </>
          )}
        </button>
      </form>

      <p className="auth-switch">
        {isSignUp ? (
          <>
            Already have an account? <Link href="/sign-in">Sign in</Link>
          </>
        ) : (
          <>
            New to AI Video App? <Link href="/sign-up">Create an account</Link>
          </>
        )}
      </p>
    </>
  )
}
