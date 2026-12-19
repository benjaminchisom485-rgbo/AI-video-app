import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'

export default function NotFound() {
  return (
    <main id="main" className="container">
      <div className="not-found">
        <p className="not-found-code">404 &middot; Scene not found</p>
        <h1 className="page-title">This page is not on the call sheet.</h1>
        <p className="page-lede">
          The link may have expired or the page moved. Head back home or open your dashboard to
          pick up where you left off.
        </p>
        <Link href="/" className="btn btn-primary">
          <ArrowLeft size={16} aria-hidden="true" />
          Back home
        </Link>
      </div>
    </main>
  )
}
