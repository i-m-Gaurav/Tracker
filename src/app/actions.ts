"use server";

import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { guardAction, passcodeEnabled, passcodeMatches, SESSION_COOKIE, sessionToken } from "@/lib/auth";
import { getSettings, getSyllabus, srsFromDoc, srsToDoc, topicFromDoc } from "@/lib/data";
import { dayKey } from "@/lib/dates";
import { collections } from "@/lib/db";
import { aiEnabled, generateQuestions, type QuestionRequest } from "@/lib/quiz-ai";
import { selectForQuiz } from "@/lib/quiz-select";
import { daysBetween, initialSrs, reviewSrs } from "@/lib/srs";
import type { QuizItem, QuizQuestion, Rating, Resource, Section, Srs, Topic } from "@/lib/types";

const MAX_TITLE = 300;

function text(value: unknown, max = MAX_TITLE) {
  if (typeof value !== "string") throw new Error("Expected text");
  return value.trim().slice(0, max);
}

function requiredText(value: unknown, max = MAX_TITLE) {
  const t = text(value, max);
  if (!t) throw new Error("This can't be empty");
  return t;
}

// ───────────────────────── Topics ─────────────────────────

export async function toggleTopic(topicId: string, done: boolean): Promise<Topic> {
  await guardAction();
  const id = requiredText(topicId);
  const c = await collections();
  const now = new Date();

  if (done) {
    const { timezone } = await getSettings();
    const updated = await c.topics.findOneAndUpdate(
      { _id: id, done: false },
      { $set: { done: true, completedAt: now, srs: srsToDoc(initialSrs(now)) } },
      { returnDocument: "after" },
    );
    if (updated) {
      await c.events.insertOne({ _id: randomUUID(), type: "study", topicId: id, day: dayKey(now, timezone), at: now });
      return topicFromDoc(updated);
    }
  } else {
    const updated = await c.topics.findOneAndUpdate(
      { _id: id, done: true },
      { $set: { done: false, completedAt: null, srs: null } },
      { returnDocument: "after" },
    );
    if (updated) {
      await c.events.deleteMany({ topicId: id, type: "study" });
      return topicFromDoc(updated);
    }
  }

  const current = await c.topics.findOne({ _id: id });
  if (!current) throw new Error("That topic no longer exists");
  return topicFromDoc(current);
}

export async function addTopic(sectionId: string, title: string): Promise<Topic> {
  await guardAction();
  const c = await collections();
  const section = await c.sections.findOne({ _id: requiredText(sectionId) });
  if (!section) throw new Error("That section no longer exists");
  const last = await c.topics.find({ sectionId: section._id }).sort({ order: -1 }).limit(1).next();
  const doc = {
    _id: randomUUID(),
    chapterId: section.chapterId,
    sectionId: section._id,
    title: requiredText(title),
    order: (last?.order ?? -1) + 1,
    done: false,
    completedAt: null,
    notes: "",
    srs: null,
    createdAt: new Date(),
  };
  await c.topics.insertOne(doc);
  return topicFromDoc(doc);
}

export async function renameTopic(topicId: string, title: string) {
  await guardAction();
  const c = await collections();
  await c.topics.updateOne({ _id: requiredText(topicId) }, { $set: { title: requiredText(title) } });
  // Old quiz questions were written for the old wording.
  await c.questions.deleteMany({ topicId, seen: false });
}

export async function saveNotes(topicId: string, notes: string) {
  await guardAction();
  const c = await collections();
  await c.topics.updateOne({ _id: requiredText(topicId) }, { $set: { notes: text(notes, 5000) } });
}

export async function deleteTopic(topicId: string) {
  await guardAction();
  const id = requiredText(topicId);
  const c = await collections();
  await Promise.all([
    c.topics.deleteOne({ _id: id }),
    c.questions.deleteMany({ topicId: id }),
    // Past activity stays on the graph; only the link to the topic goes.
  ]);
}

/** Move a topic one place up (-1) or down (+1) within its section. */
export async function moveTopic(topicId: string, direction: -1 | 1) {
  await guardAction();
  const c = await collections();
  const topic = await c.topics.findOne({ _id: requiredText(topicId) });
  if (!topic) return;
  const siblings = await c.topics.find({ sectionId: topic.sectionId }).sort({ order: 1 }).toArray();
  const from = siblings.findIndex((t) => t._id === topic._id);
  const to = from + (direction === -1 ? -1 : 1);
  if (to < 0 || to >= siblings.length) return;
  [siblings[from], siblings[to]] = [siblings[to], siblings[from]];
  await c.topics.bulkWrite(
    siblings.map((t, order) => ({ updateOne: { filter: { _id: t._id }, update: { $set: { order } } } })),
  );
}

