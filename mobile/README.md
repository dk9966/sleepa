# Sleepa iOS app

Expo React Native client for Sleepa. Sign in with email, Apple, or Google. Entry fees come from an in-app Stripe wallet. Cash-out is Instant.

This is not Expo Go. Apple Pay, Sign in with Apple, and Stripe need a dev client:

```bash
pnpm --filter mobile ios
```

Copy `.env.example` to `.env`. Use `http://localhost:4000` for the simulator, or your machine’s LAN IP for a physical phone.

Sign in with Apple and Apple Pay need a paid Apple Developer team, a native rebuild after entitlements change, and (for Apple Pay) Stripe test keys plus the merchant certificate. Step-by-step testing is in the root [README](../README.md).
