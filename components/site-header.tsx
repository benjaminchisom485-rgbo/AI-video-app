import Link from 'next/link'
import { Play } from 'lucide-react'
import { SignOutButton } from '@/components/sign-out-button'

type SiteHeaderProps = {
  user: { email: string } | null
  variant?: 'landing' | 'app'
  current?: 'dashboard' | 'plans'
}

export function SiteHeader({ user, variant = 'landing', current }: SiteHeaderProps) {
  return (
    <header className={`site-header${variant === 'app' ? ' site-header--app' : ''}`}>
      <div className="container header-inner">
        <Link href="/" className="brand" aria-label="AI Video App — home">
          <span className="brand-mark" aria-hidden="true">
            <Play size={15} fill="currentColor" strokeWidth={0} />
          </span>
          <span className="brand-label">AI Video App</span>
        </Link>

        {variant === 'landing' ? (
          <nav className="site-nav site-nav--landing" aria-label="Primary">
            <a className="nav-link" href="#how-it-works">
              How it works
            </a>
            <a className="nav-link" href="#pricing">
              Passes
            </a>
          </nav>
        ) : (
          <nav className="site-nav site-nav--app" aria-label="Primary">
            <Link
              href="/dashboard"
              className="nav-link"
              aria-current={current === 'dashboard' ? 'page' : undefined}
            >
              Dashboard
            </Link>
            <Link
              href="/plans"
              className="nav-link"
              aria-current={current === 'plans' ? 'page' : undefined}
            >
              Passes
            </Link>
          </nav>
        )}

        <div className="header-actions">
          {variant === 'app' || user ? (
            <>
              {user ? (
                <span className="header-email" title={user.email}>
                  {user.email}
                </span>
              ) : null}
              {variant === 'landing' ? (
                <Link href="/dashboard" className="btn btn-primary btn-sm">
                  Open dashboard
                </Link>
              ) : (
                <SignOutButton />
              )}
            </>
          ) : (
            <>
              <Link href="/sign-in" className="header-signin">
                Sign in
              </Link>
              <Link href="/sign-up" className="btn btn-primary btn-sm">
                Start creating
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  )
}
