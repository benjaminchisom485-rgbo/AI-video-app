import Image from 'next/image'
import Link from 'next/link'
import {
  ArrowRight,
  BadgeCheck,
  Check,
  ReceiptText,
  ShieldCheck,
} from 'lucide-react'
import { PlanCard } from '@/components/plan-card'
import { SiteHeader } from '@/components/site-header'
import { formatNaira, PLANS } from '@/lib/plans'
import { getServerSession } from '@/lib/session'

const prompts = [
  'a danfo crossing Third Mainland Bridge at dusk',
  'bride\u2019s entrance, slow motion, confetti',
  'suya vendor at night, neon on wet asphalt',
  'lagoon sunset shot from a drone',
]

const steps = [
  {
    index: '01',
    title: 'Write your scene',
    text: 'Describe the shot in plain English or Pidgin. Set the mood, the camera move and how long it should run.',
  },
  {
    index: '02',
    title: 'Pick a pass',
    text: 'Daily, weekly, monthly or yearly. One price in naira, paid by card or bank transfer through Monnify.',
  },
  {
    index: '03',
    title: 'Render and download',
    text: 'Your pass unlocks unlimited renders until it expires. Export clips ready for Reels, TikTok or YouTube.',
  },
]

const trustItems = [
  {
    icon: ShieldCheck,
    title: 'Secured by Monnify',
    text: 'Checkout runs on Monnify\u2019s payment page. We never see or store your card details.',
  },
  {
    icon: BadgeCheck,
    title: 'Price checked before access',
    text: 'Every payment is confirmed with Monnify on our server and matched to the exact naira price of your plan before a pass activates.',
  },
  {
    icon: ReceiptText,
    title: 'Receipts that stay',
    text: 'Every payment, its status and its reference are saved in your dashboard for as long as your account exists.',
  },
]

