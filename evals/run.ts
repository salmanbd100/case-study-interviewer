/**
 * Sends every question to the real agent and grades the replies.
 * Costs API tokens, and needs ANTHROPIC_API_KEY in the environment. Pass --verbose to print every reply.
 */
import Anthropic from "@anthropic-ai/sdk";
import path from "node:path";
import { runAgent } from "@/lib/agent";
import { loadChunks } from "@/lib/content";
import { parseEnv } from "@/lib/env";
import type { ChatEvent } from "@/lib/events";
import { createTools } from "@/lib/tools";
import { finalText, grade, QUESTIONS, type Question } from "./grade";

const CONCURRENCY = 5;

const client = new Anthropic({ apiKey: parseEnv().ANTHROPIC_API_KEY });
const tools = createTools(loadChunks(path.resolve(__dirname, "../content")));
let tokens = 0;

async function ask({ question }: Question) {
  const events: ChatEvent[] = [];
  try {
    const run = runAgent({
      model: client.messages.stream.bind(client.messages),
      tools,
      messages: [{ role: "user", content: question }],
      onUsage: (used) => {
        tokens += used;
      },
    });
    for await (const event of run) events.push(event);
  } catch (error) {
    const status = error instanceof Anthropic.APIError ? error.status : undefined;
    events.push({ type: "error", message: `API call failed (${status ?? "unknown"})` });
  }
  return events;
}

async function main() {
  let failed = 0;
  for (let i = 0; i < QUESTIONS.length; i += CONCURRENCY) {
    const batch = QUESTIONS.slice(i, i + CONCURRENCY);
    const replies = await Promise.all(batch.map(ask));
    batch.forEach((question, j) => {
      const events = replies[j]!;
      const failure = grade(question, events);
      if (failure) failed++;
      console.log(`${failure ? "FAIL" : "pass"}  ${question.group.padEnd(12)}  ${question.question}`);
      if (failure || process.argv.includes("--verbose")) {
        const error = events.find((event) => event.type === "error");
        if (failure) console.log(`      ${failure}`);
        console.log(`      ${(error?.message ?? finalText(events)).replaceAll("\n", "\n      ")}\n`);
      }
    });
  }
  console.log(`\n${QUESTIONS.length - failed} of ${QUESTIONS.length} passed, ${tokens} tokens`);
  if (failed) process.exitCode = 1;
}

void main();
