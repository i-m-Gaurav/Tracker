"use client";

import { useActionState } from "react";
import { signIn } from "@/app/actions";

export function LoginForm() {
  const [error, action, pending] = useActionState(signIn, null);
  return (
    <form action={action} className="mt-6 space-y-3">
      <label className="block">
        <span className="sr-only">Passcode</span>
        <input
          name="passcode"
          type="password"
          required
          autoFocus
          autoComplete="current-password"
          placeholder="Passcode"
          className="w-full rounded-xl border border-line bg-surface px-4 py-3 text-lg"
        />
      </label>
      {error ? (
        <p role="alert" className="text-sm text-rose">
          {error}
        </p>
      ) : null}
      <button type="submit" disabled={pending} className="w-full rounded-xl bg-iris px-4 py-3 font-semibold text-paper hover:bg-iris-deep disabled:opacity-50">
        {pending ? "Checking…" : "Open tracker"}
      </button>
    </form>
  );
}
