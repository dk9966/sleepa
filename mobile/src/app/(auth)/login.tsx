import { Link, router } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { AppleSignInButton } from "@/components/AppleSignInButton";
import { Brand } from "@/components/Brand";
import { Button } from "@/components/Button";
import { Field } from "@/components/Field";
import { GoogleSignInButton } from "@/components/GoogleSignInButton";
import { Screen } from "@/components/Screen";
import { api, ApiError } from "@/lib/api";
import { appleSignInCanceled, signInWithApple } from "@/lib/appleAuth";
import { useAuth } from "@/lib/auth";
import { configureGoogleSignIn, googleSignInCanceled, signInWithGoogle } from "@/lib/googleAuth";
import { colors, fonts } from "@/lib/theme";
import type { User } from "@/lib/types";

export default function LoginScreen() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    configureGoogleSignIn();
  }, []);

  async function finish(token: string, user: User) {
    await signIn(token, user);
    router.replace("/(tabs)");
  }

  async function onEmail() {
    setError("");
    setLoading(true);
    try {
      const data = await api<{ token: string; user: User }>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      await finish(data.token, data.user);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Login failed");
    } finally {
      setLoading(false);
    }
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
        <Field
          autoCapitalize="none"
          keyboardType="email-address"
          label="Email"
          onChangeText={setEmail}
          placeholder="ana@sleepa.test"
          value={email}
        />
        <Field label="Password" onChangeText={setPassword} secure value={password} />
        <Button label="Log in" loading={loading} onPress={onEmail} />
      </View>
      <Link href="/(auth)/register" style={styles.auth__link}>
        New here? Create an account
      </Link>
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
  auth__link: {
    color: colors.accent,
    fontFamily: fonts.sansMedium,
    marginTop: 24,
  },
});
