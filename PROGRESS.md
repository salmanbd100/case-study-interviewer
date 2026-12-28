# Progress

Update this file at the end of every working session so a fresh Claude Code session can continue.

## Milestones (see SPEC.md for the full list)

- [x] Bootstrap: repo scaffolded, dependencies installed, CI, docs
- [x] M1: chat UI with mock streamed replies
- [x] M2: content files, chunker, index build, search and the three tools
- [x] M3: agent loop and `/api/chat` streaming (live smoke test passed 2026-12-28: cited answer, refusal, contact, injection)
- [x] M4: source chips and tool trace
- [x] M5: rate limit, daily budget, error states; production guard removed
- [x] M6: evals, Playwright, accessibility pass (live evals on 2026-12-28: 25 of 25, about 81k tokens; 25 of 25 again after the repeat check and prompt changes, run by Salman)
- [ ] M7: deploy, subdomain, link from portfolio (security headers and origin check done; steps are in README.md)

## Decisions

- Plain Tailwind for M1; shadcn/ui not added.
- Content comes only from the public resume and salmanrahman.com. No phone number.
- Chunking lives in `src/lib/chunk.ts`; `createTools(chunks)` takes chunks as input, so M3 decides how to load `search-index.json`.
- `typecheck` runs `next typegen` first, so it works on a clean checkout.
- UI tests use Testing Library with jsdom.
- Model is `claude-haiku-5-5`, thinking off and low effort, for first-token speed.
- Citations are the API's native `search_result` citations; a chip appears only for a source a tool returned.
- Limits use Upstash Redis counters (`src/lib/store.ts`): 10 questions a minute and 20 a day per hashed IP. Development uses in-memory counters. Without Redis, production returns 503. Design: `docs/superpowers/specs/2026-12-28-limits-and-budget-design.md`.
- Each question reserves 20k tokens plus its conversation before the model call, then settles to real usage. A broken or abandoned stream keeps its reservation.
- `build-index` also runs before `dev`, `test` and `typecheck`, because the route imports the generated index.
- A finished reply with no citations shows the email link (covers refusals and unknown facts).
- Live evals run by command only, because they cost money and answers vary. CI has no API key: it checks search and the grading rules. Design: `docs/superpowers/specs/2026-12-28-evals-e2e-accessibility-design.md`.
- `npm run evals` takes `ANTHROPIC_API_KEY` from the environment and does not load env files itself.
- Playwright uses the installed Chrome and mocks `/api/chat`.
- Lighthouse mobile on 2026-12-28: performance 100, accessibility 100 (local production build).
- The UI drops text written before a search, but keeps text written before a contact lookup, because that text is the answer.
- Security headers are set in `next.config.ts`. The CSP allows inline scripts, because nonces would stop the page being static.
- `/api/chat` sends no CORS headers and refuses browser requests from other origins with 403. An embed widget (stretch) would need an allowlist.
- The eval grader fails any reply that repeats a six-word phrase, and the prompt tells the agent to state each fact once.
- Search indexes case studies under "project" too, and returns up to 10 sections so that a project search shows every case study.
- All six improvement figures (40%, 50%, ~50%, 20%, 35%, 25%) are estimates, confirmed by Salman on 2026-12-28. The content labels each one, and the prompt tells the agent to say so. Live evals not re-run since this change.

## Open questions

- Calendar link for the contact tool (none found on the site).
- The form-builder case study does not say how the 40% latency cut was achieved, so that question is now an unknown-fact eval, not a starter question. If the method is added to the content, move it to the in-scope group.

## Before deploying

- Create the Upstash Redis database and set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` (the Vercel integration's `KV_REST_API_*` names also work). Not yet tested against a real database.
- Add those two and `RATE_LIMIT_PER_DAY` to `.env.example`.
