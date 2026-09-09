import { router } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { AppleSignInButton } from "@/components/AppleSignInButton";
import { Brand } from "@/components/Brand";
import { GoogleSignInButton } from "@/components/GoogleSignInButton";
import { Screen } from "@/components/Screen";
import { appleSignInCanceled, signInWithApple } from "@/lib/appleAuth";
import { useAuth } from "@/lib/auth";
import { configureGoogleSignIn, googleSignInCanceled, signInWithGoogle } from "@/lib/googleAuth";
import { colors, fonts } from "@/lib/theme";
import type { User } from "@/lib/types";

export default function LoginScreen() {
  const { signIn } = useAuth();
  const [error, setError] = useState("");

  useEffect(() => {
    configureGoogleSignIn();
  }, []);

  async function finish(token: string, user: User) {
    await signIn(token, user);
    router.replace("/(tabs)");
  }

  async function onApple() {
    setError("");
    try {
      const data = await signInWithApple();
      await finish(data.token, data.user);
    } catch (err) {
      if (appleSignInCanceled(err)) {
        return;
      }
      setError(err instanceof Error ? err.message : "Apple login failed");
    }
  }

  async function onGoogle() {
    setError("");
    try {
      const data = await signInWithGoogle();
      await finish(data.token, data.user);
    } catch (err) {
      if (googleSignInCanceled(err)) {
        return;
      }
      setError(err instanceof Error ? err.message : "Google login failed");
    }
  }

  return (
    <Screen>
      <Brand />
      <Text style={styles.auth__title}>Log in</Text>
      <View style={styles.auth__form}>
        {error ? <Text style={styles.auth__error}>{error}</Text> : null}
        <AppleSignInButton onPress={onApple} />
        <GoogleSignInButton onPress={onGoogle} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  auth__title: {
    color: colors.text,
    fontFamily: fonts.serif,
    fontSize: 36,
    marginTop: 28,
  },
  auth__form: {
    gap: 14,
    marginTop: 28,
  },
  auth__error: {
    color: colors.bad,
    fontFamily: fonts.sans,
  },
});
