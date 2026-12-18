import "server-only";
import { MongoClient, type Db } from "mongodb";

// One client per server instance, reused across requests and hot reloads.
const globalForMongo = globalThis as unknown as { mongoClient?: Promise<MongoClient> };

export async function getDb(): Promise<Db> {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is not set. Add it to .env.local and to your hosting provider's environment variables.");
  globalForMongo.mongoClient ??= new MongoClient(uri, { serverSelectionTimeoutMS: 10_000 }).connect();
  try {
    return (await globalForMongo.mongoClient).db();
  } catch (error) {
    globalForMongo.mongoClient = undefined;
    throw error;
  }
}

export type ChapterDoc = { _id: string; title: string; order: number; createdAt: Date };
export type ResourceDoc = { id: string; title: string; url: string };
export type SectionDoc = { _id: string; chapterId: string; title: string; order: number; resources: ResourceDoc[]; createdAt: Date };
export type SrsDoc = { stability: number; difficulty: number; due: Date; lastReview: Date; reps: number; lapses: number };
export type TopicDoc = {
  _id: string;
  chapterId: string;
  sectionId: string;
  title: string;
  order: number;
  done: boolean;
  completedAt: Date | null;
  notes: string;
  srs: SrsDoc | null;
  createdAt: Date;
};
export type EventDoc = {
  _id: string;
  type: "study" | "review";
  topicId: string;
  day: string;
  at: Date;
  rating?: number;
};
export type QuestionDoc = {
  _id: string;
  topicId: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  seen: boolean;
  createdAt: Date;
};
export type SettingsDoc = { _id: string; dailyGoal: number; timezone: string; quizSize: number };

export async function collections() {
  const db = await getDb();
  return {
    chapters: db.collection<ChapterDoc>("chapters"),
    sections: db.collection<SectionDoc>("sections"),
    topics: db.collection<TopicDoc>("topics"),
    events: db.collection<EventDoc>("events"),
    questions: db.collection<QuestionDoc>("questions"),
    settings: db.collection<SettingsDoc>("settings"),
  };
}
