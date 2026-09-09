import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { Empty } from "@/components/Empty";
import { Field } from "@/components/Field";
import { Screen } from "@/components/Screen";
import { api, ApiError } from "@/lib/api";
import { colors, fonts } from "@/lib/theme";
import type { GroupRow } from "@/lib/types";

export default function GroupsScreen() {
  const [groups, setGroups] = useState<GroupRow[]>([]);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function load() {
    const data = await api<{ groups: GroupRow[] }>("/groups");
    setGroups(data.groups.filter((group) => group.kind === "private"));
  }

  useFocusEffect(
    useCallback(() => {
      load().catch((err) => setError(err instanceof Error ? err.message : "Failed to load"));
    }, [])
  );

  async function createGroup() {
    setError("");
    setLoading(true);
    try {
      const data = await api<{ group: { id: string } }>("/groups", {
        method: "POST",
        body: JSON.stringify({ name }),
      });
      setName("");
      router.push(`/group/${data.group.id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not create group");
    } finally {
      setLoading(false);
    }
  }

  async function joinGroup() {
    setError("");
    setLoading(true);
    try {
      const data = await api<{ group: { id: string } }>("/groups/join", {
        method: "POST",
        body: JSON.stringify({ inviteCode: code }),
      });
      setCode("");
      router.push(`/group/${data.group.id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not join");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen>
      <Text style={styles.groups__lede}>
        A house event is an entry fee plus the goals you check. Finishers split the pot from
        everyone’s wallets.
      </Text>
      {error ? <Text style={styles.groups__error}>{error}</Text> : null}

      <View style={styles.groups__forms}>
        <View style={styles.groups__form}>
          <Text style={styles.groups__formTitle}>Start a group</Text>
          <Field autoCapitalize="words" label="Name" onChangeText={setName} placeholder="House" value={name} />
          <Button label="Create" loading={loading} onPress={createGroup} />
        </View>
        <View style={styles.groups__form}>
          <Text style={styles.groups__formTitle}>Join with a code</Text>
          <Field
            autoCapitalize="characters"
            label="Invite code"
            onChangeText={setCode}
            placeholder="HOUSE1"
            value={code}
          />
          <Button label="Join" loading={loading} onPress={joinGroup} variant="ghost" />
        </View>
      </View>

      <Text style={styles.groups__section}>Yours</Text>
      <View style={styles.groups__list}>
        {groups.length === 0 ? (
          <Empty body="Create a house or paste an invite code." title="No private groups" />
        ) : (
          groups.map((group) => (
            <Card key={group.id} onPress={() => router.push(`/group/${group.id}`)}>
              <Text style={styles.groups__name}>{group.name}</Text>
              <Text style={styles.groups__meta}>
                {group.inviteCode ? `Code ${group.inviteCode}` : "Private"}
              </Text>
            </Card>
          ))
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  groups__lede: {
    color: colors.muted,
    fontFamily: fonts.sans,
    fontSize: 16,
    marginBottom: 16,
  },
  groups__error: {
    color: colors.bad,
    fontFamily: fonts.sans,
    marginBottom: 12,
  },
  groups__forms: {
    gap: 16,
  },
  groups__form: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: 22,
    borderWidth: 1,
    gap: 12,
    padding: 16,
  },
  groups__formTitle: {
    color: colors.text,
    fontFamily: fonts.serif,
    fontSize: 20,
  },
  groups__section: {
    color: colors.text,
    fontFamily: fonts.serif,
    fontSize: 22,
    marginBottom: 10,
    marginTop: 24,
  },
  groups__list: {
    gap: 12,
  },
  groups__name: {
    color: colors.text,
    fontFamily: fonts.serif,
    fontSize: 22,
  },
  groups__meta: {
    color: colors.muted,
    fontFamily: fonts.sans,
    marginTop: 4,
  },
});
