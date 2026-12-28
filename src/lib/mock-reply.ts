export const MOCK_REPLY =
  "This is a placeholder reply. The agent is not connected yet, so no question is being answered from Salman's work.";

/** Stands in for the /api/chat token stream until M3. */
export async function* streamMockReply(delayMs = 30): AsyncGenerator<string> {
  for (const token of MOCK_REPLY.match(/\S+\s*/g) ?? []) {
    await new Promise((resolve) => setTimeout(resolve, delayMs));
    yield token;
  }
}
