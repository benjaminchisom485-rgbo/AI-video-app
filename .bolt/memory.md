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
- New bank-transfer plans page (`/pay-bank`): dark cards (near-black backgrounds, `#00ff88` green accent buttons), auto-fit responsive grid, plans priced in ₦ (Daily/Weekly/Monthly/Yearly; Yearly includes "VIP").
- Payment flow modal: account details block with copy button, sender-name input, WhatsApp deep link to the owner for manual activation; supports `?plan=` deep links; selected plan is highlighted.

## Decisions, constraints & rationale

- **Bank transfer + WhatsApp manual activation** is now the live payment path: user transfers to an OPay account (details stored in the page, not in memory), submits sender name, and activation is confirmed manually via WhatsApp. The app does not auto-detect transfers.
- The page previously clashed with the existing passes page route and broke the build; it now lives at its own route (`/pay-bank`), linked from the passes page as a bank-transfer alternative.
- **Monnify removed** — explicitly rejected; do not reintroduce.
- **No external APIs/services** ("i dont want anything that need api") — supersedes earlier Stripe plan. Stripe (with Radar AI fraud detection) is on hold, not definitively rejected; requires one-time external setup via `https://bolt.new/setup/stripe` if opted back in. Card checkout is not connected.
- Free-tier quota (2 videos) is **enforced server-side** to prevent bypass; a `videos` table exists in the schema; purchased pass unlocks unlimited renders.
- Authentication exists and leads sign-up directly to the dashboard.

## Open questions & assumptions

- Activation for bank transfers is manual (owner confirms on WhatsApp); user hasn't specified how purchased passes get recorded/activated in the app (duration tracking, VIP perks for Yearly).
- Stripe+Radar vs. in-app simulated checkout remains an open decision from earlier; bank transfer may now be the preferred path but isn't confirmed as final.
- Assumed Stripe Radar's ML verification satisfies the "AI ensures a real person paid" requirement — unconfirmed; unclear if bank-transfer + WhatsApp review is considered sufficient.
- Unknown whether other payment methods/currencies constrain gateway choice.