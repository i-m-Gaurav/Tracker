import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";

/** Quiz questions are written by Claude when an API key is configured. */
export const aiEnabled = () => !!process.env.ANTHROPIC_API_KEY;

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
- The explanation says in one to three sentences why the correct option is right and why the most tempting wrong option is wrong. The learner reads it right after answering, so it should teach.

Use the context you are given. The chapter and section tell you the angle the topic was studied from. If the learner's notes are included, prefer questions grounded in what they wrote. If a topic has been forgotten before, ask about its core idea rather than an edge case. Never repeat or lightly rephrase a question listed under previousQuestions; pick a different facet of the topic. Some topics are projects ("Build a ..."); for those, ask about a design decision or a concept the project exercises.

Formatting: plain text. Put code in fenced blocks with a language tag, and short identifiers in single backticks. Keep code under 12 lines. Do not prefix options with letters or numbers.`;

/**
 * Ask Claude for one fresh question per topic. Returns only well-formed
 * questions; callers fall back to self-graded recall for any topic left out.
 */
export async function generateQuestions(requests: QuestionRequest[]): Promise<GeneratedQuestion[]> {
  if (requests.length === 0) return [];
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

  if (response.stop_reason === "refusal" || !response.parsed_output) return [];

  const wanted = new Set(requests.map((r) => r.topicId));
  const seen = new Set<string>();
  const out: GeneratedQuestion[] = [];
  for (const q of response.parsed_output.questions) {
    const valid =
      wanted.has(q.topicId) &&
      !seen.has(q.topicId) &&
      q.prompt.trim().length > 0 &&
      q.options.length === 4 &&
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
