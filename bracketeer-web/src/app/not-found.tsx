import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto grid min-h-screen max-w-md place-items-center px-4 text-center">
      <div>
        <p className="eyebrow">404</p>
        <h1 className="mt-2 text-4xl font-extrabold uppercase">Nothing at this address</h1>
        <p className="mt-3 text-sm text-muted">
          The tournament may have been deleted, or the link was mistyped.
        </p>
        <Link href="/dashboard" className="btn btn-primary mt-6">
          Back to today
        </Link>
      </div>
    </main>
  );
}
