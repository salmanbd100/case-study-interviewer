# M5 design: rate limit, daily budget, error states

Approved 2026-12-28. Covers SPEC.md sections 4, 8 and 9.

**Why.** The chat endpoint is public and every question costs money, so no model call may run without a limit in front of it. Once this ships, the production 503 guard goes.

**Order of checks.** Validate the request, load the config, check the IP limits, reserve budget, call the model.

**Limits.** 10 questions a minute and 20 a day per IP. SPEC.md said 60 a day, but at an estimated 4-5k tokens a question one visitor could have used most of the 300k daily budget.

**Budget.** Each question reserves its estimated worst case before the model call: 20k tokens plus the conversation, which is re-sent on every round. The difference is settled when the answer finishes. A dropped connection or a stream that breaks part-way keeps its reservation, because the real usage is unknown. A request the API rejects is refunded. The last part of each day's budget may go unused.

**Failure.** If Redis is down or not configured, production returns 503 and makes no model call. Development uses in-memory counters.

**Privacy.** IPs are stored only as keyed hashes, expiring within a day. IPv6 is limited per /64, since one visitor usually holds a whole /64.

**UI.** Per-minute limit: message, input stays open. Per-IP daily limit and exhausted budget: message, email link, input disabled.

## Approaches

- **Upstash Redis with plain counters (chosen).** Atomic increments, one mechanism for limits and budget.
- **`@upstash/ratelimit`.** Allows requests through when Redis times out, and does not cover the budget.
- **Cloudflare KV.** No atomic increment, so concurrent requests could pass the cap.

**Not included.** Security headers, CORS, Turnstile.
