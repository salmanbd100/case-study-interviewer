import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import index from "@/generated/search-index.json";
import { runAgent } from "@/lib/agent";
import type { Chunk } from "@/lib/chunk";
import { parseEnv } from "@/lib/env";
import { encodeEvent } from "@/lib/events";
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

const fail = (status: number, error: string) => Response.json({ error }, { status });

export async function POST(request: Request) {
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail(400, "Invalid request");

  // No model call may run without the rate limit and daily budget (CLAUDE.md). Remove this in M5.
  if (process.env.NODE_ENV === "production") return fail(503, "The agent is not available yet");

  let client: Anthropic;
  try {
    client = new Anthropic({ apiKey: parseEnv().ANTHROPIC_API_KEY });
  } catch (error) {
    // Variable names only, never values.
    const invalid = error instanceof z.ZodError ? error.issues.map((issue) => issue.path.join(".")).join(", ") : "";
    console.error("Chat is not configured. Check these environment variables:", invalid);
    return fail(503, "The agent is not available");
  }

  const events = runAgent({
    model: client.messages.stream.bind(client.messages),
    tools,
    messages: parsed.data.messages,
    signal: request.signal,
  });
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const next = await events.next();
        if (next.done) controller.close();
        else controller.enqueue(encoder.encode(encodeEvent(next.value)));
      } catch (error) {
        // Status only: messages and keys must never reach the logs.
        console.error("Chat failed", error instanceof Anthropic.APIError ? error.status : "unknown");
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
