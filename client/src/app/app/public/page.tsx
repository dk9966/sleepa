"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { formatCents } from "@/lib/format";

type PublicEvent = {
  id: string;
  title: string;
  stakeCents: number;
  targetDay: string;
  nightCount: number;
  status: string;
  goals: string;
  joined: number;
  poolCents: number;
};

export default function PublicPage() {
  const router = useRouter();
  const [events, setEvents] = useState<PublicEvent[]>([]);
  const [error, setError] = useState("");

  async function load() {
    const data = await api<{ events: PublicEvent[] }>("/public/pots");
    setEvents(data.events);
  }

  useEffect(() => {
    load().catch((err) => setError(err instanceof Error ? err.message : "Failed to load"));
  }, []);

  async function join(eventId: string) {
    setError("");
    try {
      const data = await api<{ pot: { id: string } }>("/public/pots/join", {
        method: "POST",
        body: JSON.stringify({ eventId }),
      });
      router.push(`/app/pots/${data.pot.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not join");
    }
  }

  return (
    <>
      <p className="band__kicker">Open now</p>
      <h1>Jump into a live event</h1>
      <p className="lede">
        Same rules as a house event. Pay the entry fee, hit that event’s goals every night,
        and split the pool with everyone else who finishes.
      </p>
      {error ? <p className="form__error">{error}</p> : null}

      <div className="card-list">
        {events.length === 0 ? (
          <p className="notice">No live public events right now.</p>
        ) : (
          events.map((event) => (
            <article className="challenge" key={event.id}>
              <div className="challenge__top">
                <span className="tag tag--live">Open now</span>
                <span className="challenge__pool">{formatCents(event.poolCents)} prize pool</span>
              </div>
              <h2 className="challenge__title">{event.title}</h2>
              <p className="challenge__meta">
                {event.goals} · {event.nightCount} night{event.nightCount === 1 ? "" : "s"} ·{" "}
                {event.targetDay}
              </p>
              <p className="challenge__joined">
                {event.joined} joined · {formatCents(event.stakeCents)} to join
              </p>
              <div className="actions">
                <button className="btn btn--small" type="button" onClick={() => join(event.id)}>
                  Join
                </button>
              </div>
            </article>
          ))
        )}
      </div>
    </>
  );
}
