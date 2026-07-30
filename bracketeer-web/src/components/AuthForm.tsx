"use client";

import Link from "next/link";
import { useActionState } from "react";

import { signIn, signUp, type FormState } from "@/lib/actions";

export function AuthForm({ mode }: { mode: "signin" | "signup" }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    mode === "signin" ? signIn : signUp,
    {},
  );

  return (
    <form action={formAction} className="space-y-4">
      {mode === "signup" ? (
        <label className="block">
          <span className="label">Your name</span>
          <input name="name" required minLength={2} className="field" placeholder="Maya Iyer" />
        </label>
      ) : null}

      <label className="block">
        <span className="label">Email</span>
        <input
          name="email"
          type="email"
          required
          autoComplete="email"
          className="field"
          placeholder="you@club.com"
        />
      </label>

      <label className="block">
        <span className="label">Password</span>
        <input
          name="password"
          type="password"
          required
          minLength={8}
          autoComplete={mode === "signin" ? "current-password" : "new-password"}
          className="field"
          placeholder="At least 8 characters"
        />
      </label>

      {mode === "signup" ? (
        <label className="block">
          <span className="label">What will you do here</span>
          <select name="role" className="field" defaultValue="organizer">
            <option value="organizer">Run tournaments</option>
            <option value="player">Just play in them</option>
          </select>
        </label>
      ) : null}

      {state.error ? (
        <p
          className="rounded-md px-3 py-2 text-sm"
          style={{ backgroundColor: "#fdeced", color: "var(--loss)" }}
        >
          {state.error}
        </p>
      ) : null}

      <button type="submit" className="btn btn-primary w-full" disabled={pending}>
        {pending ? "One moment…" : mode === "signin" ? "Sign in" : "Create account"}
      </button>

      <p className="text-center text-sm text-muted">
        {mode === "signin" ? (
          <>
            New here? <Link href="/register" className="font-medium text-ink underline">Create an account</Link>
          </>
        ) : (
          <>
            Already have one? <Link href="/login" className="font-medium text-ink underline">Sign in</Link>
          </>
        )}
      </p>
    </form>
  );
}
