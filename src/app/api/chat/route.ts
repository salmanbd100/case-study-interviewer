import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import index from "@/generated/search-index.json";
import { runAgent } from "@/lib/agent";
import { estimateTokens, reserveTokens } from "@/lib/budget";
import type { Chunk } from "@/lib/chunk";
import { parseEnv, type Env } from "@/lib/env";
import { encodeEvent, type ErrorCode } from "@/lib/events";
import { checkRateLimit, clientId } from "@/lib/ratelimit";
import { createMemoryStore, createRedisStore, type Store } from "@/lib/store";
import { createTools } from "@/lib/tools";

/** SPEC.md section 8. */
const body = z.object({
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().min(1).max(500) }))
    .min(1)
    .max(10)
    .refine((messages) => messages.at(-1)?.role === "user"),
});

const tools = createTools(index as Chunk[]);

let store: Store | undefined;
const getStore = ({ redis }: Env) => (store ??= redis ? createRedisStore(redis) : createMemoryStore());

const fail = (status: number, code: ErrorCode, error: string) => Response.json({ error, code }, { status });

/**
 * CORS only stops other sites from reading a reply, not from spending the token budget on one.
 * Clients that are not browsers send no Sec-Fetch-Site header, and the limits below cover them.
 */
function fromAnotherSite(headers: Headers) {
  const site = headers.get("sec-fetch-site");
  return site !== null && site !== "same-origin";
}

export async function POST(request: Request) {
  if (fromAnotherSite(request.headers)) return fail(403, "invalid_request", "Cross-origin requests are not allowed");

  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail(400, "invalid_request", "Invalid request");

  let env: Env;
  try {
    env = parseEnv();
  } catch (error) {
    // Variable names only, never values.
    const invalid = error instanceof z.ZodError ? error.issues.map((issue) => issue.path.join(".")).join(", ") : "";
    console.error("Chat is not configured. Check these environment variables:", invalid);
    return fail(503, "unavailable", "The agent is not available");
  }

  // No model call may run without passing both limits (CLAUDE.md), so a store failure rejects the request.
  let reservation: Awaited<ReturnType<typeof reserveTokens>>;
  try {
    const counters = getStore(env);
    const limited = await checkRateLimit(counters, clientId(request.headers, env.redis?.token ?? "local"), {
      perMinute: env.RATE_LIMIT_PER_MIN,
      perDay: env.RATE_LIMIT_PER_DAY,
    });
    if (limited === "minute") return fail(429, "rate_limited", "Too many requests");
    if (limited === "day") return fail(429, "daily_limit", "Daily question limit reached");

    reservation = await reserveTokens(counters, estimateTokens(parsed.data.messages), env.DAILY_TOKEN_BUDGET);
  } catch {
    console.error("Chat limits are unavailable");
    return fail(503, "unavailable", "The agent is not available");
  }
  if (!reservation) return fail(503, "budget_exhausted", "Daily limit reached");

  const { settle } = reservation;
  let used = 0;
  // The answer is already sent, so a failure here only leaves the reservation spent.
  const settleUsed = () => settle(used).catch(() => console.error("Could not settle the token budget"));

  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });

  const events = runAgent({
    model: client.messages.stream.bind(client.messages),
    tools,
    messages: parsed.data.messages,
    signal: request.signal,
    onUsage: (tokens) => {
      used += tokens;
    },
  });
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const next = await events.next();
        if (next.done) {
          await settleUsed();
          controller.close();
        } else controller.enqueue(encoder.encode(encodeEvent(next.value)));
      } catch (error) {
        const status = error instanceof Anthropic.APIError ? error.status : undefined;
        // Status only: messages and keys must never reach the logs.
        console.error("Chat failed", status ?? "unknown");
        // A status means the API rejected the call before answering. Otherwise its usage is unknown and stays reserved.
        if (status) await settleUsed();
        controller.enqueue(encoder.encode(encodeEvent({ type: "error", message: "Something went wrong." })));
        controller.close();
      }
    },
    async cancel() {
      await events.return(undefined);
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-store" },
  });
}
