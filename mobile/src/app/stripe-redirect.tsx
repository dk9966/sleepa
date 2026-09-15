import { Redirect } from "expo-router";

export default function StripeRedirect() {
  return <Redirect href="/wallet/payout" />;
}
