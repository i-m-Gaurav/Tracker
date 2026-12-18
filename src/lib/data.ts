import "server-only";
import { collections, type SrsDoc, type TopicDoc } from "./db";
import type { Activity, Settings, Srs, Syllabus, Topic } from "./types";

export const DEFAULT_SETTINGS: Settings = { dailyGoal: 3, timezone: "Asia/Kolkata", quizSize: 12 };

export function srsFromDoc(srs: SrsDoc | null): Srs | null {
  return srs && { ...srs, due: srs.due.toISOString(), lastReview: srs.lastReview.toISOString() };
}

export function srsToDoc(srs: Srs): SrsDoc {
  return { ...srs, due: new Date(srs.due), lastReview: new Date(srs.lastReview) };
}

export function topicFromDoc(t: TopicDoc): Topic {
  return {
    id: t._id,
    chapterId: t.chapterId,
    sectionId: t.sectionId,
    title: t.title,
    order: t.order,
    done: t.done,
    completedAt: t.completedAt ? t.completedAt.toISOString() : null,
    notes: t.notes ?? "",
    srs: srsFromDoc(t.srs),
  };
}

export async function getSyllabus(): Promise<Syllabus> {
  const c = await collections();
  const [chapters, sections, topics] = await Promise.all([
    c.chapters.find().sort({ order: 1 }).toArray(),
    c.sections.find().sort({ order: 1 }).toArray(),
    c.topics.find().sort({ order: 1 }).toArray(),
  ]);
  return {
    chapters: chapters.map((d) => ({ id: d._id, title: d.title, order: d.order })),
    sections: sections.map((d) => ({ id: d._id, chapterId: d.chapterId, title: d.title, order: d.order, resources: d.resources ?? [] })),
    topics: topics.map(topicFromDoc),
  };
}

export async function getSettings(): Promise<Settings> {
  const { settings } = await collections();
  const doc = await settings.findOne({ _id: "main" });
  return {
    dailyGoal: doc?.dailyGoal ?? DEFAULT_SETTINGS.dailyGoal,
    timezone: doc?.timezone ?? DEFAULT_SETTINGS.timezone,
    quizSize: doc?.quizSize ?? DEFAULT_SETTINGS.quizSize,
  };
}

export async function getActivity(): Promise<Activity> {
  const { events } = await collections();
  const rows = await events
    .aggregate<{ _id: { day: string; type: "study" | "review" }; n: number }>([
      { $group: { _id: { day: "$day", type: "$type" }, n: { $sum: 1 } } },
    ])
    .toArray();
  const activity: Activity = {};
  for (const row of rows) {
    activity[row._id.day] ??= { study: 0, review: 0 };
    activity[row._id.day][row._id.type] = row.n;
  }
  return activity;
}
