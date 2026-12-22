# Project memory

## Product intent & audience

- Next.js web app where users create an account, land on a dashboard, and can create videos: **2 free video renders per account**, then a paywall leading to pass purchase.
- Video creation is a self-contained in-app render (cinematic motion scenes from a text prompt, playable/downloadable) — not AI video synthesis, which would require an external service the user rejected.
- Payments with verification that a real person paid (AI-assisted fraud detection) remains a priority; gateway choice still pending.
- Backend: app-owned Postgres (schema-file defined); hosted Supabase instance has no app tables; no local `.env` — DB connection is provisioned in the hosted environment.

## Brand personality & voice

- No explicit brand direction; existing copy is friendly and benefit-led ("2 free videos on us").

## Visual design & UX direction

- Dashboard uses a two-column layout with grid-based cards; existing styling patterns were reused for new components.
- Video studio: scene text input, suggested-prompt chips, render button with recording indicator and scene timer, playable/downloadable results, "free tier" card showing videos remaining.
- After quota exhaustion, render button is replaced by a paywall card linking to the pass purchase page.
- Sign-up copy mentions the 2-free-videos offer; preserve existing checkout/payment-status UX.

## Decisions, constraints & rationale

- **Monnify removed** — explicitly rejected; do not reintroduce.
- **No external APIs/services** ("i dont want anything that need api") — supersedes earlier Stripe plan. Stripe (with Radar AI fraud detection) is on hold, not definitively rejected; requires one-time external setup via `https://bolt.new/setup/stripe` if opted back in.
- Free-tier quota (2 videos) is **enforced server-side** to prevent bypass; a `videos` table was added to the schema; purchased pass unlocks unlimited renders.
- Authentication exists and leads sign-up directly to the dashboard.

## Open questions & assumptions

- User's payment decision pending: real payments via Stripe+Radar (Option A) vs. fully in-app simulated checkout with AI-style risk scoring (Option B, no real money moves).
- Assumed Stripe Radar's ML verification satisfies the "AI ensures a real person paid" requirement — unconfirmed.
- Any real payment requires an external provider; may need to re-explain if the user expects real money without one.
- Unknown whether other payment methods/currencies constrain gateway choice.
- Pass purchase flow exists but pricing/delivery details for unlocking unlimited renders are not yet specified by the user.