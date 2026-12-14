import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { VocabList } from "@/components/VocabList";
import { listVocabulary } from "@/lib/services/vocabulary";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "My words" };

export default async function VocabPage() {
  const words = await listVocabulary();
  return (
    <>
      <PageHeader
        title="My words"
        subtitle={`${words.length} saved`}
        right={
          words.length > 0 ? (
            <Link href="/review" className="flex min-h-11 items-center rounded-xl bg-accent px-4 text-sm font-semibold text-white">
              Review
            </Link>
          ) : null
        }
      />
      <VocabList initial={words} />
    </>
  );
}
