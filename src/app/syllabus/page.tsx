import type { Metadata } from "next";
import { Suspense } from "react";
import { SyllabusView } from "@/components/syllabus";
import { LoadError } from "@/components/ui";
import { guardPage } from "@/lib/auth";
import { getSyllabus } from "@/lib/data";

export const metadata: Metadata = { title: "Syllabus" };

export default function SyllabusPage() {
  return (
    <Suspense fallback={<SyllabusSkeleton />}>
      <Syllabus />
    </Suspense>
  );
}

async function Syllabus() {
  await guardPage();
  let syllabus;
  try {
    syllabus = await getSyllabus();
  } catch (error) {
    return <LoadError error={error} />;
  }
  return <SyllabusView initial={syllabus} now={new Date().toISOString()} />;
}

function SyllabusSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading the syllabus">
      <div className="skeleton h-12 max-w-xs" />
      <div className="skeleton h-11" />
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className="skeleton h-20" />
      ))}
    </div>
  );
}
