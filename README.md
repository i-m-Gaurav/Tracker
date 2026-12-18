# AI full stack tracker

A personal study tracker for the road from full-stack developer to AI full-stack engineer: a chapter-by-chapter syllabus, a streak and activity graph, and spaced-repetition quizzes that keep studied topics from fading.

## Run it

```bash
npm install
cp .env.example .env.local   # then fill in MONGODB_URI
npm run seed                 # loads the syllabus into an empty database
npm run dev
```

## Environment variables

| Name | Required | What it does |
| --- | --- | --- |
| `MONGODB_URI` | yes | MongoDB connection string, including the database name. |
| `GROQ_API_KEY` | no | Quiz questions written by a model on Groq's free tier (default `openai/gpt-oss-120b`, override with `GROQ_MODEL`). |
| `OPENROUTER_API_KEY` | no | Quiz questions from OpenRouter (default `openrouter/free`, which picks an available free model; override with `OPENROUTER_MODEL`). |
| `ANTHROPIC_API_KEY` | no | Quiz questions written by Claude. |
| `APP_PASSCODE` | no | Makes the site private behind a passcode. |

Question writers are tried in the order Groq, OpenRouter, Claude; if one fails or is rate limited the next takes over. With no key set, quizzes ask you to recall each topic and grade yourself.

Set the same variables wherever the app is hosted.

## How the quiz decides what to ask

- Ticking a topic as studied schedules its first quiz for the next day.
- Each answer updates the topic's memory strength using the FSRS-4.5 model (`src/lib/srs.ts`). A topic is due when the chance of recalling it is predicted to drop to 90%. Typical gaps after correct answers: 1 day, 4 days, 2 weeks, 7 weeks, then capped at 6 months.
- A wrong answer brings the topic back the next day. Three misses flags it for re-study.
- When more topics are due than fit in one quiz, they are dealt round-robin across three age groups (studied this week, this month, earlier), weakest first within each, so new topics can't crowd out old ones (`src/lib/quiz-select.ts`).

## Layout

- `src/app` — pages (`/`, `/syllabus`, `/quiz`, `/login`) and server actions.
- `src/components` — client components.
- `src/lib` — database access, memory model, quiz selection, stats.
- `scripts/seed.mjs` — one-off syllabus import from `scripts/syllabus.json`.
