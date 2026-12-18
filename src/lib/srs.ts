import type { Rating, Srs } from "./types";

/**
 * Memory model: FSRS-4.5 (the scheduler behind modern Anki), default weights.
 *
 * Each studied topic carries a stability S (days until the chance of recalling
 * it drops to 90%) and a difficulty D (1–10). A quiz answer updates both, and
 * the next quiz is scheduled for the moment recall is predicted to hit 90%.
 * Answering correctly after a long gap grows S a lot; forgetting shrinks it.
 */
const W = [
  0.4872, 1.4003, 3.7145, 13.8206, 5.1618, 1.2298, 0.8975, 0.031, 1.6474, 0.1367, 1.0461, 2.1072,
  0.0793, 0.3246, 1.587, 0.2272, 2.8755,
];
const DECAY = -0.5;
const FACTOR = 19 / 81;
const TARGET_RETENTION = 0.9;
/** Nothing goes longer than this without a check, however well it is known. */
export const MAX_INTERVAL_DAYS = 180;
const DAY_MS = 86_400_000;

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const initialDifficulty = (rating: Rating) => clamp(W[4] - (rating - 3) * W[5], 1, 10);

export function daysBetween(fromIso: string, to: Date) {
  return Math.max(0, (to.getTime() - new Date(fromIso).getTime()) / DAY_MS);
}

/** Probability (0–1) the topic would be recalled right now. */
export function retrievability(srs: Srs, now: Date) {
  const elapsed = daysBetween(srs.lastReview, now);
  return Math.pow(1 + (FACTOR * elapsed) / srs.stability, DECAY);
}

function intervalDays(stability: number) {
  const raw = (stability / FACTOR) * (Math.pow(TARGET_RETENTION, 1 / DECAY) - 1);
  return clamp(Math.round(raw), 1, MAX_INTERVAL_DAYS);
}

function withDue(base: Omit<Srs, "due">, now: Date, days = intervalDays(base.stability)): Srs {
  return { ...base, due: new Date(now.getTime() + days * DAY_MS).toISOString() };
}

/** State for a topic that was just studied: first check is the next day. */
export function initialSrs(now: Date): Srs {
  return withDue(
    { stability: 1, difficulty: initialDifficulty(3), lastReview: now.toISOString(), reps: 0, lapses: 0 },
    now,
  );
}

/** Apply a quiz result. 1 = forgot, 2 = hard, 3 = good, 4 = easy. */
export function reviewSrs(srs: Srs, rating: Rating, now: Date): Srs {
  const r = retrievability(srs, now);
  const { stability: s, difficulty: d } = srs;

  const nextDifficulty = clamp(W[7] * initialDifficulty(3) + (1 - W[7]) * (d - W[6] * (rating - 3)), 1, 10);

  let nextStability: number;
  if (rating === 1) {
    const afterForgetting =
      W[11] * Math.pow(d, -W[12]) * (Math.pow(s + 1, W[13]) - 1) * Math.exp(W[14] * (1 - r));
    nextStability = clamp(Math.min(afterForgetting, s), 0.5, MAX_INTERVAL_DAYS);
  } else {
    const hardPenalty = rating === 2 ? W[15] : 1;
    const easyBonus = rating === 4 ? W[16] : 1;
    const growth =
      Math.exp(W[8]) * (11 - d) * Math.pow(s, -W[9]) * (Math.exp(W[10] * (1 - r)) - 1) * hardPenalty * easyBonus;
    nextStability = clamp(s * (1 + growth), 0.5, MAX_INTERVAL_DAYS * 2);
  }

  return withDue(
    {
      stability: nextStability,
      difficulty: nextDifficulty,
      lastReview: now.toISOString(),
      reps: srs.reps + 1,
      lapses: srs.lapses + (rating === 1 ? 1 : 0),
    },
    now,
    // A forgotten topic always comes back the next day, whatever its stability.
    rating === 1 ? 1 : undefined,
  );
}

/** Days from `now` until the next quiz if this rating were given. */
export function previewInterval(srs: Srs, rating: Rating, now: Date) {
  const next = reviewSrs(srs, rating, now);
  return Math.round((new Date(next.due).getTime() - now.getTime()) / DAY_MS);
}

export const isDue = (srs: Srs, now: Date) => new Date(srs.due).getTime() <= now.getTime();

/** A topic forgotten this many times needs re-studying, not just re-quizzing. */
export const LEECH_LAPSES = 3;
