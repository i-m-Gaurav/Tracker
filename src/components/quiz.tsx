"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, X } from "lucide-react";
import { answerQuiz, startQuiz, updateSettings, type QuizSession } from "@/app/actions";
import { RichText } from "@/components/rich-text";
import { Button, ButtonLink, Panel } from "@/components/ui";
import { inDays, plural, shortInterval } from "@/lib/dates";
import type { AgeBucket } from "@/lib/quiz-select";
import { previewInterval } from "@/lib/srs";
import type { QuizItem, Rating } from "@/lib/types";

type Overview = {
  learned: number;
  due: number;
  dueByAge: Record<AgeBucket, number>;
  nextDue: string | null;
  quizSize: number;
  ai: boolean;
  struggling: string[];
  now: string;
};

type Result = { item: QuizItem; rating: Rating; nextInDays: number };

const DAY_MS = 86_400_000;

export function Quiz({ overview }: { overview: Overview }) {
  const router = useRouter();
  const [session, setSession] = useState<QuizSession | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState<Result[]>([]);

  async function begin(mode: "due" | "practice") {
    setLoading(true);
    setError(null);
    try {
      const next = await startQuiz(mode);
      setSession(next);
      setIndex(0);
      setResults([]);
    } catch {
      setError("The quiz couldn't start. Check your connection and try again.");
    }
    setLoading(false);
  }

  function finish() {
    setSession(null);
    router.refresh();
  }

  if (loading) {
    return (
      <Panel className="max-w-2xl">
        <div aria-busy="true" aria-live="polite">
          <h1 className="text-3xl font-semibold">{overview.ai ? "Writing your questions" : "Picking your topics"}</h1>
          <p className="mt-2 text-muted">
            {overview.ai ? "Fresh questions for each topic, so you can't pass by remembering last time's answer. This can take a minute or two on free models." : "One moment."}
          </p>
          <div className="mt-6 space-y-3">
            <div className="skeleton h-5 w-3/4" />
            <div className="skeleton h-12" />
            <div className="skeleton h-12" />
          </div>
        </div>
      </Panel>
    );
  }

  if (session && index < session.items.length) {
    return (
      <Question
        key={session.items[index].topicId}
        item={session.items[index]}
        position={index + 1}
        total={session.items.length}
        results={results}
        notice={index === 0 ? session.notice : null}
        onAnswered={(result) => setResults((prev) => [...prev, result])}
        onNext={() => setIndex((i) => i + 1)}
        onQuit={finish}
      />
    );
  }

  if (session) return <Summary results={results} onDone={finish} empty={session.items.length === 0} />;

  return <Intro overview={overview} error={error} onBegin={begin} />;
}

// ───────────────────────── Start screen ─────────────────────────

