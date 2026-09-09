import * as AppleAuthentication from "expo-apple-authentication";
import { useEffect, useState } from "react";
import { StyleSheet } from "react-native";
import { appleSignInAvailable } from "@/lib/appleAuth";

export function AppleSignInButton({ onPress }: { onPress: () => void }) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    appleSignInAvailable().then(setReady);
  }, []);

  if (!ready) {
    return null;
  }

  return (
    <AppleAuthentication.AppleAuthenticationButton
      buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.WHITE}
      buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
      cornerRadius={24}
      onPress={onPress}
      style={styles.auth__apple}
    />
  );
}

const styles = StyleSheet.create({
  auth__apple: {
    alignSelf: "stretch",
    height: 48,
  },
});
