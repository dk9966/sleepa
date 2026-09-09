import {
  NIGHT_SMALL_FIELD_MAX,
  NO_SHOW_EDGE,
  PUBLIC_LARGE_FIELD_MIN,
  PUBLIC_TOP_FRACTION,
  WEEK_SMALL_FIELD_MAX,
} from "./constants.js";

export type PotKind = "night" | "week";

export type RankedPlayer = {
  userId: string;
  score: number;
};

export type Payout = {
  userId: string;
  payoutCents: number;
};

export function applyNoShow(edge: number | null, hasValidScore: boolean): number {
  if (hasValidScore && edge !== null) {
    return edge;
  }
  return NO_SHOW_EDGE;
}

/** Best `keep` edges; shorter lists just sum what exists. */
export function weekScore(edges: number[], keep = 5): number {
  return [...edges]
    .sort((a, b) => b - a)
    .slice(0, keep)
    .reduce((sum, edge) => sum + edge, 0);
}

export function placeShares(
  kind: PotKind,
  playerCount: number,
  isPublic: boolean
): number[] {
  if (playerCount <= 0) {
    return [];
  }

  if (isPublic && playerCount >= PUBLIC_LARGE_FIELD_MIN) {
    const winners = Math.max(1, Math.ceil(playerCount * PUBLIC_TOP_FRACTION));
    return Array.from({ length: winners }, () => 1 / winners);
  }

  if (kind === "night") {
    return playerCount <= NIGHT_SMALL_FIELD_MAX ? [1] : [0.7, 0.3];
  }

  return playerCount <= WEEK_SMALL_FIELD_MAX ? [1] : [0.5, 0.3, 0.2];
}

/**
 * Place prizes are pooled across a tie, then split. Extra people tied at the
 * cutoff still share the remaining slots (standard tournament ties).
 */
export function allocatePot(options: {
  kind: PotKind;
  isPublic: boolean;
  stakeCents: number;
  players: RankedPlayer[];
}): Payout[] {
  const { kind, isPublic, stakeCents, players } = options;
  const playerCount = players.length;
  const totalPot = stakeCents * playerCount;
  const payouts = new Map<string, number>(players.map((p) => [p.userId, 0]));

  if (playerCount === 0 || totalPot === 0) {
    return [];
  }

  const shares = placeShares(kind, playerCount, isPublic);
  const ranked = [...players].sort((a, b) => b.score - a.score);

  let i = 0;
  let shareIndex = 0;

  while (i < ranked.length && shareIndex < shares.length) {
    let j = i + 1;
    while (j < ranked.length && ranked[j].score === ranked[i].score) {
      j += 1;
    }

    const tieCount = j - i;
    const slotsLeft = shares.length - shareIndex;
    const occupied = Math.min(tieCount, slotsLeft);
    const pooled =
      shares.slice(shareIndex, shareIndex + occupied).reduce((a, b) => a + b, 0);

    const each = (pooled * totalPot) / tieCount;
    for (let t = 0; t < tieCount; t += 1) {
      payouts.set(ranked[i + t].userId, each);
    }

    shareIndex += occupied;
    i = j;
  }

  return roundToCents(payouts, totalPot);
}

/** Steppa-style: finishers split the whole pool. If nobody finishes, refund. */
export function splitFinishers(options: {
  stakeCents: number;
  players: { userId: string; finished: boolean }[];
}): Payout[] {
  const { stakeCents, players } = options;
  const totalPot = stakeCents * players.length;
  const finishers = players.filter((player) => player.finished);

  if (players.length === 0) {
    return [];
  }

  if (finishers.length === 0) {
    return players.map((player) => ({ userId: player.userId, payoutCents: stakeCents }));
  }

  const raw = new Map(players.map((player) => [player.userId, 0]));
  const each = totalPot / finishers.length;
  for (const finisher of finishers) {
    raw.set(finisher.userId, each);
  }
  return roundToCents(raw, totalPot);
}

function roundToCents(raw: Map<string, number>, totalPot: number): Payout[] {
  const rows = [...raw.entries()].map(([userId, amount]) => ({
    userId,
    floor: Math.floor(amount),
    remainder: amount - Math.floor(amount),
  }));

  let leftover = totalPot - rows.reduce((sum, row) => sum + row.floor, 0);
  rows.sort((a, b) => b.remainder - a.remainder);

  for (const row of rows) {
    if (leftover <= 0) {
      break;
    }
    row.floor += 1;
    leftover -= 1;
  }

  return rows.map((row) => ({ userId: row.userId, payoutCents: row.floor }));
}
