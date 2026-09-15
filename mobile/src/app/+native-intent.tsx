import { handleURLCallback } from "@stripe/stripe-react-native";

function isStripeReturn(path: string) {
  const lower = path.toLowerCase();
  return (
    lower.includes("stripe-redirect") ||
    lower.includes("safepay") ||
    lower.includes("financial-connections")
  );
}

export async function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  try {
    const stripeHandled = await handleURLCallback(path);
    if (stripeHandled || isStripeReturn(path)) {
      return "/wallet/payout";
    }
    return path;
  } catch {
    return isStripeReturn(path) ? "/wallet/payout" : path;
  }
}
