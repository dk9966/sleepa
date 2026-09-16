import { type ReactNode, useEffect, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import {
  ENTRY_CHOICES,
  GOAL_CHOICES,
  noFilters,
  SORT_CHOICES,
  toggleGoal,
  VISIBILITY_CHOICES,
  type ChallengeFilters,
} from "@/lib/challenges";
import { colors, fonts } from "@/lib/theme";
import { Button } from "./Button";
import { Chip, ChipRow, ChipSelect } from "./Chip";

export function ChallengeFilterSheet({
  open,
  filters,
  onApply,
  onClose,
}: {
  open: boolean;
  filters: ChallengeFilters;
  onApply: (filters: ChallengeFilters) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(filters);

  useEffect(() => {
    if (open) {
      setDraft(filters);
    }
  }, [open, filters]);

  return (
    <Modal animationType="slide" onRequestClose={onClose} transparent visible={open}>
      <Pressable onPress={onClose} style={styles.sheet__backdrop} />
      <View style={styles.sheet}>
        <View style={styles.sheet__grabber} />
        <View style={styles.sheet__head}>
          <Text style={styles.sheet__title}>Filters</Text>
          <Pressable onPress={() => setDraft(noFilters)}>
            <Text style={styles.sheet__reset}>Reset</Text>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.sheet__body}>
          <Section label="Sort by">
            <ChipSelect
              onChange={(sort) => setDraft({ ...draft, sort })}
              options={SORT_CHOICES}
              value={draft.sort}
            />
          </Section>
          <Section label="Host">
            <ChipSelect
              onChange={(visibility) => setDraft({ ...draft, visibility })}
              options={VISIBILITY_CHOICES}
              value={draft.visibility}
            />
          </Section>
          <Section label="Goals include">
            <ChipRow>
              {GOAL_CHOICES.map((choice) => (
                <Chip
                  key={choice.value}
                  label={choice.label}
                  onPress={() => setDraft({ ...draft, goals: toggleGoal(draft.goals, choice.value) })}
                  selected={draft.goals.includes(choice.value)}
                />
              ))}
            </ChipRow>
          </Section>
          <Section label="Entry fee">
            <ChipSelect
              onChange={(entry) => setDraft({ ...draft, entry })}
              options={ENTRY_CHOICES}
              value={draft.entry}
            />
          </Section>
        </ScrollView>

        <Button label="Apply filters" onPress={() => onApply(draft)} />
      </View>
    </Modal>
  );
}

function Section({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.section__label}>{label}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  sheet__backdrop: {
    backgroundColor: "rgba(4, 6, 12, 0.6)",
    flex: 1,
  },
  sheet: {
    backgroundColor: colors.bg2,
    borderColor: colors.line,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    maxHeight: "82%",
    paddingBottom: 34,
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  sheet__grabber: {
    alignSelf: "center",
    backgroundColor: colors.line,
    borderRadius: 999,
    height: 4,
    width: 44,
  },
  sheet__head: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 14,
  },
  sheet__title: {
    color: colors.text,
    fontFamily: fonts.serif,
    fontSize: 24,
  },
  sheet__reset: {
    color: colors.accent,
    fontFamily: fonts.sansMedium,
    fontSize: 15,
  },
  sheet__body: {
    paddingBottom: 20,
  },
  section: {
    gap: 10,
    marginTop: 22,
  },
  section__label: {
    color: colors.muted,
    fontFamily: fonts.sansMedium,
    fontSize: 11,
    letterSpacing: 1.2,
    textTransform: "uppercase",
  },
});
