"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { formatCents } from "@/lib/format";

type Member = {
  userId: string;
  name: string;
  baseline: number | null;
  nightsOnFile: number;
  balanceCents: number;
};

type EventRow = {
  id: string;
  title: string;
  kind: string;
  stakeCents: number;
  targetDay: string;
  weekEndDay: string | null;
  nightCount: number;
  status: string;
  requireScore: boolean;
  requireDuration: boolean;
  requireBedtime: boolean;
};

type Detail = {
  group: {
    id: string;
    name: string;
    kind: string;
    inviteCode: string | null;
    ownerId: string | null;
  };
  members: Member[];
  livePots: EventRow[];
  recentPots: EventRow[];
};

export default function GroupPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState("");

  async function load() {
    const data = await api<Detail>(`/groups/${params.id}`);
    setDetail(data);
  }

  useEffect(() => {
    load().catch((err) => setError(err instanceof Error ? err.message : "Failed to load"));
  }, [params.id]);

  async function createEvent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const dollars = Number(form.get("stake"));
    setError("");
    try {
      const data = await api<{ pot: { id: string } }>(`/groups/${params.id}/pots`, {
        method: "POST",
        body: JSON.stringify({
          title: String(form.get("title") || ""),
          stakeCents: Math.round(dollars * 100),
          nightCount: Number(form.get("nightCount") || 1),
          requireScore: form.get("requireScore") === "on",
          minScore: Number(form.get("minScore") || 75),
          requireDuration: form.get("requireDuration") === "on",
          minSleepMinutes: Math.round(Number(form.get("minHours") || 7) * 60),
          requireBedtime: form.get("requireBedtime") === "on",
          bedtimeBeforeHour: Number(form.get("bedtimeBeforeHour") || 23),
        }),
      });
      router.push(`/app/pots/${data.pot.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open event");
    }
  }

  if (!detail) {
    return <p className="notice">{error || "Loading group…"}</p>;
  }

  return (
    <>
      <h1>{detail.group.name}</h1>
      <p className="lede">
        {detail.group.kind === "public"
          ? "Public events. Join, hit the goals, split the pool with finishers."
          : `Invite code ${detail.group.inviteCode}. Check the goals you want, then open an event.`}
      </p>
      {error ? <p className="form__error">{error}</p> : null}

      <div className="actions">
        <Link className="btn" href={`/app/groups/${detail.group.id}/settle`}>
          Settle up
        </Link>
      </div>

      <form className="card form" onSubmit={createEvent}>
        <h2>Open an event</h2>
        <label className="form__field">
          <span className="form__label">Name (optional)</span>
          <input className="form__input" name="title" placeholder="Weeknight lock-in" />
        </label>
        <label className="form__field">
          <span className="form__label">Entry fee (USD)</span>
          <input className="form__input" name="stake" type="number" min={1} step={1} defaultValue={10} />
        </label>
        <label className="form__field">
          <span className="form__label">Nights</span>
          <input className="form__input" name="nightCount" type="number" min={1} max={14} defaultValue={1} />
        </label>

        <label className="form__check">
          <input type="checkbox" name="requireBedtime" defaultChecked />
          <span className="form__check-body">
            <strong>When you sleep</strong>
            <span className="form__inline">
              In bed by
              <select className="form__input form__input--hour" name="bedtimeBeforeHour" defaultValue="23">
                <option value="21">9:00pm</option>
                <option value="22">10:00pm</option>
                <option value="23">11:00pm</option>
                <option value="0">12:00am</option>
                <option value="1">1:00am</option>
                <option value="2">2:00am</option>
              </select>
            </span>
          </span>
        </label>

        <label className="form__check">
          <input type="checkbox" name="requireDuration" defaultChecked />
          <span className="form__check-body">
            <strong>How long you sleep</strong>
            <span className="form__inline">
              At least
              <input
                className="form__input"
                name="minHours"
                type="number"
                min={1}
                max={14}
                step={0.5}
                defaultValue={7}
              />
              hours
            </span>
          </span>
        </label>

        <label className="form__check">
          <input type="checkbox" name="requireScore" defaultChecked />
          <span className="form__check-body">
            <strong>Sleep score</strong>
            <span className="form__inline">
              Oura score
              <input
                className="form__input"
                name="minScore"
                type="number"
                min={1}
                max={100}
                defaultValue={75}
              />
              or higher
            </span>
          </span>
        </label>

        <button className="btn" type="submit">
          Open event
        </button>
      </form>

      <h2>Members</h2>
      <table className="table">
        <thead>
          <tr>
            <th>Name</th>
            <th>Tab</th>
          </tr>
        </thead>
        <tbody>
          {detail.members.map((member) => (
            <tr key={member.userId}>
              <td>{member.name}</td>
              <td className={member.balanceCents >= 0 ? "table__win" : "table__loss"}>
                {formatCents(member.balanceCents)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2>Events</h2>
      <div className="card-list">
        {[
          ...detail.livePots,
          ...detail.recentPots.filter(
            (event) => !detail.livePots.some((live) => live.id === event.id)
          ),
        ].map((event) => (
          <Link className="card" href={`/app/pots/${event.id}`} key={event.id}>
            <h3 className="card__title">
              {event.title || "Event"} · {formatCents(event.stakeCents)}
            </h3>
            <p className="card__meta">
              {event.targetDay}
              {event.nightCount > 1 ? ` · ${event.nightCount} nights` : ""} · {event.status}
            </p>
          </Link>
        ))}
      </div>
    </>
  );
}