// ───────────────────────── Sections and chapters ─────────────────────────

export async function addSection(chapterId: string, title: string): Promise<Section> {
  await guardAction();
  const c = await collections();
  const chapter = await c.chapters.findOne({ _id: requiredText(chapterId) });
  if (!chapter) throw new Error("That chapter no longer exists");
  const last = await c.sections.find({ chapterId: chapter._id }).sort({ order: -1 }).limit(1).next();
  const doc = {
    _id: randomUUID(),
    chapterId: chapter._id,
    title: requiredText(title),
    order: (last?.order ?? -1) + 1,
    resources: [],
    createdAt: new Date(),
  };
  await c.sections.insertOne(doc);
  return { id: doc._id, chapterId: doc.chapterId, title: doc.title, order: doc.order, resources: [] };
}

export async function renameSection(sectionId: string, title: string) {
  await guardAction();
  const c = await collections();
  await c.sections.updateOne({ _id: requiredText(sectionId) }, { $set: { title: requiredText(title) } });
}

export async function deleteSection(sectionId: string) {
  await guardAction();
  const id = requiredText(sectionId);
  const c = await collections();
  const topicIds = (await c.topics.find({ sectionId: id }).project({ _id: 1 }).toArray()).map((t) => t._id as unknown as string);
  await Promise.all([
    c.sections.deleteOne({ _id: id }),
    c.topics.deleteMany({ sectionId: id }),
    c.questions.deleteMany({ topicId: { $in: topicIds } }),
  ]);
}

export async function addChapter(title: string) {
  await guardAction();
  const c = await collections();
  const last = await c.chapters.find().sort({ order: -1 }).limit(1).next();
  const doc = { _id: randomUUID(), title: requiredText(title), order: (last?.order ?? -1) + 1, createdAt: new Date() };
  await c.chapters.insertOne(doc);
  return { id: doc._id, title: doc.title, order: doc.order };
}

export async function renameChapter(chapterId: string, title: string) {
  await guardAction();
  const c = await collections();
  await c.chapters.updateOne({ _id: requiredText(chapterId) }, { $set: { title: requiredText(title) } });
}

export async function deleteChapter(chapterId: string) {
  await guardAction();
  const id = requiredText(chapterId);
  const c = await collections();
  const topicIds = (await c.topics.find({ chapterId: id }).project({ _id: 1 }).toArray()).map((t) => t._id as unknown as string);
  await Promise.all([
    c.chapters.deleteOne({ _id: id }),
    c.sections.deleteMany({ chapterId: id }),
    c.topics.deleteMany({ chapterId: id }),
    c.questions.deleteMany({ topicId: { $in: topicIds } }),
  ]);
}

// ───────────────────────── Resources ─────────────────────────

