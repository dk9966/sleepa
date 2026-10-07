---
name: screenmap-project
description: Project-specific guidance for the screenmap agent when it explores Sleepa.
---

# How to explore Sleepa

## Getting in
- On first launch a full-screen "You must be 18 or older" gate appears: tap **I am 18 or older**.
- The test account (ana@sleepa.test) is signed in on the simulator. If you land on the login screen, stop and report it. Never type credentials.
- Tabs at the bottom: **Home**, **Challenges**, **Wallet**, **You**.

## Screens deep links can't reach
- Challenges → the sliders icon left of the "Search challenges" box → capture the filter sheet as `challenges--modal`, then close it.
- Challenges → the **+** button right of the search box → `challenge/create`. Look at the form; do not submit.
- Home → a card under "Suggested events" or "Your events" → `event/[id]`.
- Wallet → **View transactions**, **Add money**, **Cash out** → capture each, then go back.
- You → **Official Rules** → `legal`.

## Real params
- `event/[id]` → use the id in `.screenmap/config.json`. Random ids show "not found"; don't mark that as a broken screen.

## Never touch
- Join with a stake, Pay, confirming Add money or Cash out, Create/submit, Save on the You tab.
- **Log out**, **Replay first-run prompts**, Connect/Sync Apple Health, Connect Oura, Open Health.
- Stripe sheets may be opened and captured, then cancelled. Never confirm a payment.
- Locally the server usually has no Stripe keys, so Wallet screens show "Stripe keys aren't on this server". That is the real local state; capture it as `ok`.

## Timing
- Home, Challenges, Wallet and event screens fetch from the local API: wait ~5s before capturing.
- Settings-style screens (legal, create) settle in ~2.5s.

## Notes vocabulary
- Describe what a user sees ("the filter sheet slides up over the list"), not how the code works.
