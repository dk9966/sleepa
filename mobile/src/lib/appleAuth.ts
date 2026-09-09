import * as AppleAuthentication from "expo-apple-authentication";
import { Platform } from "react-native";
import { api } from "./api";
import type { User } from "./types";

export const appleCapabilitiesOn = process.env.EXPO_PUBLIC_APPLE_CAPABILITIES !== "0";

export type AppleSession = {
  token: string;
  user: User;
};

function errorCode(err: unknown): string {
  return err && typeof err === "object" && "code" in err ? String(err.code) : "";
}

export function appleSignInCanceled(err: unknown): boolean {
  const code = errorCode(err);
  return code === "ERR_REQUEST_CANCELED" || code === "ERR_CANCELED";
}

export async function appleSignInAvailable(): Promise<boolean> {
  if (Platform.OS !== "ios" || !appleCapabilitiesOn) {
    return false;
  }
  return AppleAuthentication.isAvailableAsync();
}

export async function signInWithApple(): Promise<AppleSession> {
  const credential = await AppleAuthentication.signInAsync({
    requestedScopes: [
      AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
      AppleAuthentication.AppleAuthenticationScope.EMAIL,
    ],
  });
  if (!credential.identityToken) {
    throw new Error("Apple did not return a token");
  }
  const name = [credential.fullName?.givenName, credential.fullName?.familyName]
    .filter(Boolean)
    .join(" ");
  return api<AppleSession>("/auth/apple", {
    method: "POST",
    body: JSON.stringify({
      identityToken: credential.identityToken,
      name: name || undefined,
      email: credential.email || undefined,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    }),
  });
}
