"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function ErrorBoundary({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div role="alert" className="safe-x flex flex-col items-center pt-16 text-center">
      <div aria-hidden className="text-5xl">😕</div>
      <h1 className="mt-4 font-serif text-2xl font-semibold">Something went wrong</h1>
      <p className="mt-2 max-w-xs text-sm text-muted">
        <span lang="it">Ops!</span> This page couldn&apos;t load. Your saved words and progress are safe.
      </p>
      <div className="mt-6 flex gap-3">
        <button
          type="button"
          onClick={reset}
          className="min-h-11 rounded-xl bg-accent px-5 font-medium text-white"
        >
          Try again
        </button>
        <Link href="/" className="flex min-h-11 items-center rounded-xl border border-line px-5 font-medium">
          Library
        </Link>
      </div>
    </div>
  );
}
