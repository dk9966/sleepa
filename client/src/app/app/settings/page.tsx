"use client";

import { FormEvent, useEffect, useState } from "react";
import { api, type User } from "@/lib/api";

export default function SettingsPage() {
  const [user, setUser] = useState<User | null>(null);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    api<{ user: User | null }>("/auth/me")
      .then((data) => setUser(data.user))
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load"));
  }, []);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) {
      return;
    }
    const form = new FormData(event.currentTarget);
    setError("");
    setSaved(false);
    try {
      const data = await api<{ user: User }>("/auth/me", {
        method: "PATCH",
        body: JSON.stringify({
          name: form.get("name"),
          timezone: form.get("timezone"),
          venmoHandle: String(form.get("venmoHandle") || "") || null,
          cashAppHandle: String(form.get("cashAppHandle") || "") || null,
        }),
      });
      setUser(data.user);
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save");
    }
  }

  if (!user) {
    return <p className="notice">{error || "Loading…"}</p>;
  }

  return (
    <>
      <h1>Settings</h1>
      <p className="lede">
        Timezone decides your 9pm lock and 2pm no-show deadline. Payment handles are only
        used on the settle screen.
      </p>
      <form className="form" onSubmit={onSubmit}>
        <label className="form__field">
          <span className="form__label">Name</span>
          <input className="form__input" name="name" defaultValue={user.name} />
        </label>
        <label className="form__field">
          <span className="form__label">Timezone</span>
          <input className="form__input" name="timezone" defaultValue={user.timezone} />
        </label>
        <label className="form__field">
          <span className="form__label">Venmo</span>
          <input className="form__input" name="venmoHandle" defaultValue={user.venmoHandle ?? ""} />
        </label>
        <label className="form__field">
          <span className="form__label">Cash App</span>
          <input className="form__input" name="cashAppHandle" defaultValue={user.cashAppHandle ?? ""} />
        </label>
        <p className="form__error">{error}</p>
        {saved ? <p className="notice">Saved.</p> : null}
        <button className="btn" type="submit">
          Save
        </button>
      </form>
    </>
  );
}
