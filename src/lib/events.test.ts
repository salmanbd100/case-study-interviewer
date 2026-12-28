import { describe, expect, it } from "vitest";
import { encodeEvent, readEvents, type ChatEvent } from "./events";

const streamOf = (...parts: string[]) =>
  new ReadableStream<Uint8Array>({
    start(controller) {
      const bytes = new TextEncoder();
      for (const part of parts) controller.enqueue(bytes.encode(part));
      controller.close();
    },
  });

describe("SSE events", () => {
  it("round-trips events split across network chunks", async () => {
    const events: ChatEvent[] = [{ type: "token", text: "Hi\n\nthere" }, { type: "done" }];
    const wire = events.map(encodeEvent).join("");
    const read = await Array.fromAsync(readEvents(streamOf(wire.slice(0, 11), wire.slice(11))));
    expect(read).toEqual(events);
  });

  it("uses the event type as the SSE event name", () => {
    expect(encodeEvent({ type: "done" })).toBe('event: done\ndata: {"type":"done"}\n\n');
  });
});
