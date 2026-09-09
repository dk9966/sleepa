import { Stack } from "expo-router";
import { colors } from "@/lib/theme";

export default function GroupIdLayout() {
  return (
    <Stack
      screenOptions={{
        contentStyle: { backgroundColor: colors.bg },
        headerShadowVisible: false,
        headerStyle: { backgroundColor: colors.bg },
        headerTintColor: colors.accent,
        headerTitleStyle: { color: colors.text, fontFamily: "Fraunces_500Medium" },
      }}
    >
      <Stack.Screen name="index" options={{ title: "Group" }} />
      <Stack.Screen name="create" options={{ title: "Open event" }} />
    </Stack>
  );
}
