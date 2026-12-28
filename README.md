# Case Study Interviewer

An AI agent for my portfolio. Recruiters and founders ask questions about my work and get short answers grounded in my published case studies, with source citations and a visible tool trace.

> Status: M1 to M6 done, not deployed yet. Feature work is tracked in [PROGRESS.md](./PROGRESS.md). Full requirements are in [SPEC.md](./SPEC.md).

## Stack
Next.js (App Router) - TypeScript - Tailwind CSS - Anthropic SDK (tool use) - MiniSearch - Zod - Vitest

## Getting started
```bash
npm install
cp .env.example .env.local      # add your ANTHROPIC_API_KEY
npm run build-index             # index content/*.md
npm run dev                     # http://localhost:3000
```

## Scripts
| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server |
| `npm test` | Run unit tests |
| `npm run typecheck` | TypeScript check |
| `npm run lint` | ESLint |
| `npm run e2e` | Build, then run the Playwright tests in Chrome |
| `npm run evals` | Grade 25 questions against the real model (costs tokens) |
| `npm run build-index` | Build the search index from `content/` |
| `npm run build` | Production build (builds the index first) |

## Working with Claude Code
`CLAUDE.md` holds project rules and `SPEC.md` the requirements. Start with `claude`, then: *"Read SPEC.md and implement M1 only. Add tests and stop."*

## Cost and safety
Per-IP rate limits and a global daily token budget sit in front of every model call. The API refuses requests from other sites, and the page sends a Content Security Policy. No messages are stored.

## Deploying to Vercel
1. Import the repo into Vercel.
2. Add an Upstash Redis database from the Vercel Marketplace. It sets `KV_REST_API_URL` and `KV_REST_API_TOKEN`, which the app reads. Without Redis the chat returns 503.
3. Set `ANTHROPIC_API_KEY`. Optional, with defaults: `DAILY_TOKEN_BUDGET` (300000), `RATE_LIMIT_PER_MIN` (10), `RATE_LIMIT_PER_DAY` (20).
4. Set a monthly spend limit in the Anthropic console.
5. Deploy, then ask one question and check that the answer has a source chip.
6. Add `ask.salmanrahman.com` under the project's domains and create the DNS record Vercel shows.
7. Link to it from the portfolio.

## License
MIT