export async function addResource(sectionId: string, url: string, title: string): Promise<Resource> {
  await guardAction();
  let parsed: URL;
  const raw = requiredText(url, 2000);
  try {
    parsed = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    throw new Error("That doesn't look like a link");
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") throw new Error("Only web links can be saved");
  const resource: Resource = {
    id: randomUUID(),
    url: parsed.toString(),
    title: text(title) || parsed.hostname.replace(/^www\./, ""),
  };
  const c = await collections();
  const result = await c.sections.updateOne({ _id: requiredText(sectionId) }, { $push: { resources: resource } });
  if (result.matchedCount === 0) throw new Error("That section no longer exists");
  return resource;
}

export async function deleteResource(sectionId: string, resourceId: string) {
  await guardAction();
  const c = await collections();
  await c.sections.updateOne({ _id: requiredText(sectionId) }, { $pull: { resources: { id: requiredText(resourceId) } } });
}

// ───────────────────────── Quiz ─────────────────────────

export type QuizSession = { items: QuizItem[]; ai: boolean; notice: string | null };

export async function startQuiz(mode: "due" | "practice"): Promise<QuizSession> {
  await guardAction();
  const now = new Date();
  const [syllabus, settings, c] = await Promise.all([getSyllabus(), getSettings(), collections()]);
  const picked = selectForQuiz(syllabus.topics, now, settings.quizSize, mode === "practice" ? "practice" : "due");
  const sections = new Map(syllabus.sections.map((s) => [s.id, s]));
  const chapters = new Map(syllabus.chapters.map((ch) => [ch.id, ch]));

  const questions = new Map<string, QuizQuestion>();
  let notice: string | null = null;
  const ai = aiEnabled();

  if (ai && picked.length > 0) {
    const ids = picked.map((t) => t.id);
    const existing = await c.questions.find({ topicId: { $in: ids } }).sort({ createdAt: -1 }).toArray();
    for (const q of existing) {
      if (!q.seen && !questions.has(q.topicId)) {
        questions.set(q.topicId, { id: q._id, prompt: q.prompt, options: q.options, correctIndex: q.correctIndex, explanation: q.explanation });
      }
    }

    const requests: QuestionRequest[] = picked
      .filter((t) => !questions.has(t.id))
      .map((t) => ({
        topicId: t.id,
        topic: t.title,
        section: sections.get(t.sectionId)?.title ?? "",
        chapter: chapters.get(t.chapterId)?.title ?? "",
        notes: t.notes,
        learnedDaysAgo: Math.round(daysBetween(t.completedAt, now)),
        timesForgotten: t.srs.lapses,
        previousQuestions: existing.filter((q) => q.topicId === t.id).slice(0, 3).map((q) => q.prompt),
      }));

    if (requests.length > 0) {
      try {
        const generated = await generateQuestions(requests);
        if (generated.length > 0) {
          const docs = generated.map((q) => ({ _id: randomUUID(), ...q, seen: false, createdAt: now }));
          await c.questions.insertMany(docs);
          for (const d of docs) {
            questions.set(d.topicId, { id: d._id, prompt: d.prompt, options: d.options, correctIndex: d.correctIndex, explanation: d.explanation });
          }
        }
        if (generated.length < requests.length) {
          notice = "Some questions couldn't be written, so those topics use recall from memory instead.";
        }
      } catch (error) {
        console.error("Quiz generation failed", error);
        notice = "Questions couldn't be written right now, so this quiz uses recall from memory instead.";
      }
      if (questions.size === 0) {
        notice = "Questions couldn't be written right now, so this quiz uses recall from memory instead.";
      }
    }
  }

  const items: QuizItem[] = picked.map((t) => ({
    topicId: t.id,
    title: t.title,
    sectionTitle: sections.get(t.sectionId)?.title ?? "",
    chapterTitle: chapters.get(t.chapterId)?.title ?? "",
    notes: t.notes,
    resources: sections.get(t.sectionId)?.resources ?? [],
    learnedDaysAgo: Math.round(daysBetween(t.completedAt, now)),
    srs: t.srs,
    question: questions.get(t.id) ?? null,
  }));

  return { items, ai, notice };
}

/** Record a quiz answer and reschedule the topic. 1 = forgot, 2 = hard, 3 = good, 4 = easy. */
export async function answerQuiz(topicId: string, rating: Rating, questionId: string | null): Promise<Srs> {
  await guardAction();
  if (![1, 2, 3, 4].includes(rating)) throw new Error("Unknown rating");
  const id = requiredText(topicId);
  const c = await collections();
  const topic = await c.topics.findOne({ _id: id });
  const current = srsFromDoc(topic?.srs ?? null);
  if (!topic || !current) throw new Error("That topic isn't marked as studied");

  const now = new Date();
  const next = reviewSrs(current, rating, now);
  const { timezone } = await getSettings();
  await Promise.all([
    c.topics.updateOne({ _id: id }, { $set: { srs: srsToDoc(next) } }),
    c.events.insertOne({ _id: randomUUID(), type: "review", topicId: id, day: dayKey(now, timezone), at: now, rating }),
    questionId ? c.questions.updateOne({ _id: questionId, topicId: id }, { $set: { seen: true } }) : null,
  ]);
  return next;
}

// ───────────────────────── Settings and sign-in ─────────────────────────

export async function updateSettings(patch: { dailyGoal?: number; quizSize?: number }) {
  await guardAction();
  const set: Record<string, number> = {};
  if (typeof patch.dailyGoal === "number") set.dailyGoal = Math.min(30, Math.max(1, Math.round(patch.dailyGoal)));
  if (typeof patch.quizSize === "number") set.quizSize = Math.min(30, Math.max(3, Math.round(patch.quizSize)));
  if (Object.keys(set).length === 0) return;
  const c = await collections();
  await c.settings.updateOne({ _id: "main" }, { $set: set }, { upsert: true });
}

export async function signIn(_previous: string | null, formData: FormData): Promise<string | null> {
  if (!passcodeEnabled()) redirect("/");
  const candidate = formData.get("passcode");
  if (typeof candidate !== "string" || !passcodeMatches(candidate)) return "That passcode isn't right.";
  (await cookies()).set(SESSION_COOKIE, sessionToken(candidate), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 180,
    path: "/",
  });
  redirect("/");
}
