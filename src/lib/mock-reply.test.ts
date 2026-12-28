import { describe, expect, it } from "vitest";
import { MOCK_REPLY, streamMockReply } from "./mock-reply";

describe("streamMockReply", () => {
  it("yields the whole reply in several tokens", async () => {
    const tokens: string[] = [];
    for await (const token of streamMockReply(0)) tokens.push(token);
    expect(tokens.length).toBeGreaterThan(3);
    expect(tokens.join("")).toBe(MOCK_REPLY);
  });
});
