import type { Metadata, Viewport } from 'next'
import { Bricolage_Grotesque, Geist, Geist_Mono } from 'next/font/google'
import { Analytics } from '@vercel/analytics/next'
import './globals.css'

const display = Bricolage_Grotesque({
  subsets: ['latin'],
  variable: '--font-display',
  display: 'swap',
})

const sans = Geist({
  subsets: ['latin'],
  variable: '--font-sans',
  display: 'swap',
})

const mono = Geist_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  display: 'swap',
})

const siteUrl = process.env.NEXT_PUBLIC_APP_URL?.trim() || 'http://localhost:3000'

const title = 'AI Video App — Type a scene. Get a film.'
const description =
  'Turn written scenes into finished videos with AI. Choose a Daily, Weekly, Monthly or Yearly pass and pay securely in naira with card or bank transfer.'

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: title,
    template: '%s · AI Video App',
  },
  description,
  applicationName: 'AI Video App',
  keywords: ['AI video generator', 'text to video', 'AI filmmaking', 'Nigeria', 'naira'],
  openGraph: {
    type: 'website',
    siteName: 'AI Video App',
    title,
    description,
    images: [
      {
        url: '/images/hero-still.jpg',
        width: 1344,
        height: 756,
        alt: 'A cinematic still of a dancer in an amber dress in a sunlit Lagos market.',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title,
    description,
    images: ['/images/hero-still.jpg'],
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#0b0e12',
  colorScheme: 'dark',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable} ${mono.variable}`}>
      <body>
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        {children}
        <Analytics />
      </body>
    </html>
  )
}
