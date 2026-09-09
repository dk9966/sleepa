export function formatCents(cents: number): string {
  const sign = cents < 0 ? "−" : "";
  return `${sign}$${(Math.abs(cents) / 100).toFixed(2)}`;
}

export function formatEdge(edge: number | null | undefined): string {
  if (edge === null || edge === undefined) {
    return "—";
  }
  const rounded = Math.round(edge * 10) / 10;
  const sign = rounded > 0 ? "+" : rounded < 0 ? "−" : "";
  return `${sign}${Math.abs(rounded)}`;
}

export function formatScore(score: number | null | undefined): string {
  if (score === null || score === undefined) {
    return "—";
  }
  return String(Math.round(score * 10) / 10);
}

export function formatHours(seconds: number): string {
  const hours = seconds / 3600;
  return `${hours.toFixed(1)}h`;
}

/** Wall-clock bedtime from the ISO, not converted to the viewer's timezone. */
export function formatBedtime(iso: string | null | undefined): string {
  if (!iso) {
    return "—";
  }
  const match = iso.match(/T(\d{2}):(\d{2})/);
  if (!match) {
    return "—";
  }
  const hour24 = Number(match[1]);
  const minute = match[2];
  const suffix = hour24 >= 12 ? "pm" : "am";
  return `${hour24 % 12 || 12}:${minute}${suffix}`;
}
