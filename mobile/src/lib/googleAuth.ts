import { GoogleSignin, isErrorWithCode, statusCodes } from "@react-native-google-signin/google-signin";
import { Platform } from "react-native";
import { api } from "./api";
import type { User } from "./types";

export type GoogleSession = {
  token: string;
  user: User;
};

let configured = false;

export function configureGoogleSignIn() {
  if (configured) {
    return;
  }
  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
  if (!iosClientId) {
    return;
  }
  GoogleSignin.configure({
    iosClientId,
    webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
  });
  configured = true;
}

export function googleSignInCanceled(err: unknown): boolean {
  if (isErrorWithCode(err) && err.code === statusCodes.SIGN_IN_CANCELLED) {
    return true;
  }
  return err instanceof Error && err.name === "GoogleSignInCanceled";
}

export async function signInWithGoogle(): Promise<GoogleSession> {
  configureGoogleSignIn();
  if (!process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID) {
    throw new Error("Google login isn't set up yet");
  }
  if (Platform.OS === "android") {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: false });
  }
  const result = await GoogleSignin.signIn();
  if (result.type !== "success" || !result.data.idToken) {
    const canceled = new Error("canceled");
    canceled.name = "GoogleSignInCanceled";
    throw canceled;
  }
  return api<GoogleSession>("/auth/google", {
    method: "POST",
    body: JSON.stringify({
      idToken: result.data.idToken,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    }),
  });
}
