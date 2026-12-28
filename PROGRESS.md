# Progress

Update this file at the end of every working session so a fresh Claude Code session can continue.

## Milestones (see SPEC.md for the full list)

- [x] Bootstrap: repo scaffolded, dependencies installed, CI, docs
- [x] M1: chat UI with mock streamed replies
- [x] M2: content files, chunker, index build, search and the three tools
- [ ] M3: agent loop and `/api/chat` streaming; replace `src/lib/mock-reply.ts`

## Decisions

- Plain Tailwind for M1; shadcn/ui not added.
- Content comes only from the public resume and salmanrahman.com. No phone number.
- Chunking lives in `src/lib/chunk.ts`; `createTools(chunks)` takes chunks as input, so M3 decides how to load `search-index.json`.
- `typecheck` runs `next typegen` first, so it works on a clean checkout.
- UI tests use Testing Library with jsdom.

## Open questions

- How were the 40% latency, 50% ramp-up and ~50% delivery-time figures measured? The content says "not published" until answered.
- Calendar link for the contact tool (none found on the site).
