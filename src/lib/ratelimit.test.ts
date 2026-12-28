import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { checkRateLimit, clientId } from "./ratelimit";
import { createMemoryStore } from "./store";

const limits = { perMinute: 10, perDay: 20 };

describe("checkRateLimit", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  const hit = async (store: ReturnType<typeof createMemoryStore>, id: string, times: number) => {
    const results = [];
    for (let i = 0; i < times; i++) results.push(await checkRateLimit(store, id, limits));
    return results;
  };

  it("blocks the 11th request in a minute, per visitor", async () => {
    const store = createMemoryStore();
    expect(await hit(store, "a", 11)).toEqual([...Array(10).fill("ok"), "minute"]);
    expect(await hit(store, "b", 1)).toEqual(["ok"]);
    vi.advanceTimersByTime(60_000);
    expect(await hit(store, "a", 1)).toEqual(["ok"]);
  });

  it("blocks the 21st answered request in a day", async () => {
    const store = createMemoryStore();
    await hit(store, "a", 15); // 5 blocked, which do not use up the daily limit
    vi.advanceTimersByTime(60_000);
    await hit(store, "a", 10);
    vi.advanceTimersByTime(60_000);
    expect(await hit(store, "a", 1)).toEqual(["day"]);
    vi.advanceTimersByTime(86_400_000);
    expect(await hit(store, "a", 1)).toEqual(["ok"]);
  });
});

describe("clientId", () => {
  const id = (forwarded?: string) =>
    clientId(new Headers(forwarded ? { "x-forwarded-for": forwarded } : {}), "secret");

  it("does not contain the IP", () => {
    expect(id("203.0.113.7")).not.toContain("203.0.113.7");
    expect(id("203.0.113.7")).not.toBe(clientId(new Headers({ "x-forwarded-for": "203.0.113.7" }), "other"));
  });

  it("uses the first forwarded address", () => {
    expect(id("203.0.113.7, 10.0.0.1")).toBe(id("203.0.113.7"));
    expect(id("203.0.113.7")).not.toBe(id("203.0.113.8"));
  });

  it("treats an IPv6 /64 as one visitor", () => {
    expect(id("2001:db8:1:2:aaaa::1")).toBe(id("2001:0db8:1:2:bbbb:0:0:9"));
    expect(id("2001:db8::1")).toBe(id("2001:db8:0:0:5::"));
    expect(id("2001:db8:1:2::1")).not.toBe(id("2001:db8:1:3::1"));
  });

  it("treats an IPv4-mapped address as its IPv4 address", () => {
    expect(id("::ffff:203.0.113.7")).toBe(id("203.0.113.7"));
  });

  it("puts requests without an address in one bucket", () => {
    expect(id()).toBe(id());
  });
});
