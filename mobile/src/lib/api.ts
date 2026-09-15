import Constants from "expo-constants";
import { NativeModules } from "react-native";
import { getToken } from "./session";

const API_PORT = 4000;
const FETCH_MS = 8_000;
export const WITHDRAW_MS = 25_000;

function hostnameFrom(value: string | undefined | null): string | null {
  if (!value) {
    return null;
  }
  const raw = value.trim();
  try {
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) {
      return new URL(raw).hostname || null;
    }
    return new URL(`http://${raw}`).hostname || null;
  } catch {
    return null;
  }
}

function isLoopback(host: string): boolean {
  return host === "localhost" || host === "127.0.0.1" || host === "0.0.0.0" || host === "::1";
}

function isUsableDevHost(host: string | null): host is string {
  return Boolean(host && !isLoopback(host) && !host.startsWith("169.254."));
}

function bundleScriptURL(): string | undefined {
  try {
    const SourceCode = require("react-native/Libraries/NativeModules/specs/NativeSourceCode")
      .default as { getConstants?: () => { scriptURL?: string } };
    const url = SourceCode.getConstants?.()?.scriptURL;
    if (url) {
      return url;
    }
  } catch {
    // NativeModules fallback below
  }
  return NativeModules.SourceCode?.scriptURL as string | undefined;
}

function extraConfig(): { devApiHost?: string; hostedApiUrl?: string } {
  return (Constants.expoConfig?.extra ?? {}) as { devApiHost?: string; hostedApiUrl?: string };
}

function hostedApiUrl(): string | null {
  const fromEnv = (process.env.EXPO_PUBLIC_HOSTED_API_URL ?? "").replace(/\/$/, "");
  const fromExtra = (extraConfig().hostedApiUrl ?? "").replace(/\/$/, "");
  return fromEnv || fromExtra || null;
}

function packagerHost(): string | null {
  const extra = extraConfig();
  const candidates = [
    bundleScriptURL(),
    Constants.expoConfig?.hostUri,
    Constants.expoGoConfig?.debuggerHost,
    extra?.devApiHost,
  ];
  for (const candidate of candidates) {
    const host = hostnameFrom(candidate);
    if (isUsableDevHost(host)) {
      return host;
    }
  }
  return null;
}

export function getApiUrl(): string {
  const fromEnv = (process.env.EXPO_PUBLIC_API_URL ?? `http://localhost:${API_PORT}`).replace(/\/$/, "");
  if (!__DEV__) {
    return hostedApiUrl() || fromEnv;
  }
  const host = packagerHost();
  if (host) {
    return `http://${host}:${API_PORT}`;
  }
  return fromEnv;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public extra: Record<string, unknown> = {}
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs = FETCH_MS): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function api<T>(path: string, init: RequestInit & { timeoutMs?: number } = {}): Promise<T> {
  const { timeoutMs, ...requestInit } = init;
  const apiUrl = getApiUrl();
  const headers = new Headers(requestInit.headers);
  if (requestInit.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const token = await getToken();
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  let res: Response;
  try {
    res = await fetchWithTimeout(`${apiUrl}${path}`, { ...requestInit, headers }, timeoutMs ?? FETCH_MS);
  } catch {
    throw new ApiError(`Can't reach the API at ${apiUrl}. Run pnpm phone (or pnpm --filter server dev).`, 0);
  }
  const data = (await res.json().catch(() => ({}))) as T & {
    error?: string;
    code?: string;
    neededCents?: number;
    availableCents?: number;
  };

  if (!res.ok) {
    throw new ApiError(data.error || `Request failed (${res.status})`, res.status, {
      code: data.code,
      neededCents: data.neededCents,
      availableCents: data.availableCents,
    });
  }
  return data;
}
