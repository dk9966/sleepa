"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { formatBedtime, formatCents, formatHours, formatScore } from "@/lib/format";

type Night = {
  day: string;
  sleepScore: number | null;
  durationSeconds: number | null;
  bedtimeStart: string | null;
  passed: boolean;
  noShow: boolean;
};

type Entry = {
  userId: string;
  name: string;
  payoutCents: number | null;
  finished: boolean;
  nightsHit: number;
  nights: Night[];
};

type Detail = {
  pot: {
    id: string;
    title: string;
    stakeCents: number;
    targetDay: string;
    weekEndDay: string | null;
    nightCount: number;
    status: string;
  };
  goalLabel: string;
  poolCents: number;
  group: { id: string; name: string } | null;
  isPublic: boolean;
  entries: Entry[];
};

export default function EventPage() {
  const params = useParams<{ id: string }>();
  const [detail, setDetail] = useState<Detail | null>(null);
  const [me, setMe] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function load() {
    const [event, auth] = await Promise.all([
      api<Detail>(`/pots/${params.id}`),
      api<{ user: { id: string } | null }>("/auth/me"),
    ]);
    setDetail(event);
    setMe(auth.user?.id ?? null);
  }

  useEffect(() => {
    load().catch((err) => setError(err instanceof Error ? err.message : "Failed to load"));
  }, [params.id]);

  async function join() {
    setError("");
    try {
      setDetail(await api<Detail>(`/pots/${params.id}/join`, { method: "POST" }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not join");
    }
  }

  async function resolve() {
    setError("");
    try {
      setDetail(await api<Detail>(`/pots/${params.id}/resolve`, { method: "POST" }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not settle");
    }
  }

  if (!detail) {
    return <p className="notice">{error || "Loading event…"}</p>;
  }

  const inEvent = detail.entries.some((entry) => entry.userId === me);
  const finishers = detail.entries.filter((entry) => entry.finished).length;

  return (
    <>
      <p className="band__kicker">{formatCents(detail.poolCents)} prize pool</p>
      <h1>{detail.pot.title || "Event"}</h1>
      <p className="lede">
        {detail.group ? (
          <Link href={`/app/groups/${detail.group.id}`}>{detail.group.name}</Link>
        ) : null}{" "}
        · {detail.goalLabel} · {detail.pot.nightCount} night
        {detail.pot.nightCount === 1 ? "" : "s"} · {formatCents(detail.pot.stakeCents)} to join ·{" "}
        {detail.pot.status}
      </p>
      {error ? <p className="form__error">{error}</p> : null}

      <div className="actions">
        {!inEvent && detail.pot.status === "live" ? (
          <button className="btn" type="button" onClick={join}>
            Join · {formatCents(detail.pot.stakeCents)}
          </button>
        ) : null}
        {detail.pot.status === "live" ? (
          <button className="btn btn--ghost" type="button" onClick={resolve}>
            Check for results
          </button>
        ) : null}
      </div>

      <p className="notice">
        {finishers} finisher{finishers === 1 ? "" : "s"} so far. Hit every night to share the
        pool. Miss and you keep nothing.
      </p>

      <table className="table">
        <thead>
          <tr>
            <th>Player</th>
            <th>Nights hit</th>
            <th>Status</th>
            <th>Payout</th>
          </tr>
        </thead>
        <tbody>
          {detail.entries.map((entry) => (
            <tr key={entry.userId}>
              <td>{entry.name}</td>
              <td>
                {entry.nightsHit}/{detail.pot.nightCount}
              </td>
              <td
                className={
                  entry.finished ? "table__win" : detail.pot.status === "resolved" ? "table__loss" : ""
                }
              >
                {entry.finished
                  ? "Finished"
                  : detail.pot.status === "resolved"
                    ? "Missed"
                    : "In play"}
              </td>
              <td>{entry.payoutCents === null ? "—" : formatCents(entry.payoutCents)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {detail.entries.map((entry) => (
        <section className="card" key={`${entry.userId}-nights`}>
          <h2 className="card__title">{entry.name}</h2>
          <table className="table">
            <thead>
              <tr>
                <th>Day</th>
                <th>In bed</th>
                <th>Length</th>
                <th>Score</th>
                <th>Goal</th>
              </tr>
            </thead>
            <tbody>
              {entry.nights.map((night) => (
                <tr key={night.day}>
                  <td>{night.day}</td>
                  <td>{night.noShow ? "no-show" : formatBedtime(night.bedtimeStart)}</td>
                  <td>
                    {night.durationSeconds ? formatHours(night.durationSeconds) : "—"}
                  </td>
                  <td>{formatScore(night.sleepScore)}</td>
                  <td className={night.passed ? "table__win" : "table__loss"}>
                    {night.noShow ? "missed" : night.sleepScore === null ? "—" : night.passed ? "hit" : "missed"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
    </>
  );
}
