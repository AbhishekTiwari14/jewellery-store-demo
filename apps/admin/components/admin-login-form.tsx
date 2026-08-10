"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";

import { loginAdmin } from "../lib/admin-api-client";

export function AdminLoginForm() {
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError(undefined);
    setSubmitting(true);

    try {
      await loginAdmin({
        email: String(form.get("email") ?? ""),
        password: String(form.get("password") ?? ""),
      });
      router.replace("/");
      router.refresh();
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : "Login failed.");
      setSubmitting(false);
    }
  }

  return (
    <form className="login-form" onSubmit={submit}>
      <label>
        Email address
        <input autoComplete="username" name="email" required type="email" />
      </label>
      <label>
        Password
        <input
          autoComplete="current-password"
          minLength={8}
          name="password"
          required
          type="password"
        />
      </label>
      {error === undefined ? null : (
        <p aria-live="polite" className="form-error" role="alert">
          {error}
        </p>
      )}
      <button disabled={submitting} type="submit">
        {submitting ? "Signing in…" : "Sign in securely"}
      </button>
    </form>
  );
}
