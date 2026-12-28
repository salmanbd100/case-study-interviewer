import type { Message } from "@/components/MessageList";

/** The last turns that fit the API limits (SPEC.md section 8), starting with a user message. */
export function toHistory(messages: Message[], question: string) {
  const turns = messages
    .filter((m) => m.content && !m.error)
    .map(({ role, content }) => ({ role, content: content.slice(0, 500) }))
    .slice(-9);
  while (turns[0]?.role === "assistant") turns.shift();
  return [...turns, { role: "user" as const, content: question }];
}
