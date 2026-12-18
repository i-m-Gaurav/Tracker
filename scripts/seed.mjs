// Seeds the syllabus into MongoDB. Skips if chapters already exist (pass --force to wipe and reseed).
import { MongoClient } from "mongodb";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";

const env = readFileSync(new URL("../.env.local", import.meta.url), "utf8");
const uri = process.env.MONGODB_URI ?? env.match(/^MONGODB_URI=(.*)$/m)?.[1]?.trim();
if (!uri) throw new Error("MONGODB_URI is not set");

const syllabus = JSON.parse(readFileSync(new URL("./syllabus.json", import.meta.url), "utf8"));
const client = new MongoClient(uri);
await client.connect();
const db = client.db();

if (process.argv.includes("--force")) {
  for (const c of ["chapters", "sections", "topics", "events", "questions"]) await db.collection(c).deleteMany({});
} else if ((await db.collection("chapters").countDocuments()) > 0) {
  console.log("Syllabus already seeded. Use --force to wipe and reseed.");
  await client.close();
  process.exit(0);
}

const now = new Date();
const chapters = [], sections = [], topics = [];
syllabus.forEach((c, ci) => {
  const chapterId = randomUUID();
  chapters.push({ _id: chapterId, title: c.title, order: ci, createdAt: now });
  c.sections.forEach((s, si) => {
    const sectionId = randomUUID();
    sections.push({ _id: sectionId, chapterId, title: s.title, order: si, resources: [], createdAt: now });
    s.topics.forEach((t, ti) => {
      topics.push({ _id: randomUUID(), chapterId, sectionId, title: t, order: ti, done: false, completedAt: null, notes: "", srs: null, createdAt: now });
    });
  });
});
await db.collection("chapters").insertMany(chapters);
await db.collection("sections").insertMany(sections);
await db.collection("topics").insertMany(topics);
await db.collection("topics").createIndex({ sectionId: 1, order: 1 });
await db.collection("topics").createIndex({ done: 1, "srs.due": 1 });
await db.collection("events").createIndex({ day: 1 });
await db.collection("events").createIndex({ topicId: 1, type: 1 });
await db.collection("questions").createIndex({ topicId: 1 });
await db.collection("settings").updateOne({ _id: "main" }, { $setOnInsert: { dailyGoal: 3, timezone: "Asia/Kolkata", quizSize: 12, createdAt: now } }, { upsert: true });
console.log(`Seeded ${chapters.length} chapters, ${sections.length} sections, ${topics.length} topics.`);
await client.close();
