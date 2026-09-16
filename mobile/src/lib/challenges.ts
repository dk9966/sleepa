import type { Challenge, ChallengeVisibility, GoalKind } from "./types";

export type ChallengeSort = "soonest" | "pool" | "joined" | "cheapest";
export type EntryBand = "any" | "under10" | "tenTo25" | "over25";

export type ChallengeFilters = {
  sort: ChallengeSort;
  visibility: ChallengeVisibility | "any";
  goals: GoalKind[];
  entry: EntryBand;
};

export const noFilters: ChallengeFilters = {
  sort: "soonest",
  visibility: "any",
  goals: [],
  entry: "any",
};

/** Label records double as the order the chips appear in. */
function choices<T extends string>(labels: Record<T, string>): { value: T; label: string }[] {
  return (Object.keys(labels) as T[]).map((value) => ({ value, label: labels[value] }));
}

export const SORT_CHOICES = choices<ChallengeSort>({
  soonest: "Locking soonest",
  pool: "Biggest pool",
  joined: "Most joined",
  cheapest: "Lowest entry",
});

export const VISIBILITY_CHOICES = choices<ChallengeVisibility | "any">({
  any: "All",
  public: "Public",
  private: "Private",
});

export const GOAL_CHOICES = choices<GoalKind>({
  bedtime: "Bedtime",
  duration: "Hours asleep",
  score: "Sleep score",
});

export const ENTRY_CHOICES = choices<EntryBand>({
  any: "Any",
  under10: "Under $10",
  tenTo25: "$10 – $25",
  over25: "$25+",
});

const ENTRY_RANGE: Record<EntryBand, [number, number]> = {
  any: [0, Number.POSITIVE_INFINITY],
  under10: [0, 999],
  tenTo25: [1000, 2500],
  over25: [2501, Number.POSITIVE_INFINITY],
};

const COMPARE: Record<ChallengeSort, (a: Challenge, b: Challenge) => number> = {
  soonest: (a, b) => a.locksAt.localeCompare(b.locksAt),
  pool: (a, b) => b.poolCents - a.poolCents,
  joined: (a, b) => b.joined - a.joined,
  cheapest: (a, b) => a.stakeCents - b.stakeCents,
};

export function filtersOn(filters: ChallengeFilters): boolean {
  return (
    filters.sort !== noFilters.sort ||
    filters.visibility !== noFilters.visibility ||
    filters.entry !== noFilters.entry ||
    filters.goals.length > 0
  );
}

export function toggleGoal(goals: GoalKind[], goal: GoalKind): GoalKind[] {
  return goals.includes(goal) ? goals.filter((kind) => kind !== goal) : [...goals, goal];
}

export function filterChallenges(
  challenges: Challenge[],
  query: string,
  filters: ChallengeFilters
): Challenge[] {
  const text = query.trim().toLowerCase();
  const [minCents, maxCents] = ENTRY_RANGE[filters.entry];

  return challenges
    .filter((challenge) => {
      const matchesText =
        !text ||
        challenge.title.toLowerCase().includes(text) ||
        challenge.goalLabel.toLowerCase().includes(text);
      const matchesVisibility =
        filters.visibility === "any" || challenge.visibility === filters.visibility;
      const matchesGoals = filters.goals.every((goal) => challenge.goalKinds.includes(goal));
      const matchesEntry = challenge.stakeCents >= minCents && challenge.stakeCents <= maxCents;

      return matchesText && matchesVisibility && matchesGoals && matchesEntry;
    })
    .sort(COMPARE[filters.sort]);
}
