import Link from "next/link";
import { redirect } from "next/navigation";

import { AuthForm } from "@/components/AuthForm";
import { currentUser } from "@/lib/session";

export default async function LoginPage() {
  if (await currentUser()) redirect("/dashboard");

  return (
    <main className="mx-auto grid min-h-screen max-w-md place-items-center px-4">
      <div className="w-full">
        <Link href="/" className="font-display text-lg font-extrabold uppercase tracking-[-0.03em]">
          Bracketeer
        </Link>
        <h1 className="mt-6 text-3xl font-extrabold uppercase">Sign in</h1>
        <p className="mb-6 mt-2 text-sm text-muted">
          Pick up where the last round left off.
        </p>
        <div className="card p-6 shadow-card">
          <AuthForm mode="signin" />
        </div>
      </div>
    </main>
  );
}
