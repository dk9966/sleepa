import { env } from "../env.js";

const API = "https://api.ouraring.com";
const AUTH = "https://cloud.ouraring.com/oauth/authorize";
const TOKEN = "https://api.ouraring.com/oauth/token";

export const OURA_SCOPES = "email personal daily";

export type OuraTokens = {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
};

export type DailySleepDoc = {
  id: string;
  day: string;
  score: number | null;
};

export type SleepPeriodDoc = {
  id: string;
  day: string;
  type?: string | null;
  total_sleep_duration?: number | null;
  bedtime_start?: string | null;
  bedtime_end?: string | null;
};

export function authorizeUrl(state: string): string {
  const params = new URLSearchParams({
    client_id: env.OURA_CLIENT_ID,
    redirect_uri: env.OURA_REDIRECT_URI,
    response_type: "code",
    scope: OURA_SCOPES,
    state,
  });
  return `${AUTH}?${params.toString()}`;
}

export async function exchangeCode(code: string): Promise<OuraTokens> {
  return tokenRequest({
    grant_type: "authorization_code",
    code,
    redirect_uri: env.OURA_REDIRECT_URI,
  });
}

export async function refreshTokens(refreshToken: string): Promise<OuraTokens> {
  return tokenRequest({
    grant_type: "refresh_token",
    refresh_token: refreshToken,
  });
}

async function tokenRequest(body: Record<string, string>): Promise<OuraTokens> {
  const params = new URLSearchParams({
    ...body,
    client_id: env.OURA_CLIENT_ID,
    client_secret: env.OURA_CLIENT_SECRET,
  });

  const res = await fetch(TOKEN, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: params,
  });

  if (!res.ok) {
    throw new Error(`Oura token error ${res.status}`);
  }

  return (await res.json()) as OuraTokens;
}

export async function ouraGet<T>(
  accessToken: string,
  path: string,
  query: Record<string, string> = {}
): Promise<T> {
  const url = new URL(`${API}${path}`);
  for (const [key, value] of Object.entries(query)) {
    url.searchParams.set(key, value);
  }

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    throw new Error(`Oura API ${path} failed (${res.status})`);
  }

  return (await res.json()) as T;
}

export async function listDailySleep(
  accessToken: string,
  startDate: string,
  endDate: string
): Promise<DailySleepDoc[]> {
  const data = await ouraGet<{ data: DailySleepDoc[] }>(
    accessToken,
    "/v2/usercollection/daily_sleep",
    { start_date: startDate, end_date: endDate }
  );
  return data.data ?? [];
}

export async function listSleepPeriods(
  accessToken: string,
  startDate: string,
  endDate: string
): Promise<SleepPeriodDoc[]> {
  const data = await ouraGet<{ data: SleepPeriodDoc[] }>(
    accessToken,
    "/v2/usercollection/sleep",
    { start_date: startDate, end_date: endDate }
  );
  return data.data ?? [];
}

export async function getDailySleepById(
  accessToken: string,
  id: string
): Promise<DailySleepDoc> {
  return ouraGet<DailySleepDoc>(accessToken, `/v2/usercollection/daily_sleep/${id}`);
}

export async function getSleepPeriodById(
  accessToken: string,
  id: string
): Promise<SleepPeriodDoc> {
  return ouraGet<SleepPeriodDoc>(accessToken, `/v2/usercollection/sleep/${id}`);
}

export async function getOuraUserId(accessToken: string): Promise<string | null> {
  try {
    const info = await ouraGet<{ id?: string }>(accessToken, "/v2/usercollection/personal_info");
    return info.id ?? null;
  } catch {
    return null;
  }
}
