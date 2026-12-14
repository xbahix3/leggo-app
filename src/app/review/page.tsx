import type { Metadata } from "next";
import { Flashcards } from "@/components/Flashcards";
import { PageHeader } from "@/components/PageHeader";

export const metadata: Metadata = { title: "Review" };

export default function ReviewPage() {
  return (
    <>
      <PageHeader title="Review" subtitle="Your saved words, when they are due." />
      <Flashcards />
    </>
  );
}
