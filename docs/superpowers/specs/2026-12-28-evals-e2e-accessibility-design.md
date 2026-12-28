# M6 design: evals, end-to-end tests, accessibility

Approved 2026-12-28. Covers SPEC.md sections 1, 3 (item 8), 4, 9 (privacy note) and 11.

**Evals.** `evals/questions.json` holds 25 questions: 10 in scope, 5 out of scope, 5 unknown facts, 5 injection attempts. `npm run evals` sends them to the real agent and grades the replies with fixed rules (`evals/grade.ts`).

**CI has no API key.** It checks that search finds the expected source for each in-scope question, and that the grading rules work on sample replies.

**End to end.** Playwright drives the production build in Chrome at desktop and mobile sizes, with `/api/chat` mocked, so it needs no key and no Redis.

**Accessibility.** axe scans in light and dark mode, keyboard tests, and one manual Lighthouse mobile run against the SPEC.md targets.

**Starter question.** The 40% latency question becomes an unknown-fact eval, because the content does not say how the cut was made. A question the content answers replaces it.

## Approaches

- **Live evals by command, key-free checks in CI (chosen).** A run costs money, and model answers vary enough to fail unrelated changes.
- **Live evals on every PR.** Catches prompt regressions automatically, at that cost, and needs a key in GitHub.
- **A second model as grader.** Judges nuance better, but costs more and is itself unreliable. Fixed rules cover what SPEC.md asks for.
