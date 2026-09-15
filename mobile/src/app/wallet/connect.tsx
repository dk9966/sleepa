import { Redirect, useLocalSearchParams } from "expo-router";

export default function WalletConnectScreen() {
  const { refresh } = useLocalSearchParams<{ refresh?: string }>();
  return (
    <Redirect
      href={{
        pathname: "/wallet/payout",
        params: refresh ? { refresh } : {},
      }}
    />
  );
}
