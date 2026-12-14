import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/PageHeader";
import { Reader } from "@/components/Reader";
import { getChapter } from "@/lib/services/chapters";
import { idParam } from "@/lib/validation";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ chapterId: string }> };

async function load(params: Props["params"]) {
  const parsed = idParam.safeParse({ id: (await params).chapterId });
  if (!parsed.success) return null;
  return getChapter(parsed.data.id);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const chapter = await load(params);
  return { title: chapter ? `${chapter.title} · ${chapter.book.title}` : "Chapter" };
}

export default async function ReadPage({ params }: Props) {
  const chapter = await load(params);
  if (!chapter) notFound();
  return (
    <>
      <PageHeader
        title={chapter.title}
        subtitle={
          <>
            Chapter {chapter.number} of {chapter.book.chapterCount} · <span lang="en">{chapter.titleEn}</span>
          </>
        }
        back={{ href: `/books/${chapter.book.slug}`, label: chapter.book.title }}
      />
      <Reader chapter={chapter} />
    </>
  );
}
