import { MAX_TOOL_ITERATIONS } from "./agent";
import type { Store } from "./store";

/** Long enough to settle an answer that runs past midnight. */
const TTL = 2 * 86_400;

/** Worst case for one question without its conversation: prompt, tools, growing tool results and output, over every round. */
const BASE_TOKENS = 20_000;

/** An upper estimate for one question. A token is at least one byte, and every round re-sends the conversation. */
export function estimateTokens(messages: { content: string }[]) {
  const bytes = messages.reduce((sum, { content }) => sum + Buffer.byteLength(content), 0);
  return BASE_TOKENS + bytes * (MAX_TOOL_ITERATIONS + 1);
}

/**
 * Takes tokens from today's (UTC) budget before the model call, or returns null when they do not fit.
 * Unless settled, the reservation stays spent, so a lost answer can only over-count.
 */
export async function reserveTokens(store: Store, tokens: number, cap: number) {
  const key = `budget:${new Date().toISOString().slice(0, 10)}`;
  if ((await store.add(key, tokens, TTL)) > cap) {
    await store.add(key, -tokens, TTL);
    return null;
  }
  return {
    settle: async (used: number) => {
      await store.add(key, used - tokens, TTL);
    },
  };
}
