import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";

type RawQuiz = { questions: unknown[] };
type Provider = { name: string; run: (requests: QuestionRequest[]) => Promise<RawQuiz> };

/**
 * Question writers, in the order they are tried. Each is on only when its API
 * key is set, so the free ones (Groq, OpenRouter) go first and a later one
 * takes over if an earlier one fails or is rate limited.
 */
function providers(): Provider[] {
  const list: Provider[] = [];
  const groq = process.env.GROQ_API_KEY;
  if (groq) {
    list.push({
      name: "Groq",
      run: (r) => openAiCompatible({ url: "https://api.groq.com/openai/v1/chat/completions", apiKey: groq, model: process.env.GROQ_MODEL || "openai/gpt-oss-120b", timeoutMs: 30_000 }, r),
    });
  }
  const openrouter = process.env.OPENROUTER_API_KEY;
  if (openrouter) {
    list.push({
      name: "OpenRouter",
      // "openrouter/free" routes to whichever free model is currently available. Free
      // models are slow, so the quiz is split into small requests that run side by side.
      run: (r) =>
        inChunks(r, 4, (chunk) =>
          openAiCompatible({ url: "https://openrouter.ai/api/v1/chat/completions", apiKey: openrouter, model: process.env.OPENROUTER_MODEL || "openrouter/free", timeoutMs: 80_000 }, chunk),
        ),
    });
  }
  if (process.env.ANTHROPIC_API_KEY) list.push({ name: "Claude", run: claude });
  return list;
}

/** Quiz questions are written by a model when at least one API key is configured. */
export const aiEnabled = () => providers().length > 0;

export type QuestionRequest = {
  topicId: string;
  topic: string;
  section: string;
  chapter: string;
  notes: string;
  learnedDaysAgo: number;
  timesForgotten: number;
  previousQuestions: string[];
};

export type GeneratedQuestion = {
  topicId: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
};

const QuizSchema = z.object({
  questions: z.array(
    z.object({
      topicId: z.string(),
      prompt: z.string(),
      options: z.array(z.string()),
      correctIndex: z.number(),
      explanation: z.string(),
    }),
  ),
});

const SYSTEM = `You write multiple-choice quiz questions for one learner: a working full-stack developer (JavaScript/TypeScript, React, Node) who is studying to become an AI full-stack engineer. The questions feed a spaced-repetition system, so each one decides whether a topic the learner has already studied is still remembered. A question that can be answered by guessing, or that tests trivia nobody needs, corrupts the schedule.

For every topic in the request, write exactly one question and return it with that topic's topicId.

What makes a question useful here:
- It tests whether the learner understands and can apply the idea: predict what a piece of code does, pick the right tool for a scenario, spot the bug, explain why something behaves the way it does. Avoid "which of these is the definition of X" unless the definition itself is the thing worth remembering.
- It can be answered from memory in under a minute, with no need to run code.
- It has exactly four options and one of them is unambiguously correct. The three wrong options are the mistakes a half-remembering learner would actually make, and all four are similar in length and style so the correct one does not stand out.
- The explanation says in one to three sentences why the correct option is right and why the most tempting wrong option is wrong. The learner reads it right after answering, so it should teach. The options are shown to the learner in a shuffled order, so the explanation must never refer to an option by position or letter ("the first option", "option B"); name it by what it says.

Use the context you are given. The chapter and section tell you the angle the topic was studied from. If the learner's notes are included, prefer questions grounded in what they wrote. If a topic has been forgotten before, ask about its core idea rather than an edge case. Never repeat or lightly rephrase a question listed under previousQuestions; pick a different facet of the topic. Some topics are projects ("Build a ..."); for those, ask about a design decision or a concept the project exercises.

Formatting: plain text. Put code in fenced blocks with a language tag, and short identifiers in single backticks. Keep code under 12 lines. Do not prefix options with letters or numbers.`;

const JSON_SHAPE = `Reply with one JSON object and nothing else, in exactly this shape:
{"questions":[{"topicId":"<topicId from the request>","prompt":"<question>","options":["<a>","<b>","<c>","<d>"],"correctIndex":<0-3, position of the correct option>,"explanation":"<why>"}]}`;

