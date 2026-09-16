export function formatCents(cents: number): string {
  const sign = cents < 0 ? "−" : "";
  return `${sign}$${(Math.abs(cents) / 100).toFixed(2)}`;
}

export function centsFromUsd(value: string): number {
  const n = Number(value.trim());
  if (!Number.isFinite(n) || n <= 0) {
    return 0;
  }
  return Math.round(n * 100);
}

export function usdFromCents(cents: number): string {
  const dollars = cents / 100;
  return Number.isInteger(dollars) ? String(dollars) : dollars.toFixed(2);
}

export function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatScore(score: number | null | undefined): string {
  if (score === null || score === undefined) {
    return "—";
  }
  return String(Math.round(score * 10) / 10);
}

export function formatHours(seconds: number): string {
  return `${(seconds / 3600).toFixed(1)}h`;
}

export function formatHoursValue(seconds: number): string {
  return (seconds / 3600).toFixed(1);
}

export function formatDay(day: string): string {
  const parts = day.split("-").map(Number);
  const year = parts[0];
  const month = parts[1];
  const date = parts[2];
  if (!year || !month || !date) {
    return day;
  }
  return new Date(year, month - 1, date).toLocaleDateString("en-US", {
    day: "numeric",
    month: "short",
    weekday: "short",
  });
}

/** How long until a challenge locks, the way an event card wants to read it. */
export function formatLockIn(iso: string): string {
  const ms = new Date(iso).getTime() - Date.now();
  if (!Number.isFinite(ms) || ms <= 0) {
    return "Locked";
  }
  const hours = Math.floor(ms / 3_600_000);
  if (hours < 1) {
    return "Locks within the hour";
  }
  if (hours < 24) {
    return `Locks in ${hours}h`;
  }
  return `Locks in ${Math.floor(hours / 24)}d`;
}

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

export function formatClock(iso: string | null | undefined): string {
  const label = formatBedtime(iso);
  return label === "—" ? label : label.replace("pm", "p").replace("am", "a");
}

export function formatSleepRange(
  start: string | null | undefined,
  end: string | null | undefined
): string {
  if (!start && !end) {
    return "—";
  }
  return `${formatBedtime(start)} – ${formatBedtime(end)}`;
}

export function txnLabel(kind: string, counterpartyName?: string | null): string {
  switch (kind) {
    case "deposit":
      return "Added";
    case "entry":
      return "Event entry";
    case "win":
      return "Payout";
    case "refund":
      return "Refund";
    case "withdrawal":
      return "Cash out";
    case "transfer_out":
      return counterpartyName ? `Sent to ${counterpartyName}` : "Sent";
    case "transfer_in":
      return counterpartyName ? `From ${counterpartyName}` : "Received";
    default:
      return kind;
  }
}
