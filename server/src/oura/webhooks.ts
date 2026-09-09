import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "../env.js";

export function verifyOuraSignature(
  timestamp: string,
  rawBody: string,
  signature: string
): boolean {
  const hmac = createHmac("sha256", env.OURA_CLIENT_SECRET);
  hmac.update(timestamp + rawBody);
  const expected = hmac.digest("hex").toUpperCase();
  const received = signature.toUpperCase();
  if (expected.length !== received.length) {
    return false;
  }
  return timingSafeEqual(Buffer.from(expected), Buffer.from(received));
}

export async function ensureWebhookSubscriptions(): Promise<void> {
  if (!env.OURA_WEBHOOK_URL || !env.OURA_CLIENT_ID || !env.OURA_CLIENT_SECRET) {
    return;
  }

  const existing = await listSubscriptions();
  const wanted = [
    { event_type: "create", data_type: "daily_sleep" },
    { event_type: "update", data_type: "daily_sleep" },
    { event_type: "create", data_type: "sleep" },
    { event_type: "update", data_type: "sleep" },
  ];

  for (const spec of wanted) {
    const already = existing.some(
      (row) =>
        row.event_type === spec.event_type &&
        row.data_type === spec.data_type &&
        row.callback_url === env.OURA_WEBHOOK_URL
    );
    if (already) {
      continue;
    }
    await createSubscription(spec.event_type, spec.data_type);
  }
}

type Subscription = {
  callback_url: string;
  event_type: string;
  data_type: string;
};

async function listSubscriptions(): Promise<Subscription[]> {
  const res = await fetch("https://api.ouraring.com/v2/webhook/subscription", {
    headers: clientHeaders(),
  });
  if (!res.ok) {
    return [];
  }
  return (await res.json()) as Subscription[];
}

async function createSubscription(eventType: string, dataType: string): Promise<void> {
  await fetch("https://api.ouraring.com/v2/webhook/subscription", {
    method: "POST",
    headers: { ...clientHeaders(), "Content-Type": "application/json" },
    body: JSON.stringify({
      callback_url: env.OURA_WEBHOOK_URL,
      verification_token: env.OURA_WEBHOOK_VERIFY_TOKEN || env.SESSION_SECRET,
      event_type: eventType,
      data_type: dataType,
    }),
  });
}

function clientHeaders(): Record<string, string> {
  return {
    "x-client-id": env.OURA_CLIENT_ID,
    "x-client-secret": env.OURA_CLIENT_SECRET,
  };
}