/** Groq and OpenRouter both speak the OpenAI chat-completions format. */
async function openAiCompatible(
  { url, apiKey, model, timeoutMs }: { url: string; apiKey: string; model: string; timeoutMs: number },
  requests: QuestionRequest[],
): Promise<RawQuiz> {
  const response = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: `${SYSTEM}\n\n${JSON_SHAPE}` },
        { role: "user", content: JSON.stringify({ topics: requests }, null, 2) },
      ],
      response_format: { type: "json_object" },
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`${response.status} ${(await response.text()).slice(0, 300)}`);
  const body = (await response.json()) as { choices?: { message?: { content?: string } }[] };
  const content = body.choices?.[0]?.message?.content ?? "";
  // Some models wrap JSON in a code fence despite being told not to.
  const parsed: unknown = JSON.parse(content.replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, ""));
  const questions = (parsed as { questions?: unknown })?.questions;
  return { questions: Array.isArray(questions) ? questions : [] };
}

/** Run a provider over small groups of topics at once; keep whatever groups succeed. */
async function inChunks(requests: QuestionRequest[], size: number, run: (chunk: QuestionRequest[]) => Promise<RawQuiz>): Promise<RawQuiz> {
  const chunks: QuestionRequest[][] = [];
  for (let i = 0; i < requests.length; i += size) chunks.push(requests.slice(i, i + size));
  const settled = await Promise.allSettled(chunks.map(run));
  const questions = settled.flatMap((r) => (r.status === "fulfilled" ? r.value.questions : []));
  const failure = settled.find((r) => r.status === "rejected");
  if (questions.length === 0 && failure) throw failure.reason;
  return { questions };
}

async function claude(requests: QuestionRequest[]): Promise<RawQuiz> {
  const client = new Anthropic();
  const response = await client.beta.messages.parse({
    model: "claude-opus-5-5",
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    // If a safety classifier declines the request, retry it on Anthropic's recommended fallback model.
    fallbacks: "default",
    output_config: { effort: "low", format: betaZodOutputFormat(QuizSchema) },
    system: SYSTEM,
    messages: [{ role: "user", content: JSON.stringify({ topics: requests }, null, 2) }],
  });
  if (response.stop_reason === "refusal") throw new Error("Request was declined");
  return { questions: response.parsed_output?.questions ?? [] };
}

/**
 * Get one fresh question per topic. Providers are tried in order; each one is
 * only asked for the topics the earlier ones didn't deliver. Returns only
 * well-formed questions; callers fall back to self-graded recall for the rest.
 */
export async function generateQuestions(requests: QuestionRequest[]): Promise<GeneratedQuestion[]> {
  const out: GeneratedQuestion[] = [];
  let remaining = requests;
  for (const provider of providers()) {
    if (remaining.length === 0) break;
    try {
      const questions = validate(await provider.run(remaining), remaining);
      out.push(...questions);
      const done = new Set(questions.map((q) => q.topicId));
      remaining = remaining.filter((r) => !done.has(r.topicId));
      if (remaining.length > 0) console.error(`Quiz generation: ${provider.name} left ${remaining.length} topics without a question`);
    } catch (error) {
      console.error(`Quiz generation: ${provider.name} failed`, error);
    }
  }
  return out;
}

const QuestionSchema = QuizSchema.shape.questions.element;

function validate(raw: RawQuiz, requests: QuestionRequest[]): GeneratedQuestion[] {
  const wanted = new Set(requests.map((r) => r.topicId));
  const seen = new Set<string>();
  const out: GeneratedQuestion[] = [];
  for (const candidate of raw.questions) {
    // Checked one by one, so a single malformed question doesn't sink the rest.
    const parsed = QuestionSchema.safeParse(candidate);
    if (!parsed.success) continue;
    const q = parsed.data;
    const valid =
      wanted.has(q.topicId) &&
      !seen.has(q.topicId) &&
      q.prompt.trim().length > 0 &&
      q.options.length === 4 &&
      q.options.every((o) => o.trim().length > 0) &&
      Number.isInteger(q.correctIndex) &&
      q.correctIndex >= 0 &&
      q.correctIndex < 4;
    if (!valid) continue;
    seen.add(q.topicId);
    out.push(shuffleOptions(q));
  }
  return out;
}

/** Models favour some answer positions; shuffling removes that tell. */
function shuffleOptions(q: GeneratedQuestion): GeneratedQuestion {
  const order = [0, 1, 2, 3];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return { ...q, options: order.map((i) => q.options[i]), correctIndex: order.indexOf(q.correctIndex) };
}
