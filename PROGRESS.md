# Progress

Update this file at the end of every working session so a fresh Claude Code session can continue.

## Milestones (see SPEC.md for the full list)

- [x] Bootstrap: repo scaffolded, dependencies installed, CI, docs
- [x] M1: chat UI with mock streamed replies
- [x] M2: content files, chunker, index build, search and the three tools
- [x] M3: agent loop and `/api/chat` streaming (live smoke test passed 2026-12-28: cited answer, refusal, contact, injection)
- [x] M4: source chips and tool trace
- [ ] M5: rate limit, daily budget, error states; then remove the production guard in `src/app/api/chat/route.ts`

## Decisions

- Plain Tailwind for M1; shadcn/ui not added.
- Content comes only from the public resume and salmanrahman.com. No phone number.
- Chunking lives in `src/lib/chunk.ts`; `createTools(chunks)` takes chunks as input, so M3 decides how to load `search-index.json`.
- `typecheck` runs `next typegen` first, so it works on a clean checkout.
- UI tests use Testing Library with jsdom.
- Model is `claude-haiku-5-5`, thinking off and low effort, for first-token speed.
- Citations are the API's native `search_result` citations; a chip appears only for a source a tool returned.
- Until M5, `/api/chat` returns 503 in production, so no model call runs without limits.
- `build-index` also runs before `dev`, `test` and `typecheck`, because the route imports the generated index.
- A finished reply with no citations shows the email link (covers refusals and unknown facts).

## Open questions

- How were the 40% latency, 50% ramp-up and ~50% delivery-time figures measured? The content says "not published" until answered.
- Calendar link for the contact tool (none found on the site).
- The form-builder case study does not say how the 40% latency cut was achieved, so the first starter question is answered with "I don't have that in my published work". Add the method to the content or change the question.
