import Link from "next/link";

export default function NotFound() {
  return (
    <div className="safe-x flex flex-col items-center pt-16 text-center">
      <div aria-hidden className="text-5xl">📖</div>
      <h1 className="mt-4 font-serif text-2xl font-semibold">Page not found</h1>
      <p className="mt-2 text-sm text-muted">
        <span lang="it">Pagina non trovata.</span> That book or chapter doesn&apos;t exist.
      </p>
      <Link href="/" className="mt-6 flex min-h-11 items-center rounded-xl bg-accent px-5 font-medium text-white">
        Back to the library
      </Link>
    </div>
  );
}
