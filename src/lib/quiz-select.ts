import { daysBetween, isDue, retrievability } from "./srs";
import type { Topic } from "./types";

export type LearnedTopic = Topic & { srs: NonNullable<Topic["srs"]>; completedAt: string };

export const isLearned = (t: Topic): t is LearnedTopic => t.done && t.srs !== null && t.completedAt !== null;

/** How long ago a topic was first studied: this week, this month, or older. */
export type AgeBucket = "recent" | "month" | "older";

export function ageBucket(t: LearnedTopic, now: Date): AgeBucket {
  const days = daysBetween(t.completedAt, now);
  return days <= 7 ? "recent" : days <= 30 ? "month" : "older";
}

export function bucketCounts(topics: LearnedTopic[], now: Date) {
  const counts: Record<AgeBucket, number> = { recent: 0, month: 0, older: 0 };
  for (const t of topics) counts[ageBucket(t, now)]++;
  return counts;
}

/**
 * Pick the topics for one quiz.
 *
 * 1. Pool: everything due (or, for extra practice, everything learned).
 * 2. Split the pool by how long ago it was learned (this week / this month / older)
 *    and rank each group weakest-first by predicted recall.
 * 3. Deal round-robin across the groups, starting with the oldest, so a burst of
 *    new topics can never crowd out something learned months ago.
 * 4. Interleave so neighbouring questions come from different sections — mixed
 *    practice is harder in the moment and sticks better.
 */
export function selectForQuiz(topics: Topic[], now: Date, size: number, mode: "due" | "practice") {
  const learned = topics.filter(isLearned);
  const pool = mode === "due" ? learned.filter((t) => isDue(t.srs, now)) : learned;

  const groups: Record<AgeBucket, LearnedTopic[]> = { older: [], month: [], recent: [] };
  for (const t of pool) groups[ageBucket(t, now)].push(t);
  for (const g of Object.values(groups)) g.sort((a, b) => retrievability(a.srs, now) - retrievability(b.srs, now));

  const picked: LearnedTopic[] = [];
  const order: AgeBucket[] = ["older", "month", "recent"];
  while (picked.length < size && order.some((b) => groups[b].length > 0)) {
    for (const b of order) {
      const next = groups[b].shift();
      if (next && picked.length < size) picked.push(next);
    }
  }
  return interleave(picked);
}

function interleave(items: LearnedTopic[]) {
  const rest = [...items];
  const out: LearnedTopic[] = [];
  while (rest.length > 0) {
    const last = out[out.length - 1];
    const i = rest.findIndex((t) => !last || t.sectionId !== last.sectionId);
    out.push(rest.splice(i === -1 ? 0 : i, 1)[0]);
  }
  return out;
}
