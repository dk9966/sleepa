import { BASELINE_WINDOW, MIN_NIGHTS_TO_WAGER } from "./constants.js";

export function median(values: number[]): number {
  if (values.length === 0) {
    throw new Error("median of empty list");
  }

  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);

  if (sorted.length % 2 === 0) {
    return (sorted[mid - 1] + sorted[mid]) / 2;
  }

  return sorted[mid];
}

/** Last `BASELINE_WINDOW` scores, oldest to newest. Needs `MIN_NIGHTS_TO_WAGER`. */
export function computeBaseline(validScoresOldestFirst: number[]): number | null {
  if (validScoresOldestFirst.length < MIN_NIGHTS_TO_WAGER) {
    return null;
  }

  const window = validScoresOldestFirst.slice(-BASELINE_WINDOW);
  return median(window);
}

export function computeEdge(score: number, lockedBaseline: number): number {
  return score - lockedBaseline;
}
