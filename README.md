# Sleepa

Friends join a sleep event, pay an entry fee from an in-app wallet, and try to hit Oura goals that night (or over several nights). Everyone who finishes splits the pot. Miss a night and you don’t qualify. Money is held by Stripe; cash-out is ACH to a US bank (2–3 business days). Instant Payouts come later, once Stripe raises the platform’s daily Instant volume.

## Run it

Postgres on port 5432 (Docker Compose is included). Node 20+.

```bash
pnpm run setup
pnpm dev
```

- Web: http://localhost:3000
- API: http://localhost:4000
- iPhone (this Mac): plug in, unlock, same Wi‑Fi, then `pnpm phone`
- iPhone (Railway): plug in, unlock, then `pnpm phone:hosted`
- Simulator: `pnpm --filter mobile ios`

`pnpm phone` starts Postgres, the API, and Metro, then opens Sleepa on the connected iPhone. The app uses this Mac’s current address automatically — do not put a LAN IP in `mobile/.env`. First time, or after native/plugin changes: `pnpm phone:build`.

`pnpm phone:hosted` installs a Release build that talks to the Railway API. Leave `mobile/.env` on localhost. The hosted URL lives in `scripts/hosted-api.cjs`.

Demo login: `ana@sleepa.test` / `sleepwell`  
House invite code: `HOUSE1`  
Demo wallets are seeded with $100 minus the sample house event.

Copy [`mobile/.env.example`](mobile/.env.example) to `mobile/.env` if you do not have one. Leave `EXPO_PUBLIC_API_URL` as localhost. The Stripe publishable key can live only in the root `.env` as `STRIPE_PUBLISHABLE_KEY`.

## Oura

