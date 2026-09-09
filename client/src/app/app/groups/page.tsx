"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { formatCents } from "@/lib/format";

type GroupRow = {
  id: string;
  name: string;
  kind: string;
  inviteCode: string | null;
  balanceCents: number;
};

export default function GroupsPage() {
  const router = useRouter();
  const [groups, setGroups] = useState<GroupRow[]>([]);
  const [error, setError] = useState("");

  async function load() {
    const data = await api<{ groups: GroupRow[] }>("/groups");
    setGroups(data.groups);
  }

  useEffect(() => {
    load().catch((err) => setError(err instanceof Error ? err.message : "Failed to load"));
  }, []);

  async function createGroup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError("");
    try {
      const data = await api<{ group: { id: string } }>("/groups", {
        method: "POST",
        body: JSON.stringify({ name: form.get("name") }),
      });
      router.push(`/app/groups/${data.group.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create group");
    }
  }

  async function joinGroup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError("");
    try {
      const data = await api<{ group: { id: string } }>("/groups/join", {
        method: "POST",
        body: JSON.stringify({ inviteCode: form.get("inviteCode") }),
      });
      router.push(`/app/groups/${data.group.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not join");
    }
  }

  return (
    <>
      <h1>Private groups</h1>
      <p className="lede">
        A house event is an entry fee plus the goals you check. Finishers split the pot.
        Settle the tab on Venmo when you are done.
      </p>
      {error ? <p className="form__error">{error}</p> : null}

      <div className="split">
        <form className="card form" onSubmit={createGroup}>
          <h2>Start a group</h2>
          <label className="form__field">
            <span className="form__label">Name</span>
            <input className="form__input" name="name" placeholder="House" required />
          </label>
          <button className="btn" type="submit">
            Create
          </button>
        </form>
        <form className="card form" onSubmit={joinGroup}>
          <h2>Join with a code</h2>
          <label className="form__field">
            <span className="form__label">Invite code</span>
            <input className="form__input" name="inviteCode" placeholder="HOUSE1" required />
          </label>
          <button className="btn btn--ghost" type="submit">
            Join
          </button>
        </form>
      </div>

      <h2>Yours</h2>
      <div className="card-list">
        {groups.map((group) => (
          <Link className="card" href={`/app/groups/${group.id}`} key={group.id}>
            <h3 className="card__title">{group.name}</h3>
            <p className="card__meta">
              {group.kind === "public" ? "Public" : `Code ${group.inviteCode}`} ·{" "}
              {formatCents(group.balanceCents)} on the tab
            </p>
          </Link>
        ))}
      </div>
    </>
  );
}
