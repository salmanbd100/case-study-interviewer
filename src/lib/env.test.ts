import { describe, expect, it } from "vitest";
import { parseEnv } from "./env";

describe("parseEnv", () => {
  it("applies defaults", () => {
    const env = parseEnv({ ANTHROPIC_API_KEY: "test" });
    expect(env.DAILY_TOKEN_BUDGET).toBe(300_000);
    expect(env.RATE_LIMIT_PER_MIN).toBe(10);
    expect(env.RATE_LIMIT_PER_DAY).toBe(20);
    expect(env.redis).toBeUndefined();
  });

  it("rejects a missing API key", () => {
    expect(() => parseEnv({})).toThrow();
  });

  it("coerces numeric strings", () => {
    expect(parseEnv({ ANTHROPIC_API_KEY: "k", DAILY_TOKEN_BUDGET: "1000" }).DAILY_TOKEN_BUDGET).toBe(1000);
  });

  it("reads Redis from either set of names", () => {
    const redis = { url: "https://redis.test", token: "t" };
    expect(
      parseEnv({ ANTHROPIC_API_KEY: "k", UPSTASH_REDIS_REST_URL: redis.url, UPSTASH_REDIS_REST_TOKEN: "t" }).redis,
    ).toEqual(redis);
    // The Vercel Marketplace integration sets these names.
    expect(parseEnv({ ANTHROPIC_API_KEY: "k", KV_REST_API_URL: redis.url, KV_REST_API_TOKEN: "t" }).redis).toEqual(redis);
  });

  it("requires Redis in production", () => {
    const env = { ANTHROPIC_API_KEY: "k", NODE_ENV: "production" };
    expect(() => parseEnv(env)).toThrow(/UPSTASH_REDIS_REST_URL/);
    expect(() => parseEnv({ ...env, UPSTASH_REDIS_REST_URL: "https://redis.test" })).toThrow(/UPSTASH_REDIS_REST_TOKEN/);
  });

  it("treats blank Redis variables as unset", () => {
    expect(parseEnv({ ANTHROPIC_API_KEY: "k", UPSTASH_REDIS_REST_URL: "", UPSTASH_REDIS_REST_TOKEN: "" }).redis).toBeUndefined();
  });
});