Register an API app at [cloud.ouraring.com/oauth/applications](https://cloud.ouraring.com/oauth/applications). Redirect URI:

```
http://localhost:3000/api/oura/callback
```

Scopes: `email personal daily`. The iOS app opens that same server callback, then returns to `sleepa://oura/callback`.

## Sign in with Apple

The iOS app already talks to `POST /auth/apple`. Audience is the bundle id:

```
APPLE_CLIENT_ID=app.edge.sleep
```

That value is in the root `.env`. Restart the API after changing it.

On [developer.apple.com/account](https://developer.apple.com/account) (paid team, not Personal Team):

1. Certificates, Identifiers & Profiles → Identifiers → **+** → App IDs → App.
2. Description `Sleepa`, explicit bundle id `app.edge.sleep`.
3. Enable **Sign in with Apple** (Primary App ID) and **Apple Pay**.
4. Register. If Xcode already created `app.edge.sleep`, open it and turn those two on.

In Xcode: the iOS app target → Signing & Capabilities → Team is the **paid** Daniel Ku team (not Personal Team) → Automatically manage signing. You want Sign in with Apple and Apple Pay listed, no yellow errors.

Rebuild after entitlements change (stop Metro first):

```
pnpm phone:build
```

**How to test**

Use a **real Apple ID already signed into the iPhone**. Do not make a dummy or throwaway Apple ID. App Store Connect sandbox testers are for in-app purchases, not Sign in with Apple — using one would mean signing out of iCloud on your phone.

1. Plug in the iPhone, unlock it, same Wi‑Fi as this Mac. Run `pnpm phone`.
2. Unlock the iPhone, open Sleepa, go to Log in. You should see Apple’s official **Continue with Apple** button.
3. Tap it. Confirm with Face ID or the device passcode. Do not type your Apple ID password into a password field if the sheet offers biometrics.
4. First time: Apple may ask to share or hide your email. Either is fine. You land on Home.
5. Optional check: a row in `auth_identities` with `provider = apple`.

Name and email are only sent the **first** time. Later taps send the token only; the server keeps the same user via Apple’s subject. To retry the first-time sheet: iPhone Settings → [your name] → Sign in with Apple → Sleepa → Stop Using Apple ID.

Simulator: typing the Apple ID password fails (`AKAuthenticationError -7003`). Sign into iCloud in Simulator Settings, enroll Face ID, then confirm with Matching Face. A physical iPhone is the real test.

If the button is missing, the build was made without the entitlement, or you are not on iOS. If you get `Invalid Apple token`, `APPLE_CLIENT_ID` does not match `app.edge.sleep`.

## Apple Health sleep

The iOS app asks for **read** access to Sleep in Apple Health. Duration and bedtime come from those nights. Oura is still what supplies a sleep score.

On [developer.apple.com/account](https://developer.apple.com/account), edit App ID `app.edge.sleep` and enable **HealthKit**. In Xcode: the iOS app target → Signing & Capabilities → HealthKit should appear (read, no background delivery).

Rebuild after entitlements change (stop Metro first):

```
pnpm phone:build
```

**How to test**

1. Physical iPhone with sleep in the Health app (Apple Watch, iPhone sleep, or a ring that writes to Apple Health). Simulator can show the permission sheet; it usually has no nights.
2. Log in, open Home or You, tap **Allow Apple Health sleep**.
3. iOS shows the Health access sheet. Turn **Sleep** on, then Allow.
4. Last sleep / in bed on Home should fill in. Profile should say Apple Health sleep is on.

To ask again: iPhone Settings → Health → Data Access & Devices → Sleepa → Turn Off All, then tap Allow in the app.

## Payments (Stripe test mode + Apple Pay)

Apple Pay goes through Stripe. Without Stripe test keys the wallet still opens; Add money stays disabled and demo users use their seeded balance.

1. Create a [Stripe](https://dashboard.stripe.com/register) account and stay in **Test mode**.
2. [API keys](https://dashboard.stripe.com/test/apikeys) → put them here:

Root `.env`:

```
STRIPE_SECRET_KEY=sk_test_...
STRIPE_PUBLISHABLE_KEY=pk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
```

`mobile/.env`:

```
EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_...
```

Restart the API after saving.

3. Merchant id (must match the app): Identifiers → **+** → Merchant IDs → `merchant.app.edge.sleep`. Then edit the App ID → Apple Pay → attach that merchant id.

4. Payment processing certificate (Stripe’s CSR, not Keychain):
   - [Stripe iOS certificates](https://dashboard.stripe.com/settings/ios_certificates) → Add new application → download the CSR.
   - Apple Developer → the merchant id → Create a **Payment Processing Certificate** → upload that CSR.
   - Download the `.cer` and upload it back to Stripe.

Do not generate your own CSR. That cert is what lets Apple encrypt the payload for Stripe.

Optional, for production-like webhook coverage:

```
stripe listen --forward-to localhost:4000/wallet/stripe-webhook
```

Paste the `whsec_...` into `STRIPE_WEBHOOK_SECRET`. Local Add money also confirms the PaymentIntent from the app, so a deposit can land without `stripe listen`. Keep the listener for cash-out and as a backup.

**How to test Apple Pay**

Stripe test mode wants a **real card in Wallet** on a physical iPhone. It will not charge the card. Apple’s sandbox test cards often fail with Stripe.

1. Plug in an iPhone, trust the computer, pick the paid team in Xcode if asked.
2. `pnpm phone` (or `pnpm phone:build` if the native app is not on the phone yet). Same Wi‑Fi as this Mac.
3. Log in (Apple or `ana@sleepa.test` / `sleepwell`).
4. Wallet → Add with Apple Pay or card. Apple Pay should sit at the top of Stripe’s sheet. Confirm with Face ID.

Success: available balance goes up and a posted deposit shows in History. Stripe Dashboard → Payments should show a **test** PaymentIntent.

If the sheet has cards but no Apple Pay: merchant id mismatch, missing entitlement, or the Stripe cert is not uploaded. If the sheet never opens: Stripe keys are missing or the API is unreachable from the phone.

Google Sign-In uses `GOOGLE_CLIENT_ID` on the server and `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` in the app.

## How an event settles

1. Join before 9pm in your timezone. The entry fee leaves your wallet.
2. Sleep. Oura supplies the score; Apple Health can supply duration and bedtime.
3. Hit every checked goal, every night, and you split the pool with the other finishers.
4. Miss a night (or no data after 2pm) and you don’t qualify.
5. If nobody finishes, entry fees return to wallets.
6. Cash out to a linked US bank over ACH (2–3 business days). Sleepa pays this from a Stripe float so users do not wait for card settlement.

## Production (Railway + live money)

Keep test and live on **separate databases**. Stripe already splits test vs live; Sleepa’s wallet lives in Postgres, so the DB has to split the same way.

| | Database | Stripe | Phone |
| --- | --- | --- | --- |
| Test | Docker Postgres on this Mac | `pk_test_` / `rk_test_` | `pnpm phone` (talks to this Mac) |
| Live | Railway Postgres | `pk_live_` / `rk_live_` | `pnpm phone:hosted` (talks to Railway) |

Do not put test Stripe keys on Railway again, and do not seed Railway. If you later want a hosted test API, add a second Railway **environment** with its own Postgres and test keys. Never reuse the live database for test money.

### Railway

1. New project → **Deploy from GitHub** (this repo).
2. Add **PostgreSQL**. On the API service, set `DATABASE_URL=${{Postgres.DATABASE_URL}}`.
3. The repo [`Dockerfile`](Dockerfile) and [`railway.toml`](railway.toml) build the server, run `pnpm --filter server db:migrate` before start, and serve `/health`.
4. Do **not** run `db:seed` on Railway. Demo wallets stay local.

API variables (Railway Variables, never git):

```
DATABASE_URL=${{Postgres.DATABASE_URL}}
SESSION_SECRET=<long random string>
CLIENT_URL=https://<optional-web>
PUBLIC_API_URL=https://<api>.up.railway.app
MOBILE_APP_SCHEME=sleepa
STRIPE_SECRET_KEY=rk_live_...
STRIPE_PUBLISHABLE_KEY=pk_live_...
STRIPE_WEBHOOK_SECRET=whsec_...
STRIPE_CONNECT_WEBHOOK_SECRET=whsec_...
APPLE_CLIENT_ID=app.edge.sleep
GOOGLE_CLIENT_ID=
OURA_CLIENT_ID=
OURA_CLIENT_SECRET=
OURA_REDIRECT_URI=
OURA_WEBHOOK_URL=
OURA_WEBHOOK_VERIFY_TOKEN=
```

Prefer a [restricted API key](https://docs.stripe.com/keys/restricted-api-keys.md) (`rk_test_` / later `rk_live_`) over a secret key.

### Live webhooks on the public API

In the Stripe **live** Dashboard, add two endpoints to `https://<api>.up.railway.app/wallet/stripe-webhook`:

- Account events: `payment_intent.succeeded`, `payout.paid`, `payout.failed`, `account.updated`
- Connect / connected-account events: same payout events, plus `v2.core.account[requirements].updated` if the Dashboard offers it

Paste the account signing secret into `STRIPE_WEBHOOK_SECRET` and the Connect signing secret into `STRIPE_CONNECT_WEBHOOK_SECRET`.

### Release iPhone build

`pnpm phone` still talks to this Mac. `pnpm phone:hosted` installs a Release build against the URL in [`scripts/hosted-api.cjs`](scripts/hosted-api.cjs). After Stripe goes live, put `pk_live_...` in the root `.env` as `STRIPE_LIVE_PUBLISHABLE_KEY` and run `pnpm phone:hosted` again. Leave `STRIPE_PUBLISHABLE_KEY` as `pk_test_...` so local (`pnpm phone`) stays on test money.

### Stripe live cutover (you, in the Dashboard)

Prove deposit / bank / cash-out locally with test keys (`pnpm phone`). Railway stays live-only. Then:

1. [Activate the account](https://dashboard.stripe.com/account/onboarding): legal entity, your identity, payout bank, 2FA.
2. [Connect platform profile](https://dashboard.stripe.com/settings/connect).
3. Tell Stripe what this is: skill-based sleep contests, entry fee, finishers split the pot, 18+ / Official Rules in the app. They can restrict prize-pool products. Do not describe it as a gift card.
4. [Financial Connections](https://dashboard.stripe.com/settings/financial-connections) — apply for live bank login. Test mode works without this; live does not.
5. Live restricted key + live publishable key. Put the secret/publishable/webhook keys only in Railway. On this Mac, put `pk_live_...` in `STRIPE_LIVE_PUBLISHABLE_KEY` for `pnpm phone:hosted`. Do not overwrite local `STRIPE_PUBLISHABLE_KEY`.
6. Live webhook endpoints (account + Connect) and a new `whsec_`. Set `STRIPE_WEBHOOK_SECRET` and `PUBLIC_API_URL`.
7. Live Apple Pay cert (test CSR is not reuseable):
   - [Stripe live iOS certificates](https://dashboard.stripe.com/settings/ios_certificates) → download CSR
   - Apple merchant id `merchant.app.edge.sleep` → Payment Processing Certificate → upload that CSR
   - Upload the `.cer` to **live** Stripe
   - Do not commit `stripe/apple_pay.cer`
8. [Go-live checklist](https://docs.stripe.com/get-started/checklist/go-live.md)
9. Cash-out float: keep [manual platform payouts](https://dashboard.stripe.com/settings/payouts) so settled funds are not swept to the company bank. Then [Add funds](https://dashboard.stripe.com/balance/overview) so **Available** USD covers cash-outs. Users get standard ACH in 2–3 business days. Instant Payouts stay off until Stripe raises daily volume.

US top-up timing (wait until the amount is **Available**, not Pending): ACH credit ~1–3 days, wire ~1–5 days, ACH debit ~5 days. First top-ups can take longer. Only admins with 2FA can add funds.

### First real money (founder only)

1. Release build pointed at Railway with **live** keys.
2. Deposit $10 with Apple Pay. Confirm the ledger and a live PaymentIntent in the Dashboard.
3. Finish identity + connect your own US bank.
4. Top up Stripe **Available** (float), wait until that amount shows as Available, then cash out. Confirm pending in History, then ACH in 2–3 business days.
5. Only then let other people use it.
