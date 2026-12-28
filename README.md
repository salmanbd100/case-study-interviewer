# Case Study Interviewer

An AI agent for my portfolio. Recruiters and founders ask questions about my work and get short answers grounded in my published case studies, with source citations and a visible tool trace.

> Status: M1 and M2 done; the chat shows placeholder replies until M3. Feature work is tracked in [PROGRESS.md](./PROGRESS.md). Full requirements are in [SPEC.md](./SPEC.md).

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
| `npm run build-index` | Build the search index from `content/` |
| `npm run build` | Production build (builds the index first) |

## Working with Claude Code
`CLAUDE.md` holds project rules and `SPEC.md` the requirements. Start with `claude`, then: *"Read SPEC.md and implement M1 only. Add tests and stop."*

## Cost and safety
Per-IP rate limits and a global daily token budget are required before launch (SPEC.md section 9). No messages are stored.

## License
MIT
