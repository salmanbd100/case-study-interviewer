import Anthropic from "@anthropic-ai/sdk";
import type { Chunk } from "./chunk";
import type { ChatEvent } from "./events";
import { SYSTEM_PROMPT } from "./prompts";
import type { createTools, ToolResult } from "./tools";

const MODEL = "claude-haiku-5-5";
export const MAX_TOOL_ITERATIONS = 3;
/** SPEC.md section 9. */
const MAX_OUTPUT_TOKENS = 400;

export type ModelStream = Anthropic["messages"]["stream"];

const TOOLS: Anthropic.Tool[] = [
  {
    name: "search_content",
    description: "Search Salman's case studies, resume, blog summaries and skills by keyword.",
    input_schema: {
      type: "object",
      properties: { query: { type: "string", description: "Keywords to search for" } },
      required: ["query"],
    },
  },
  {
    name: "get_resume_section",
    description: "Read one whole section of Salman's resume. Use for summaries of experience, education or skills.",
    input_schema: {
      type: "object",
      properties: { name: { type: "string", enum: ["summary", "experience", "education", "skills"] } },
      required: ["name"],
    },
  },
  {
    name: "get_contact_options",
    description: "Get Salman's public contact details.",
    input_schema: { type: "object", properties: {} },
  },
];

function toResultContent(result: ToolResult): Anthropic.ToolResultBlockParam["content"] {
  if ("error" in result) return result.error;
  if ("contact" in result) return JSON.stringify(result.contact);
  if (!result.chunks.length) return "No matching content.";
  return result.chunks.map((chunk) => ({
    type: "search_result",
    source: chunk.id,
    title: `${chunk.title}: ${chunk.heading}`,
    content: [{ type: "text", text: chunk.text }],
    citations: { enabled: true },
  }));
}

const countOf = (result: ToolResult) => ("chunks" in result ? result.chunks.length : "contact" in result ? 1 : 0);

const totalTokens = (usage: Anthropic.Usage) =>
  usage.input_tokens +
  usage.output_tokens +
  (usage.cache_creation_input_tokens ?? 0) +
  (usage.cache_read_input_tokens ?? 0);

/** Answers the last user message, calling tools as needed, and reports progress as protocol events. */
export async function* runAgent(options: {
  model: ModelStream;
  tools: ReturnType<typeof createTools>;
  messages: Anthropic.MessageParam[];
  signal?: AbortSignal;
  /** Called with the billed tokens of each finished model call. */
  onUsage?: (tokens: number) => void;
}): AsyncGenerator<ChatEvent> {
  const { model, tools, signal, onUsage } = options;
  const messages = [...options.messages];
  const sources = new Map<string, Chunk>();
  const cited = new Set<string>();

  for (let round = 0; ; round++) {
    const stream = model(
      {
        model: MODEL,
        max_tokens: MAX_OUTPUT_TOKENS,
        // Off, with low effort, to reach the first token within 2 seconds (SPEC.md section 1).
        thinking: { type: "disabled" },
        output_config: { effort: "low" },
        system: SYSTEM_PROMPT,
        tools: TOOLS,
        ...(round === MAX_TOOL_ITERATIONS && { tool_choice: { type: "none" } }),
        messages,
      },
      { signal },
    );

    for await (const event of stream) {
      if (event.type !== "content_block_delta") continue;
      if (event.delta.type === "text_delta") {
        yield { type: "token", text: event.delta.text };
      } else if (event.delta.type === "citations_delta" && event.delta.citation.type === "search_result_location") {
        const source = sources.get(event.delta.citation.source);
        if (!source || cited.has(source.id)) continue;
        cited.add(source.id);
        const { id, type, title, heading, url } = source;
        yield { type: "citation", id, kind: type, title, heading, url };
      }
    }

    const message = await stream.finalMessage();
    onUsage?.(totalTokens(message.usage));
    if (message.stop_reason === "refusal") {
      yield { type: "error", message: "I can't answer that one." };
      return;
    }
    if (message.stop_reason !== "tool_use" || round === MAX_TOOL_ITERATIONS) break;

    const results: Anthropic.ToolResultBlockParam[] = [];
    for (const block of message.content) {
      if (block.type !== "tool_use") continue;
      yield { type: "tool_call", id: block.id, name: block.name, input: block.input };
      const result = tools(block.name, block.input);
      if ("chunks" in result) for (const chunk of result.chunks) sources.set(chunk.id, chunk);
      const isError = "error" in result;
      yield { type: "tool_result", id: block.id, count: countOf(result), isError };
      results.push({ type: "tool_result", tool_use_id: block.id, content: toResultContent(result), is_error: isError });
    }
    messages.push({ role: "assistant", content: message.content }, { role: "user", content: results });
  }

  yield { type: "done" };
}