function Intro({ overview, error, onBegin }: { overview: Overview; error: string | null; onBegin: (mode: "due" | "practice") => void }) {
  const router = useRouter();
  const [size, setSize] = useState(overview.quizSize);
  const count = Math.min(overview.due, size);
  const nextInDays = overview.nextDue
    ? Math.max(0, Math.ceil((new Date(overview.nextDue).getTime() - new Date(overview.now).getTime()) / DAY_MS))
    : null;

  if (overview.learned === 0) {
    return (
      <div className="rise max-w-2xl">
        <h1 className="text-4xl font-semibold">Nothing to quiz yet</h1>
        <p className="mt-3 text-lg text-muted">
          Quizzes cover only what you’ve studied. Tick off a topic in the syllabus and it shows up here the next day, then again at growing gaps
          until it sticks.
        </p>
        <ButtonLink href="/syllabus" className="mt-6">
          Open the syllabus
        </ButtonLink>
      </div>
    );
  }

  const buckets: [AgeBucket, string][] = [
    ["recent", "Studied this week"],
    ["month", "Studied this month"],
    ["older", "Studied over a month ago"],
  ];

  return (
    <div className="rise max-w-2xl space-y-6">
      <header>
        <h1 className="text-4xl font-semibold leading-tight">
          {overview.due > 0 ? `${plural(overview.due, "topic is", "topics are")} due` : "You're caught up"}
        </h1>
        <p className="mt-3 text-lg text-muted">
          {overview.due > 0
            ? "These are the ones your memory is most likely to drop next. Answering now is what moves each one further out."
            : nextInDays !== null
              ? `Nothing needs checking right now. The next topic comes due ${inDays(nextInDays)}.`
              : "Nothing needs checking right now."}
        </p>
      </header>

      {overview.due > 0 ? (
        <Panel className="!p-0">
          <ul className="divide-y divide-line">
            {buckets.map(([key, label]) => (
              <li key={key} className="flex items-baseline justify-between gap-4 px-5 py-3.5 sm:px-6">
                <span>{label}</span>
                <span className="tabular font-semibold">{overview.dueByAge[key]}</span>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}

      {error ? (
        <p role="alert" className="rounded-xl bg-rose-soft px-4 py-3 text-sm text-rose">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        {overview.due > 0 ? <Button onClick={() => onBegin("due")}>Start quiz · {plural(count, "question")}</Button> : null}
        <Button variant={overview.due > 0 ? "quiet" : "primary"} onClick={() => onBegin("practice")}>
          {overview.due > 0 ? "Practise everything instead" : "Practise anyway"}
        </Button>
        <label className="ml-auto flex items-center gap-2 text-sm text-muted">
          Questions per quiz
          <select
            value={size}
            onChange={async (e) => {
              const next = Number(e.target.value);
              setSize(next);
              await updateSettings({ quizSize: next });
              router.refresh();
            }}
            className="rounded-lg border border-line bg-surface px-2 py-1.5 font-semibold text-ink"
          >
            {[5, 8, 12, 15, 20].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      </div>

      {overview.struggling.length > 0 ? (
        <Panel className="border-rose/30 bg-rose-soft/40">
          <h2 className="text-lg font-semibold">Worth studying again</h2>
          <p className="mt-1 text-sm text-muted">You’ve forgotten these three or more times. Another quiz won’t fix that; going back to the material will.</p>
          <ul className="mt-3 list-disc space-y-1 pl-5">
            {overview.struggling.map((title) => (
              <li key={title}>{title}</li>
            ))}
          </ul>
        </Panel>
      ) : null}

      <p className="text-sm leading-relaxed text-muted">
        {overview.ai
          ? "Each question is written fresh for the topic by an AI model, then your answer sets when you see it again: a day later at first, then about 4 days, 2 weeks, 2 months. Miss one and it comes back tomorrow."
          : "You'll be asked to recall each topic from memory and grade yourself. Your grade sets when you see it again: a day later at first, then about 4 days, 2 weeks, 2 months. Forget one and it comes back tomorrow."}
      </p>
    </div>
  );
}

// ───────────────────────── One question ─────────────────────────

const GRADES: { rating: Rating; label: string; tone: string }[] = [
  { rating: 1, label: "Forgot", tone: "hover:border-rose hover:bg-rose-soft" },
  { rating: 2, label: "Hard", tone: "hover:border-marigold hover:bg-marigold-soft" },
  { rating: 3, label: "Good", tone: "hover:border-mint hover:bg-mint-soft" },
  { rating: 4, label: "Easy", tone: "hover:border-iris hover:bg-iris-soft" },
];

function Question({
  item,
  position,
  total,
  results,
  notice,
  onAnswered,
  onNext,
  onQuit,
}: {
  item: QuizItem;
  position: number;
  total: number;
  results: Result[];
  notice: string | null;
  onAnswered: (result: Result) => void;
  onNext: () => void;
  onQuit: () => void;
}) {
  const [picked, setPicked] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [graded, setGraded] = useState<Rating | null>(null);
  const [error, setError] = useState<string | null>(null);
  const now = useMemo(() => new Date(), []);
  const q = item.question;
  const correct = q !== null && picked === q.correctIndex;

  async function grade(rating: Rating) {
    if (graded) return;
    setGraded(rating);
    setError(null);
    try {
      const next = await answerQuiz(item.topicId, rating, q?.id ?? null);
      const nextInDays = Math.max(1, Math.round((new Date(next.due).getTime() - now.getTime()) / DAY_MS));
      onAnswered({ item, rating, nextInDays });
    } catch {
      setGraded(null);
      setError("That answer didn't save. Try again.");
    }
  }

  function pick(i: number) {
    if (picked !== null || !q) return;
    setPicked(i);
    // A wrong answer is graded straight away; a right one asks how sure you were.
    if (i !== q.correctIndex) void grade(1);
  }

  const learned = item.learnedDaysAgo === 0 ? "today" : item.learnedDaysAgo === 1 ? "yesterday" : `${item.learnedDaysAgo} days ago`;

  return (
    <div className="mx-auto max-w-2xl">
      <div className="flex items-center gap-4">
        <ol aria-label={`Question ${position} of ${total}`} className="flex flex-1 gap-1.5">
          {Array.from({ length: total }, (_, i) => {
            const r = results[i];
            const tone = r ? (r.rating === 1 ? "bg-rose" : "bg-mint") : i === position - 1 ? "bg-iris" : "bg-heat-0";
            return <li key={i} className={`h-1.5 flex-1 rounded-full ${tone}`} />;
          })}
        </ol>
        <button type="button" onClick={onQuit} className="text-sm font-medium text-muted hover:text-ink">
          End quiz
        </button>
      </div>

      {notice ? <p className="mt-4 rounded-xl bg-marigold-soft px-4 py-3 text-sm text-marigold">{notice}</p> : null}

      <Panel className="rise mt-5">
        <p className="text-sm text-muted">
          {item.sectionTitle} · studied {learned}
        </p>

        {q ? (
          <>
            <RichText text={q.prompt} className="mt-3 font-display text-[1.35rem] font-medium leading-snug" />
            <ul className="mt-5 space-y-2.5">
              {q.options.map((option, i) => {
                const isAnswer = i === q.correctIndex;
                const state =
                  picked === null
                    ? "border-line hover:border-iris hover:bg-iris-soft/50"
                    : isAnswer
                      ? "border-mint bg-mint-soft"
                      : i === picked
                        ? "border-rose bg-rose-soft"
                        : "border-line opacity-60";
                return (
                  <li key={i}>
                    <button
                      type="button"
                      disabled={picked !== null}
                      onClick={() => pick(i)}
                      className={`flex w-full items-start gap-3 rounded-xl border-[1.5px] px-4 py-3 text-left transition-colors disabled:cursor-default ${state}`}
                    >
                      <span className="min-w-0 flex-1">
                        <RichText text={option} />
                      </span>
                      {picked !== null && isAnswer ? <Check className="mt-0.5 size-5 shrink-0 text-mint" strokeWidth={2.5} /> : null}
                      {picked === i && !isAnswer ? <X className="mt-0.5 size-5 shrink-0 text-rose" strokeWidth={2.5} /> : null}
                    </button>
                  </li>
                );
              })}
            </ul>

            {picked !== null ? (
              <div className="rise mt-5" aria-live="polite">
                <p className={`font-semibold ${correct ? "text-mint" : "text-rose"}`}>{correct ? "Correct." : "Not quite."}</p>
                <RichText text={q.explanation} className="mt-1 text-[15px] leading-relaxed" />
              </div>
            ) : null}
          </>
        ) : (
          <>
            <p className="mt-3 text-[15px] font-medium text-muted">Explain this from memory, out loud or on paper:</p>
            <h2 className="mt-1 text-[1.6rem] font-semibold leading-snug">{item.title}</h2>
            {revealed ? (
              <div className="rise mt-5 rounded-xl bg-paper/70 p-4">
                {item.notes ? (
                  <>
                    <p className="text-sm font-semibold">Your notes</p>
                    <p className="mt-1 whitespace-pre-line text-[15px] leading-relaxed">{item.notes}</p>
                  </>
                ) : (
                  <p className="text-[15px] text-muted">
                    No notes saved for this topic. Add a few lines in the syllabus and they’ll appear here as the answer to check against.
                  </p>
                )}
                {item.resources.length > 0 ? (
                  <p className="mt-3 text-sm">
                    <span className="text-muted">Check against: </span>
                    {item.resources.map((r, i) => (
                      <span key={r.id}>
                        {i > 0 ? ", " : ""}
                        <a href={r.url} target="_blank" rel="noreferrer" className="font-medium text-iris underline">
                          {r.title}
                        </a>
                      </span>
                    ))}
                  </p>
                ) : null}
              </div>
            ) : (
              <Button className="mt-6" onClick={() => setRevealed(true)}>
                I’ve answered · show my notes
              </Button>
            )}
          </>
        )}

        {error ? (
          <p role="alert" className="mt-4 text-sm text-rose">
            {error}{" "}
            {q && picked !== null && !correct ? (
              <button type="button" className="font-semibold underline" onClick={() => grade(1)}>
                Save again
              </button>
            ) : null}
          </p>
        ) : null}

        {/* Grading: after a correct answer, or after revealing notes in recall mode. */}
        {graded === null && ((q && correct) || (!q && revealed)) ? (
          <div className="rise mt-6 border-t border-line pt-5">
            <p className="text-sm font-medium">{q ? "How well did you know it?" : "How did that go?"}</p>
            <div className={`mt-3 grid gap-2 ${q ? "grid-cols-3" : "grid-cols-2 sm:grid-cols-4"}`}>
              {GRADES.filter((g) => !q || g.rating !== 1).map((g) => (
                <button
                  key={g.rating}
                  type="button"
                  onClick={() => grade(g.rating)}
                  className={`rounded-xl border-[1.5px] border-line px-3 py-2.5 text-center transition-colors ${g.tone}`}
                >
                  <span className="block font-semibold">{q && g.rating === 2 ? "Guessed" : g.label}</span>
                  <span className="block text-xs text-muted">again in {shortInterval(previewInterval(item.srs, g.rating, now))}</span>
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {graded !== null && results.length >= position ? (
          <div className="rise mt-6 flex items-center justify-between gap-4 border-t border-line pt-5">
            <p className="text-sm text-muted">You’ll see this again {inDays(results[position - 1].nextInDays)}.</p>
            <Button onClick={onNext} autoFocus>
              {position === total ? "See results" : "Next question"}
            </Button>
          </div>
        ) : null}
      </Panel>
    </div>
  );
}

// ───────────────────────── Results ─────────────────────────

function Summary({ results, empty, onDone }: { results: Result[]; empty: boolean; onDone: () => void }) {
  const remembered = results.filter((r) => r.rating > 1).length;
  const missed = results.filter((r) => r.rating === 1);

  if (empty || results.length === 0) {
    return (
      <div className="rise max-w-2xl">
        <h1 className="text-4xl font-semibold">{empty ? "Nothing to quiz right now" : "Quiz ended"}</h1>
        <p className="mt-3 text-lg text-muted">{empty ? "Every studied topic was already checked recently." : "No answers were recorded."}</p>
        <Button className="mt-6" onClick={onDone}>
          Back to quiz
        </Button>
      </div>
    );
  }

  return (
    <div className="rise mx-auto max-w-2xl space-y-6">
      <header>
        <h1 className="text-4xl font-semibold leading-tight">
          {remembered} of {results.length} remembered
        </h1>
        <p className="mt-3 text-lg text-muted">
          {missed.length === 0
            ? "Every one of these moves further out now."
            : `${plural(missed.length, "topic comes", "topics come")} back tomorrow. The rest move further out.`}
        </p>
      </header>

      <Panel className="!p-0">
        <ul className="divide-y divide-line">
          {results.map((r) => (
            <li key={r.item.topicId} className="flex items-start gap-3 px-5 py-3.5 sm:px-6">
              <span className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-full ${r.rating === 1 ? "bg-rose-soft text-rose" : "bg-mint-soft text-mint"}`}>
                {r.rating === 1 ? <X className="size-3" strokeWidth={3} /> : <Check className="size-3" strokeWidth={3} />}
              </span>
              <span className="min-w-0 flex-1 leading-snug">{r.item.title}</span>
              <span className="tabular shrink-0 text-sm text-muted">{inDays(r.nextInDays)}</span>
            </li>
          ))}
        </ul>
      </Panel>

      <div className="flex flex-wrap gap-3">
        <Button onClick={onDone}>Done</Button>
        <ButtonLink href="/" variant="quiet">
          Back to today
        </ButtonLink>
      </div>
    </div>
  );
}
