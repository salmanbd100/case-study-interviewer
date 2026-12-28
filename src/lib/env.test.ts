import { describe, expect, it } from "vitest";
import { parseEnv } from "./env";

describe("parseEnv", () => {
  it("applies defaults", () => {
    const env = parseEnv({ ANTHROPIC_API_KEY: "test" });
    expect(env.DAILY_TOKEN_BUDGET).toBe(300_000);
    expect(env.RATE_LIMIT_PER_MIN).toBe(10);
  });

  it("rejects a missing API key", () => {
    expect(() => parseEnv({})).toThrow();
  });

  it("coerces numeric strings", () => {
    expect(parseEnv({ ANTHROPIC_API_KEY: "k", DAILY_TOKEN_BUDGET: "1000" }).DAILY_TOKEN_BUDGET).toBe(1000);
  });
});
