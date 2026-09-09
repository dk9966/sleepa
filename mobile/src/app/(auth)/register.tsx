import { Link, router } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { AppleSignInButton } from "@/components/AppleSignInButton";
import { Button } from "@/components/Button";
import { Field } from "@/components/Field";
import { Screen } from "@/components/Screen";
import { Brand } from "@/components/Brand";
import { api, ApiError } from "@/lib/api";
import { appleSignInCanceled, signInWithApple } from "@/lib/appleAuth";
import { useAuth } from "@/lib/auth";
import { colors, fonts } from "@/lib/theme";
import type { User } from "@/lib/types";

export default function RegisterScreen() {
  const { signIn } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function finish(token: string, user: User) {
    await signIn(token, user);
    router.replace("/(tabs)");
  }

  async function onSubmit() {
    setError("");
    setLoading(true);
    try {
      const data = await api<{ token: string; user: User }>("/auth/register", {
        method: "POST",
        body: JSON.stringify({
          name,
          email,
          password,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        }),
      });
      await finish(data.token, data.user);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not register");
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

  return (
    <Screen>
      <Brand />
      <Text style={styles.auth__title}>Create account</Text>
      <Text style={styles.auth__lede}>
        Then connect Oura. Events read bedtime, duration, and score from the ring.
      </Text>
      <View style={styles.auth__form}>
        <Field autoCapitalize="words" label="Name" onChangeText={setName} value={name} />
        <Field
          autoCapitalize="none"
          keyboardType="email-address"
          label="Email"
          onChangeText={setEmail}
          value={email}
        />
        <Field label="Password" onChangeText={setPassword} secure value={password} />
        {error ? <Text style={styles.auth__error}>{error}</Text> : null}
        <Button label="Create account" loading={loading} onPress={onSubmit} />
        <AppleSignInButton onPress={onApple} />
      </View>
      <Link href="/(auth)/login" style={styles.auth__link}>
        Already here? Log in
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
  auth__lede: {
    color: colors.muted,
    fontFamily: fonts.sans,
    fontSize: 16,
    marginTop: 8,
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
