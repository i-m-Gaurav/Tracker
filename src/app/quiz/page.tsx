import type { Metadata } from "next";
import { Suspense } from "react";
import { Quiz } from "@/components/quiz";
import { LoadError } from "@/components/ui";
import { guardPage } from "@/lib/auth";
import { getSettings, getSyllabus } from "@/lib/data";
import { aiEnabled } from "@/lib/quiz-ai";
import { bucketCounts, isLearned } from "@/lib/quiz-select";
import { isDue, LEECH_LAPSES } from "@/lib/srs";

export const metadata: Metadata = { title: "Quiz" };

// Writing a set of questions can take a while.
export const maxDuration = 120;

export default function QuizPage() {
  return (
    <Suspense fallback={<div className="skeleton h-80 max-w-2xl" aria-busy="true" aria-label="Loading the quiz" />}>
      <QuizLoader />
    </Suspense>
  );
}

async function QuizLoader() {
  await guardPage();
  let data;
  try {
    data = await Promise.all([getSyllabus(), getSettings()]);
  } catch (error) {
    return <LoadError error={error} />;
  }
  const [syllabus, settings] = data;
  const now = new Date();
  const learned = syllabus.topics.filter(isLearned);
  const due = learned.filter((t) => isDue(t.srs, now));
  const upcoming = learned.filter((t) => !isDue(t.srs, now)).map((t) => t.srs.due).sort();

  return (
    <Quiz
      overview={{
        learned: learned.length,
        due: due.length,
        dueByAge: bucketCounts(due, now),
        nextDue: upcoming[0] ?? null,
        quizSize: settings.quizSize,
        ai: aiEnabled(),
        struggling: learned.filter((t) => t.srs.lapses >= LEECH_LAPSES).map((t) => t.title),
        now: now.toISOString(),
      }}
    />
  );
}