export default async function LandingPage() {
  const session = await getServerSession()
  const user = session?.user ? { email: session.user.email } : null
  const signedIn = Boolean(user)
  const year = new Date().getFullYear()

  return (
    <>
      <SiteHeader user={user} variant="landing" />

      <main id="main">
        <section className="hero" aria-labelledby="hero-title">
          <div className="container">
            <div className="hero-grid">
              <div className="hero-copy">
                <p className="hero-kicker rise rise-1">Text-to-film &middot; built in Lagos</p>
                <h1 id="hero-title" className="hero-title rise rise-2">
                  Type a scene.
                  <br />
                  Get a <em>film.</em>
                </h1>
                <p className="hero-lede rise rise-3">
                  AI Video App turns a written scene into finished video &mdash; shots, motion and
                  sound &mdash; in minutes. Buy a pass in naira with card or bank transfer, then
                  create as much as you like until it runs out.
                </p>
                <div className="hero-actions rise rise-4">
                  {signedIn ? (
                    <Link href="/dashboard" className="btn btn-primary">
                      Open your dashboard
                      <ArrowRight size={17} aria-hidden="true" />
                    </Link>
                  ) : (
                    <Link href="/sign-up" className="btn btn-primary">
                      Create your account
                      <ArrowRight size={17} aria-hidden="true" />
                    </Link>
                  )}
                  <a href="#pricing" className="btn btn-ghost">
                    See passes
                  </a>
                </div>
                <p className="hero-meta rise rise-5">
                  <span>
                    <Check size={14} aria-hidden="true" />
                    No subscription lock-in
                  </span>
                  <span>
                    <Check size={14} aria-hidden="true" />
                    From {formatNaira(2000)} a day
                  </span>
                  <span>
                    <Check size={14} aria-hidden="true" />
                    Card &amp; bank transfer via Monnify
                  </span>
                </p>
              </div>

              <div className="hero-visual">
                <figure className="film-frame">
                  <span className="film-sprocket" aria-hidden="true" />
                  <div className="film-body">
                    <Image
                      src="/images/hero-still.jpg"
                      alt="A cinematic still of a dancer in an amber dress turning through a sunlit Lagos market at golden hour."
                      fill
                      priority
                      sizes="(min-width: 960px) 540px, 92vw"
                    />
                  </div>
                  <span className="film-sprocket" aria-hidden="true" />
                  <figcaption className="film-caption">
                    <strong>
                      <span className="rec-dot" aria-hidden="true" />
                      Prompt 03 &middot; Lagos golden hour
                    </strong>
                    <span>00:00:07:12 &middot; 24 fps</span>
                  </figcaption>
                </figure>
              </div>
            </div>

            <div className="prompt-strip rise rise-5">
              <span className="prompt-strip-label">Try a prompt</span>
              {prompts.map((prompt) => (
                <span key={prompt} className="prompt-chip">
                  {prompt}
                </span>
              ))}
            </div>
          </div>
        </section>

        <section className="section" id="how-it-works" aria-labelledby="how-title">
          <div className="container">
            <div className="section-head">
              <p className="eyebrow">How it works</p>
              <h2 id="how-title" className="section-title">
                From idea to export in three moves.
              </h2>
              <p className="section-lede">
                No timeline, no render farm, no software to install. Just a prompt, a pass and a
                finished clip.
              </p>
            </div>
            <ol className="steps">
              {steps.map((step) => (
                <li key={step.index} className="step">
                  <span className="step-index">{step.index}</span>
                  <h3 className="step-title">{step.title}</h3>
                  <p className="step-text">{step.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="section" id="pricing" aria-labelledby="pricing-title">
          <div className="container">
            <div className="section-head">
              <p className="eyebrow">Passes</p>
              <h2 id="pricing-title" className="section-title">
                One price. Unlimited scenes.
              </h2>
              <p className="section-lede">
                Every pass unlocks unlimited renders until it expires. No auto-renewal, no hidden
                charges, no dollar card needed.
              </p>
            </div>
            <div className="plans">
              {PLANS.map((plan) => (
                <PlanCard key={plan.id} plan={plan}>
                  <Link
                    href={signedIn ? `/plans?plan=${plan.id}` : `/sign-up?plan=${plan.id}`}
                    className={`btn btn-block ${plan.featured ? 'btn-primary' : 'btn-ghost'}`}
                  >
                    {signedIn ? `Choose ${plan.name}` : `Get ${plan.name}`}
                    <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                </PlanCard>
              ))}
            </div>
          </div>
        </section>

        <section className="section" aria-labelledby="trust-title">
          <div className="container">
            <div className="section-head">
              <p className="eyebrow">Payments</p>
              <h2 id="trust-title" className="section-title">
                Pay in naira, activate in seconds.
              </h2>
            </div>
            <div className="trust">
              {trustItems.map((item) => (
                <div key={item.title} className="trust-item">
                  <span className="trust-icon" aria-hidden="true">
                    <item.icon size={19} />
                  </span>
                  <h3 className="trust-title">{item.title}</h3>
                  <p className="trust-text">{item.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <div className="container">
          <section className="cta-band" aria-labelledby="cta-title">
            <div>
              <h2 id="cta-title">Your first scene is one prompt away.</h2>
              <p>Create an account, pick a pass, and start rendering tonight.</p>
            </div>
            {signedIn ? (
              <Link href="/plans" className="btn btn-dark">
                Get a pass
                <ArrowRight size={17} aria-hidden="true" />
              </Link>
            ) : (
              <Link href="/sign-up" className="btn btn-dark">
                Create your account
                <ArrowRight size={17} aria-hidden="true" />
              </Link>
            )}
          </section>
        </div>
      </main>

      <footer className="site-footer">
        <div className="container footer-inner">
          <span>&copy; {year} AI Video App. Cut in Lagos.</span>
          <span className="footer-links">
            {signedIn ? (
              <>
                <Link href="/dashboard">Dashboard</Link>
                <Link href="/plans">Passes</Link>
              </>
            ) : (
              <>
                <Link href="/sign-in">Sign in</Link>
                <Link href="/sign-up">Create account</Link>
              </>
            )}
          </span>
        </div>
      </footer>
    </>
  )
}
