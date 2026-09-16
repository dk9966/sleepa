"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Stat } from "@/components/Stat";
import { api, type SleepSummary } from "@/lib/api";
import { formatCents, formatClock, formatHours, formatScore } from "@/lib/format";

type GroupRow = {
  id: string;
  name: string;
  kind: string;
  balanceCents: number;
};

type PublicEvent = {
  id: string;
  title: string;
  stakeCents: number;
  targetDay: string;
  nightCount: number;
  goals: string;
  joined: number;
  poolCents: number;
};

export default function HomePage() {
  const [summary, setSummary] = useState<SleepSummary | null>(null);
  const [groups, setGroups] = useState<GroupRow[]>([]);
  const [events, setEvents] = useState<PublicEvent[]>([]);
  const [error, setError] = useState("");

  async function load() {
    const [sleep, groupData, pub] = await Promise.all([
      api<SleepSummary>("/sleep/summary"),
      api<{ groups: GroupRow[] }>("/groups"),
      api<{ events: PublicEvent[] }>("/public/pots"),
    ]);
    setSummary(sleep);
    setGroups(groupData.groups);
    setEvents(pub.events);
  }

  useEffect(() => {
    load().catch((err) => setError(err instanceof Error ? err.message : "Failed to load"));
  }, []);

  async function syncOura() {
    setError("");
    try {
      const data = await api<{ summary: SleepSummary }>("/oura/sync", { method: "POST" });
      setSummary(data.summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sync failed");
    }
  }

  if (!summary) {
    return <p className="notice">{error || "Loading your nights…"}</p>;
  }

  return (
    <>
      <h1>Hit the event. Split the pot.</h1>
      <p className="lede">
        Join with an entry fee. Finish every night’s goals and share the pool with the other
        finishers. Miss, and the fee stays in the pot.
      </p>

      {!summary.oura.connected && !summary.appleHealth?.connected ? (
        <div className="banner banner--warn">
          <p>Connect Oura or Apple Health to join events. Nights are never typed in.</p>
          <a className="btn btn--small" href="/api/oura/connect">
            Connect Oura
          </a>
        </div>
      ) : (
        <div className="actions">
          {summary.oura.connected ? (
            <button className="btn btn--ghost btn--small" type="button" onClick={syncOura}>
              Sync Oura
            </button>
          ) : null}
        </div>
      )}

      {error ? <p className="form__error">{error}</p> : null}

      <div className="stats">
        <Stat
          label="Last score"
          value={formatScore(summary.lastNight?.score)}
          hint={summary.lastNight ? summary.lastNight.day : "Waiting on a sync"}
        />
        <Stat
          label="Last sleep"
          value={summary.lastNight ? formatHours(summary.lastNight.totalSleepSeconds) : "—"}
        />
        <Stat
          label="In bed"
          value={formatClock(summary.lastNight?.bedtimeStart)}
        />
        <Stat
          label="Woke up"
          value={formatClock(summary.lastNight?.bedtimeEnd)}
        />
        <Stat
          label="Oura"
          value={summary.oura.connected ? "Connected" : "Off"}
          hint={summary.eligible ? "Ready to join" : "Connect to enter"}
        />
      </div>

      <div className="section-head">
        <p className="band__kicker">Open now</p>
        <h2>Jump into a live event</h2>
      </div>
      <div className="card-list">
        {events.length === 0 ? (
          <p className="notice">No public events right now. Open one in a group, or check back later.</p>
        ) : (
          events.map((event) => (
            <Link className="challenge" href={`/app/pots/${event.id}`} key={event.id}>
              <div className="challenge__top">
                <span className="tag tag--live">Open now</span>
                <span className="challenge__pool">{formatCents(event.poolCents)} prize pool</span>
              </div>
              <h3 className="challenge__title">{event.title}</h3>
              <p className="challenge__meta">
                {event.goals} · {event.nightCount} night{event.nightCount === 1 ? "" : "s"} ·{" "}
                {event.targetDay}
              </p>
              <p className="challenge__joined">
                {event.joined} joined · {formatCents(event.stakeCents)} to join
              </p>
            </Link>
          ))
        )}
      </div>

      <div className="section-head">
        <h2>Your groups</h2>
      </div>
      <div className="card-list">
        {groups.length === 0 ? (
          <p className="notice">No groups yet. Create a house or join a public event.</p>
        ) : (
          groups.map((group) => (
            <Link className="card" href={`/app/groups/${group.id}`} key={group.id}>
              <h3 className="card__title">{group.name}</h3>
              <p className="card__meta">
                {group.kind === "public" ? "Public" : "Private"} · tab{" "}
                {group.balanceCents === 0
                  ? "square"
                  : group.balanceCents > 0
                    ? `up $${(group.balanceCents / 100).toFixed(2)}`
                    : `down $${(Math.abs(group.balanceCents) / 100).toFixed(2)}`}
              </p>
            </Link>
          ))
        )}
      </div>
      <div className="actions">
        <Link className="btn" href="/app/public">
          Public events
        </Link>
        <Link className="btn btn--ghost" href="/app/groups">
          Groups
        </Link>
      </div>
    </>
  );
}
