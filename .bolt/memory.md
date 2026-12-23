# Project memory

## Product intent & audience

- Next.js web app where users create an account, land on a dashboard, and create videos: **2 free video renders per account**, then a paywall leading to a pass purchase.
- **Direction shift: real AI video generation.** User has an API key for an AI video service to replace the in-app simulated render (previous simulation rejected in favor of actual AI synthesis). Provider not yet identified; key to be stored as a project secret (e.g. `VIDEO_API_KEY` env var), never in chat or client code.
- Backend: app-owned Postgres (schema-file defined); DB connection provisioned in hosted environment, no local `.env`.

## Brand personality & voice

- Friendly, benefit-led copy ("2 free videos on us"); dark theme with green accent carries an energetic, creator-focused feel.

## Visual design & UX direction

- Dashboard: two-column layout with grid-based cards; existing styling patterns reused for new components.
- Video studio (to be adapted for real AI renders): scene text input, suggested-prompt chips, render button with progress state, playable/downloadable results, "free tier" card showing videos remaining; paywall card replaces render button at quota exhaustion. Graceful error state on API failure (no free credit consumed).
- Passes grid: "Pay" opens an **in-app checkout modal** (dark cards, `#00ff88` accent buttons) with OPay account details + copy button, amount, generated payment reference, sender-name input, and pre-filled WhatsApp confirmation message. Plans priced in ₦ (Daily/Weekly/Monthly/Yearly; Yearly includes "VIP"); selected plan highlighted; auto-fit responsive grid.
- Payments appear in dashboard payment history with "Awaiting bank transfer" → "Paid" status labels.

## Decisions, constraints & rationale

- **Real AI video API planned**: requests go through the server so the key stays hidden from the browser; free-tier quota still enforced server-side; existing fallback simulation may remain as graceful-degradation path (unconfirmed).
- **Bank transfer is a first-class in-app checkout flow**, not a separate page — user explicitly rejected a standalone bolt-on page. Checkouts recorded with a reference and tracked in payment history; standalone `/pay-bank` route and old external-checkout/poller code removed.
- Owner transfers to an OPay account (details live only in the checkout UI); activation confirmed manually via WhatsApp — no auto-detection of transfers.
- **Monnify removed** — explicitly rejected; do not reintroduce.
- **No external payment APIs** ("i dont want anything that need api") — supersedes earlier Stripe plan; this constraint applied to payments, while the user separately supplies their own AI video API key. Stripe + Radar on hold, not definitively rejected.
- Free-tier quota (2 videos) enforced server-side; a `videos` table exists in the schema; purchased pass unlocks unlimited renders.
- Authentication exists and leads sign-up directly to the dashboard.

## Open questions & assumptions

- **Which AI video provider is the key for?** (Runway, Luma, Kling, Pika, Replicate, etc.) — required before integration; key must be added to project secrets, not chat.
- Pass activation after bank transfer is manual via WhatsApp; proposed owner page to activate a pass by pasting its payment reference — not yet confirmed.
- Duration tracking and VIP perks for the Yearly plan are unspecified.
- Whether the in-app simulation is kept as fallback or fully replaced by the AI API is undecided.
- Whether "no external APIs" extends beyond payments once the AI video integration lands.
- Stripe+Radar vs. bank-transfer flow remains an open final decision; bank transfer appears preferred but isn't confirmed as permanent.