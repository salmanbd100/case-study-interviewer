import type Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";
import { MAX_TOOL_ITERATIONS, runAgent, type ModelStream } from "./agent";
import type { Chunk } from "./chunk";
import { createTools } from "./tools";

const tools = createTools([
  {
    id: "form-builder#result", docId: "form-builder", type: "case-study", title: "Form Builder",
    heading: "Result", url: "https://example.com/forms", tags: [], text: "Cut rendering latency by 40%.",
  } satisfies Chunk,
]);

type Turn = { events?: unknown[]; content: unknown[]; stop_reason: string };

/** Stands in for client.messages.stream and records what each call was sent. */
function fakeModel(...turns: Turn[]) {
  const calls: Anthropic.MessageStreamParams[] = [];
  const model = ((params: Anthropic.MessageStreamParams) => {
    calls.push(structuredClone(params));
    const turn = turns[Math.min(calls.length, turns.length) - 1]!;
    return {
      async *[Symbol.asyncIterator]() {
        yield* turn.events ?? [];
      },
      finalMessage: async () => ({
        content: turn.content,
        stop_reason: turn.stop_reason,
        usage: { input_tokens: 100, output_tokens: 10, cache_creation_input_tokens: null, cache_read_input_tokens: 5 },
      }),
    };
  }) as unknown as ModelStream;
  return { model, calls };
}

const text = (value: string) => ({ type: "content_block_delta", delta: { type: "text_delta", text: value } });
const cite = (source: string) => ({
  type: "content_block_delta",
  delta: { type: "citations_delta", citation: { type: "search_result_location", source } },
});
const search: Turn = {
  content: [{ type: "tool_use", id: "t1", name: "search_content", input: { query: "latency" } }],
  stop_reason: "tool_use",
};
const answer = (...events: unknown[]): Turn => ({ events, content: [{ type: "text", text: "ok" }], stop_reason: "end_turn" });

const run = (model: ModelStream) =>
  Array.fromAsync(runAgent({ model, tools, messages: [{ role: "user", content: "How did you cut latency?" }] }));

describe("runAgent", () => {
  it("streams the tool call, its result count, the answer and one citation per source", async () => {
    const { model, calls } = fakeModel(search, answer(text("By 40%."), cite("form-builder#result"), cite("form-builder#result")));

    expect(await run(model)).toEqual([
      { type: "tool_call", id: "t1", name: "search_content", input: { query: "latency" } },
      { type: "tool_result", id: "t1", count: 1, isError: false },
      { type: "token", text: "By 40%." },
      {
        type: "citation", id: "form-builder#result", kind: "case-study",
        title: "Form Builder", heading: "Result", url: "https://example.com/forms",
      },
      { type: "done" },
    ]);
    expect(calls[1]!.messages.at(-1)).toMatchObject({
      role: "user",
      content: [
        {
          type: "tool_result", tool_use_id: "t1",
          content: [{ type: "search_result", source: "form-builder#result", citations: { enabled: true } }],
        },
      ],
    });
  });

  it("ignores citations of sources no tool returned", async () => {
    const { model } = fakeModel(answer(text("Hi"), cite("made-up#source")));
    expect((await run(model)).map((e) => e.type)).toEqual(["token", "done"]);
  });

  it("returns contact details as text", async () => {
    const { model, calls } = fakeModel(
      { content: [{ type: "tool_use", id: "c1", name: "get_contact_options", input: {} }], stop_reason: "tool_use" },
      answer(),
    );
    expect(await run(model)).toContainEqual({ type: "tool_result", id: "c1", count: 1, isError: false });
    expect(JSON.stringify(calls[1]!.messages.at(-1))).toContain("salman.bd100@gmail.com");
  });

  it("marks a failed tool call as an error for the model and the trace", async () => {
    const { model, calls } = fakeModel(
      { content: [{ type: "tool_use", id: "x1", name: "fetch_url", input: {} }], stop_reason: "tool_use" },
      answer(),
    );
    expect(await run(model)).toContainEqual({ type: "tool_result", id: "x1", count: 0, isError: true });
    expect(calls[1]!.messages.at(-1)).toMatchObject({ content: [{ is_error: true }] });
  });

  it(`stops offering tools after ${MAX_TOOL_ITERATIONS} rounds`, async () => {
    const { model, calls } = fakeModel(search);
    const events = await run(model);
    expect(calls).toHaveLength(MAX_TOOL_ITERATIONS + 1);
    expect(calls.at(-1)!.tool_choice).toEqual({ type: "none" });
    expect(events.at(-1)).toEqual({ type: "done" });
  });

  it("caps output at 400 tokens", async () => {
    const { model, calls } = fakeModel(answer());
    await run(model);
    expect(calls[0]!.max_tokens).toBe(400);
  });

  it("reports a refusal as an error and runs no tools", async () => {
    const { model, calls } = fakeModel({ ...search, stop_reason: "refusal" });
    expect((await run(model)).map((e) => e.type)).toEqual(["error"]);
    expect(calls).toHaveLength(1);
  });

  it("reports the tokens of every model call", async () => {
    const { model } = fakeModel(search, answer());
    const used: number[] = [];
    await Array.fromAsync(
      runAgent({ model, tools, messages: [{ role: "user", content: "hi" }], onUsage: (tokens) => used.push(tokens) }),
    );
    expect(used).toEqual([115, 115]);
  });
});
