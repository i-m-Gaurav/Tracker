import { Suspense } from "react";
import Link from "next/link";
import { ActivityGrid } from "@/components/activity-grid";
import { GoalStepper } from "@/components/goal-stepper";
import { Bar, ButtonLink, LoadError } from "@/components/ui";
import { UpNext } from "@/components/up-next";
import { guardPage } from "@/lib/auth";
import { getActivity, getSettings, getSyllabus } from "@/lib/data";
import { plural, shiftDay } from "@/lib/dates";
import { computeStats, type Stats } from "@/lib/stats";

export default function TodayPage() {
  return (
    <Suspense fallback={<TodaySkeleton />}>
      <Today />
    </Suspense>
  );
}

function headline(s: Stats) {
  if (s.done === 0) {
    return [`${s.total} topics stand between you and AI full stack.`, "Tick off the first one today."];
  }
  let streak: string;
  if (s.streak > 0 && s.activeToday) streak = `${s.streak}-day streak, and today already counts.`;
  else if (s.streak > 0) streak = `${s.streak}-day streak. Study or quiz today to keep it.`;
  else streak = "No streak running. One topic today starts a new one.";

  const memory =
    s.dueCount > 0
      ? `${plural(s.dueCount, "topic is", "topics are")} fading. Quiz ${s.dueCount === 1 ? "it" : "them"} before ${s.dueCount === 1 ? "it slips" : "they slip"}.`
      : "Nothing is due for a quiz.";
  return [streak, memory];
}

