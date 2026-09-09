"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { Brand } from "@/components/Brand";
import { api } from "@/lib/api";

export default function RegisterPage() {
  const router = useRouter();
  const [error, setError] = useState("");

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError("");
    try {
      await api("/auth/register", {
        method: "POST",
        body: JSON.stringify({
          name: form.get("name"),
          email: form.get("email"),
          password: form.get("password"),
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        }),
      });
      router.push("/app");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not register");
    }
  }

  return (
    <main className="auth">
      <Brand />
      <h1>Create account</h1>
      <p className="lede">
        Connect Oura next. Events read bedtime, duration, and score from the ring.
      </p>
      <form className="form" onSubmit={onSubmit}>
        <label className="form__field">
          <span className="form__label">Name</span>
          <input className="form__input" name="name" required />
        </label>
        <label className="form__field">
          <span className="form__label">Email</span>
          <input className="form__input" name="email" type="email" required />
        </label>
        <label className="form__field">
          <span className="form__label">Password</span>
          <input className="form__input" name="password" type="password" minLength={8} required />
        </label>
        <p className="form__error">{error}</p>
        <button className="btn" type="submit">
          Create account
        </button>
      </form>
      <p className="notice">
        Already here? <Link href="/login">Log in</Link>
      </p>
    </main>
  );
}
