import { dayKey, shiftDay } from "./dates";
import { isLearned } from "./quiz-select";
import { isDue, LEECH_LAPSES, retrievability } from "./srs";
import type { Activity, Syllabus } from "./types";

export type Stats = ReturnType<typeof computeStats>;

export function computeStats(syllabus: Syllabus, activity: Activity, timezone: string, now: Date) {
  const { chapters, topics } = syllabus;
  const today = dayKey(now, timezone);
  const done = topics.filter((t) => t.done).length;
  const total = topics.length;

  const perChapter = chapters.map((c) => {
    const own = topics.filter((t) => t.chapterId === c.id);
    return { id: c.id, title: c.title, total: own.length, done: own.filter((t) => t.done).length };
  });

  const active = (key: string) => {
    const a = activity[key];
    return !!a && a.study + a.review > 0;
  };

  // Current streak: consecutive active days ending today, or yesterday if today is still empty.
  let streak = 0;
  let cursor = active(today) ? today : shiftDay(today, -1);
  while (active(cursor)) {
    streak++;
    cursor = shiftDay(cursor, -1);
  }

  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const key of Object.keys(activity).filter(active).sort()) {
    run = prev && shiftDay(prev, 1) === key ? run + 1 : 1;
    best = Math.max(best, run);
    prev = key;
  }

  const sumStudy = (from: number, to: number) => {
    let n = 0;
    for (let i = from; i <= to; i++) n += activity[shiftDay(today, -i)]?.study ?? 0;
    return n;
  };

  const learned = topics.filter(isLearned);
  const memory = learned.length
    ? learned.reduce((sum, t) => sum + retrievability(t.srs, now), 0) / learned.length
    : null;
  const due = learned.filter((t) => isDue(t.srs, now));
  const leeches = learned.filter((t) => t.srs.lapses >= LEECH_LAPSES);

  const last14 = sumStudy(0, 13);
  const pacePerDay = last14 / 14;
  const daysToFinish = pacePerDay > 0 && done < total ? Math.ceil((total - done) / pacePerDay) : null;

  const lastActive = Object.keys(activity).filter(active).sort().pop() ?? null;

  return {
    today,
    done,
    total,
    percent: total ? (done / total) * 100 : 0,
    perChapter,
    streak,
    bestStreak: Math.max(best, streak),
    activeToday: active(today),
    studiedToday: activity[today]?.study ?? 0,
    reviewedToday: activity[today]?.review ?? 0,
    thisWeek: sumStudy(0, 6),
    lastWeek: sumStudy(7, 13),
    memory,
    learnedCount: learned.length,
    dueCount: due.length,
    leechCount: leeches.length,
    daysToFinish,
    lastActive,
  };
}
