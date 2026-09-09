"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { formatCents } from "@/lib/format";

type Transfer = {
  fromUserId: string;
  toUserId: string;
  fromName: string;
  toName: string;
  cents: number;
  venmoUrl: string | null;
  cashAppUrl: string | null;
};

type Settle = {
  group: { id: string; name: string; kind: string; ownerId: string | null };
  balances: { userId: string; name: string; balanceCents: number }[];
  transfers: Transfer[];
};

export default function SettlePage() {
  const params = useParams<{ id: string }>();
  const [data, setData] = useState<Settle | null>(null);
  const [error, setError] = useState("");
  const [me, setMe] = useState<string | null>(null);

  async function load() {
    const [settle, auth] = await Promise.all([
      api<Settle>(`/groups/${params.id}/settle`),
      api<{ user: { id: string } | null }>("/auth/me"),
    ]);
    setData(settle);
    setMe(auth.user?.id ?? null);
  }

  useEffect(() => {
    load().catch((err) => setError(err instanceof Error ? err.message : "Failed to load"));
  }, [params.id]);

  async function zeroTab() {
    setError("");
    try {
      await api(`/groups/${params.id}/settle/zero`, { method: "POST" });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not zero the tab");
    }
  }

  if (!data) {
    return <p className="notice">{error || "Working out who owes whom…"}</p>;
  }

  const canZero = data.group.kind === "public" || data.group.ownerId === me;

  return (
    <>
      <h1>Settle up · {data.group.name}</h1>
      <p className="lede">
        Sleepa never holds money. This is the smallest set of payments that zeros the group
        tab. Pay outside the app, then the owner can clear the ledger.
      </p>
      {error ? <p className="form__error">{error}</p> : null}

      {data.transfers.length === 0 ? (
        <p className="notice">Everyone is square.</p>
      ) : (
        <div className="settle-list">
          {data.transfers.map((transfer) => (
            <article className="card settle-item" key={`${transfer.fromUserId}-${transfer.toUserId}`}>
              <div>
                <h2 className="card__title">
                  {transfer.fromName} pays {transfer.toName} {formatCents(transfer.cents)}
                </h2>
                <p className="card__meta">Use whichever handle they saved in settings.</p>
              </div>
              <div className="settle-item__links">
                {transfer.venmoUrl ? (
                  <a className="btn btn--small" href={transfer.venmoUrl} target="_blank" rel="noreferrer">
                    Venmo
                  </a>
                ) : null}
                {transfer.cashAppUrl ? (
                  <a className="btn btn--ghost btn--small" href={transfer.cashAppUrl} target="_blank" rel="noreferrer">
                    Cash App
                  </a>
                ) : null}
              </div>
            </article>
          ))}
        </div>
      )}

      {canZero ? (
        <div className="actions">
          <button className="btn btn--danger" type="button" onClick={zeroTab}>
            Mark tab as paid
          </button>
        </div>
      ) : null}
    </>
  );
}