async function Today() {
  await guardPage();
  let data;
  try {
    data = await Promise.all([getSyllabus(), getActivity(), getSettings()]);
  } catch (error) {
    return <LoadError error={error} />;
  }
  const [syllabus, activity, settings] = data;
  const now = new Date();
  const s = computeStats(syllabus, activity, settings.timezone, now);
  const [first, second] = headline(s);

  const sectionTitle = new Map(syllabus.sections.map((sec) => [sec.id, sec.title]));
  const chapterOrder = new Map(syllabus.chapters.map((c) => [c.id, c.order]));
  const sectionOrder = new Map(syllabus.sections.map((sec) => [sec.id, sec.order]));
  const upNext = syllabus.topics
    .filter((t) => !t.done)
    .sort(
      (a, b) =>
        (chapterOrder.get(a.chapterId) ?? 0) - (chapterOrder.get(b.chapterId) ?? 0) ||
        (sectionOrder.get(a.sectionId) ?? 0) - (sectionOrder.get(b.sectionId) ?? 0) ||
        a.order - b.order,
    )
    .slice(0, 5)
    .map((t) => ({ id: t.id, title: t.title, sectionTitle: sectionTitle.get(t.sectionId) ?? "" }));

  let activeDays = 0;
  for (let i = 0; i < 365; i++) {
    const a = activity[shiftDay(s.today, -i)];
    if (a && a.study + a.review > 0) activeDays++;
  }

  const goalMet = s.studiedToday >= settings.dailyGoal;
  const weekDelta = s.thisWeek - s.lastWeek;

  return (
    <div className="rise space-y-10">
      <header>
        <h1 className="max-w-[26ch] text-[clamp(2rem,5.2vw,3.5rem)] font-semibold leading-[1.04]">
          {first} <span className="text-muted">{second}</span>
        </h1>
        <div className="mt-6 flex flex-wrap gap-3">
          {s.dueCount > 0 ? (
            <ButtonLink href="/quiz">Start quiz · {s.dueCount} due</ButtonLink>
          ) : null}
          <ButtonLink href="/syllabus" variant={s.dueCount > 0 ? "quiet" : "primary"}>
            {s.done === 0 ? "Open the syllabus" : "Continue the syllabus"}
          </ButtonLink>
        </div>
      </header>

      <div className="border-y border-line">
        <dl className="grid grid-cols-2 divide-line max-lg:[&>*:nth-child(-n+2)]:border-b max-lg:[&>*:nth-child(odd)]:border-r max-lg:[&>*:nth-child(even)]:pl-5 lg:grid-cols-4 lg:divide-x lg:[&>*:not(:first-child)]:pl-6 [&>*]:border-line">
          <Figure label="Studied" value={`${Math.floor(s.percent)}%`} note={`${s.done} of ${s.total} topics`}>
            <Bar value={s.percent} className="mt-3" />
          </Figure>
          <Figure
            label="Today"
            value={`${s.studiedToday} / ${settings.dailyGoal}`}
            note={goalMet ? "Goal met" : `${plural(settings.dailyGoal - s.studiedToday, "topic")} to go`}
          >
            <div className="mt-3">
              <GoalStepper goal={settings.dailyGoal} />
            </div>
          </Figure>
          <Figure
            label="Memory"
            value={s.memory === null ? "—" : `${Math.round(s.memory * 100)}%`}
            note={
              s.memory === null
                ? "Starts once you study a topic"
                : `Likely recall across ${plural(s.learnedCount, "studied topic")}`
            }
          />
          <Figure
            label="This week"
            value={String(s.thisWeek)}
            note={
              s.lastWeek === 0 && s.thisWeek === 0
                ? "Topics in the last 7 days"
                : weekDelta === 0
                  ? "Same as the week before"
                  : `${Math.abs(weekDelta)} ${weekDelta > 0 ? "more" : "fewer"} than the week before`
            }
          />
        </dl>
      </div>

      <section>
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <h2 className="text-xl font-semibold">Activity</h2>
          <p className="text-sm text-muted">
            {plural(activeDays, "active day")} in the past year · best streak {plural(s.bestStreak, "day")}
          </p>
        </div>
        <ActivityGrid activity={activity} today={s.today} />
      </section>

      <div className="grid gap-x-12 gap-y-10 border-t border-line pt-8 lg:grid-cols-[1.25fr_1fr]">
        <section>
          <div className="mb-2 flex items-baseline justify-between gap-4">
            <h2 className="text-xl font-semibold">Roadmap</h2>
            {s.daysToFinish ? (
              <p className="text-right text-sm text-muted">At this pace, done in about {plural(s.daysToFinish, "day")}</p>
            ) : null}
          </div>
          <ul className="divide-y divide-line">
            {s.perChapter.map((c) => (
              <li key={c.id}>
                <Link href={`/syllabus#${c.id}`} className="group block py-3.5">
                  <div className="flex items-baseline justify-between gap-4">
                    <span className="font-medium leading-snug group-hover:text-iris">{c.title}</span>
                    <span className="tabular shrink-0 text-sm text-muted">
                      {c.done}/{c.total}
                    </span>
                  </div>
                  <Bar value={c.total ? (c.done / c.total) * 100 : 0} className="mt-2.5" />
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h2 className="text-xl font-semibold">Up next</h2>
          {upNext.length > 0 ? (
            <>
              <p className="mt-1 text-sm text-muted">Tick a topic once you’ve studied it. It joins your quiz rotation from tomorrow.</p>
              <div className="mt-2">
                <UpNext key={upNext.map((t) => t.id).join()} items={upNext} />
              </div>
            </>
          ) : (
            <p className="mt-2 text-muted">Every topic is studied. Keep the quizzes going so it stays that way.</p>
          )}
        </section>
      </div>
    </div>
  );
}

function Figure({ label, value, note, children }: { label: string; value: string; note: string; children?: React.ReactNode }) {
  return (
    <div className="py-5 pr-4 sm:py-6">
      <dt className="text-sm font-medium text-muted">{label}</dt>
      <dd>
        <p className="tabular mt-1 font-display text-[2rem] font-semibold leading-none tracking-tight">{value}</p>
        <p className="mt-2 text-[13px] leading-snug text-muted">{note}</p>
        {children}
      </dd>
    </div>
  );
}

function TodaySkeleton() {
  return (
    <div className="space-y-8" aria-busy="true" aria-label="Loading your progress">
      <div className="skeleton h-28 max-w-xl" />
      <div className="skeleton h-36" />
      <div className="skeleton h-56" />
      <div className="skeleton h-72" />
    </div>
  );
}
