import type { Chunk } from "./chunk";

/** A source the answer quotes. */
export type Citation = { id: string; kind: Chunk["type"]; title: string; heading: string; url: string };

/** The streaming protocol (SPEC.md section 5). */
export type ChatEvent =
  | { type: "token"; text: string }
  | { type: "tool_call"; id: string; name: string; input: unknown }
  | { type: "tool_result"; id: string; count: number; isError: boolean }
  | ({ type: "citation" } & Citation)
  | { type: "done" }
  | { type: "error"; message: string };

/** Sent as `code` in the JSON body when a request fails before streaming starts. */
export type ErrorCode = "invalid_request" | "rate_limited" | "daily_limit" | "budget_exhausted" | "unavailable";

export const encodeEvent = (event: ChatEvent) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;

/**
 * What remains of the reply so far when the model calls a tool. Text before a search only announces it.
 * Text before a contact lookup is the answer, which the contact details then follow.
 */
export const textBeforeTool = (text: string, tool: string) =>
  tool === "get_contact_options" && text.trim() ? `${text.trimEnd()}\n\n` : "";

export async function* readEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<ChatEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    buffer += decoder.decode(value, { stream: true });
    const frames = buffer.split("\n\n");
    buffer = frames.pop()!;
    for (const frame of frames) {
      const data = frame.split("\n").find((line) => line.startsWith("data: "));
      if (data) yield JSON.parse(data.slice("data: ".length)) as ChatEvent;
    }
  }
}
