# Project memory

## Product intent & audience

- Next.js web app where users create an account, land on a dashboard, and create videos: **2 free video renders per account**, then a paywall leading to a pass purchase.
- Video creation is a self-contained in-app render (cinematic motion scenes from a text prompt, playable/downloadable) — not AI video synthesis, which the user rejected.
- Backend: app-owned Postgres (schema-file defined); hosted Supabase has no app tables; no local `.env` — DB connection provisioned in hosted environment.

## Brand personality & voice

- Friendly, benefit-led copy ("2 free videos on us"); dark theme with green accent carries an energetic, creator-focused feel.

## Visual design & UX direction

- Dashboard: two-column layout with grid-based cards; existing styling patterns reused for new components.
- Video studio: scene text input, suggested-prompt chips, render button with recording indicator and scene timer, playable/downloadable results, "free tier" card showing videos remaining; paywall card replaces render button at quota exhaustion.
- Passes grid: pressing "Pay" opens an **in-app checkout modal** (dark cards, `#00ff88` accent buttons) with OPay account details + copy button, amount, generated payment reference, sender-name input, and a pre-filled WhatsApp confirmation message (plan, amount, reference, sender name). Plans priced in ₦ (Daily/Weekly/Monthly/Yearly; Yearly includes "VIP"); selected plan highlighted; auto-fit responsive grid.
- Payments appear in the user's dashboard payment history with "Awaiting bank transfer" → "Paid" status labels.

## Decisions, constraints & rationale

- **Bank transfer is now a first-class in-app checkout flow**, not a separate page — user explicitly rejected a standalone bolt-on page. Checkouts are recorded in the payment system with a reference and tracked in payment history. The standalone `/pay-bank` route and the old external-checkout/poller code were removed.
- Owner transfers to an OPay account (details live in the checkout UI, not in memory); activation is confirmed manually via WhatsApp — the app does not auto-detect transfers.
- **Monnify removed** — explicitly rejected; do not reintroduce.
- **No external APIs/services** ("i dont want anything that need api") — supersedes earlier Stripe plan. Stripe (with Radar AI fraud detection) is on hold, not definitively rejected; card checkout is not connected.
- Free-tier quota (2 videos) is **enforced server-side** to prevent bypass; a `videos` table exists in the schema; purchased pass unlocks unlimited renders.
- Authentication exists and leads sign-up directly to the dashboard.

## Open questions & assumptions

- Pass activation after bank transfer is manual (owner confirms via WhatsApp); purchased passes aren't yet activated in the app automatically. Proposed next step: an owner page to activate a pass by pasting its payment reference — not yet confirmed.
- Duration tracking and VIP perks for the Yearly plan are unspecified.
- Stripe+Radar vs. in-app bank-transfer flow remains an open final decision; bank transfer appears to be the preferred path but isn't confirmed as permanent.
- Assumed Stripe Radar's ML verification satisfied the "AI ensures a real person paid" requirement — unconfirmed; unclear if bank-transfer + WhatsApp review is considered sufficient.
- Unknown whether other payment methods/currencies constrain gateway choice.