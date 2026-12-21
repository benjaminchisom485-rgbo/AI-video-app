import type { ReactNode } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { Play, ShieldCheck } from 'lucide-react'

type AuthShellProps = {
  title: string
  lede: string
  children: ReactNode
}

export function AuthShell({ title, lede, children }: AuthShellProps) {
  return (
    <div className="auth-page">
      <aside className="auth-aside" aria-label="About AI Video App">
        <Link href="/" className="brand">
          <span className="brand-mark" aria-hidden="true">
            <Play size={15} fill="currentColor" strokeWidth={0} />
          </span>
          AI Video App
        </Link>

        <div className="auth-aside-copy">
          <h2>One pass. Every scene you can dream up.</h2>
          <p>
            Daily, weekly, monthly and yearly passes, paid in naira with card or bank
            transfer. Pick one and keep rendering until it expires.
          </p>
          <figure className="film-frame">
            <span className="film-sprocket" aria-hidden="true" />
            <div className="film-body">
              <Image
                src="/images/night-still.jpg"
                alt="A lone figure with an umbrella on a rain-soaked Lagos street at night, lit by an amber street lamp."
                fill
                loading="eager"
                sizes="440px"
              />
            </div>
            <span className="film-sprocket" aria-hidden="true" />
            <figcaption className="film-caption">
              <strong>
                <span className="rec-dot" aria-hidden="true" />
                Prompt 11 &middot; Rain on the mainland
              </strong>
              <span>00:00:21:04</span>
            </figcaption>
          </figure>
        </div>

        <p className="auth-aside-note">
          <ShieldCheck size={15} aria-hidden="true" />
          Payments processed on a secure provider page &middot; prices verified on our server
        </p>
      </aside>

      <main id="main" className="auth-main">
        <div className="auth-mobile-bar">
          <Link href="/" className="brand">
            <span className="brand-mark" aria-hidden="true">
              <Play size={15} fill="currentColor" strokeWidth={0} />
            </span>
            AI Video App
          </Link>
          <Link href="/" className="header-signin">
            Back home
          </Link>
        </div>

        <div className="auth-card">
          <h1 className="auth-title">{title}</h1>
          <p className="auth-lede">{lede}</p>
          {children}
        </div>
      </main>
    </div>
  )
}
