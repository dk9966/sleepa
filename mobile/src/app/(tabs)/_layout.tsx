import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import { useEffect } from "react";
import { appleHealthStatus, syncAppleHealth } from "@/lib/appleHealth";
import { useAuth } from "@/lib/auth";
import { healthPromptState, maybeAskAppleHealth } from "@/lib/healthPrompt";
import { colors, fonts } from "@/lib/theme";

function AppleHealthPrompt() {
  const { user } = useAuth();

  useEffect(() => {
    if (!user) {
      return;
    }
    const zone = user.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;
    void (async () => {
      await maybeAskAppleHealth(user.id, zone);
      if ((await healthPromptState(user.id)) !== "accepted") {
        return;
      }
      const status = await appleHealthStatus();
      if (status !== "ready") {
        return;
      }
      try {
        await syncAppleHealth(zone);
      } catch {
        // home still loads from whatever is already on the server
      }
    })();
  }, [user]);

  return null;
}

export default function TabsLayout() {
  return (
    <>
      <AppleHealthPrompt />
      <Tabs
        screenOptions={{
          headerStyle: { backgroundColor: colors.bg },
          headerShadowVisible: false,
          headerTintColor: colors.text,
          headerTitleStyle: { fontFamily: fonts.serif, fontSize: 22 },
          tabBarActiveTintColor: colors.accent,
          tabBarInactiveTintColor: colors.muted,
          tabBarLabelStyle: {
            fontFamily: fonts.sansMedium,
            fontSize: 11,
            letterSpacing: 0.4,
          },
          tabBarStyle: {
            backgroundColor: colors.bg2,
            borderTopColor: colors.line,
          },
          sceneStyle: { backgroundColor: colors.bg },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: "Home",
            tabBarIcon: ({ color, size }) => <Ionicons color={color} name="moon" size={size} />,
          }}
        />
        <Tabs.Screen
          name="challenges"
          options={{
            title: "Challenges",
            tabBarIcon: ({ color, size }) => <Ionicons color={color} name="trophy-outline" size={size} />,
          }}
        />
        <Tabs.Screen
          name="wallet"
          options={{
            title: "Wallet",
            tabBarIcon: ({ color, size }) => <Ionicons color={color} name="wallet-outline" size={size} />,
          }}
        />
        <Tabs.Screen
          name="profile"
          options={{
            title: "You",
            tabBarIcon: ({ color, size }) => <Ionicons color={color} name="person-outline" size={size} />,
          }}
        />
      </Tabs>
    </>
  );
}
