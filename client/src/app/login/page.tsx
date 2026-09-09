"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { Brand } from "@/components/Brand";
import { api } from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();
  const [error, setError] = useState("");

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError("");
    try {
      await api("/auth/login", {
        method: "POST",
        body: JSON.stringify({
          email: form.get("email"),
          password: form.get("password"),
        }),
      });
      router.push("/app");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not log in");
    }
  }

  return (
    <main className="auth">
      <Brand />
      <h1>Log in</h1>
      <p className="lede">Demo house: ana@sleepa.test / sleepwell</p>
      <form className="form" onSubmit={onSubmit}>
        <label className="form__field">
          <span className="form__label">Email</span>
          <input className="form__input" name="email" type="email" required />
        </label>
        <label className="form__field">
          <span className="form__label">Password</span>
          <input className="form__input" name="password" type="password" required />
        </label>
        <p className="form__error">{error}</p>
        <button className="btn" type="submit">
          Log in
        </button>
      </form>
      <p className="notice">
        No account? <Link href="/register">Create one</Link>
      </p>
    </main>
  );
}
