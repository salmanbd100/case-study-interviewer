import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { estimateTokens, reserveTokens } from "./budget";
import { createMemoryStore } from "./store";

beforeEach(() => void vi.useFakeTimers({ now: new Date("2026-12-28T23:00:00Z") }));
afterEach(() => void vi.useRealTimers());

describe("reserveTokens", () => {
  it("refuses a reservation that would pass the cap, and leaves room for a smaller one", async () => {
    const store = createMemoryStore();
    expect(await reserveTokens(store, 60, 100)).not.toBeNull();
    expect(await reserveTokens(store, 60, 100)).toBeNull();
    expect(await reserveTokens(store, 40, 100)).not.toBeNull();
    expect(await reserveTokens(store, 1, 100)).toBeNull();
  });

  it("never lets concurrent requests pass the cap together", async () => {
    const store = createMemoryStore();
    const results = await Promise.all(Array.from({ length: 10 }, () => reserveTokens(store, 30, 100)));
    expect(results.filter(Boolean).length).toBeLessThanOrEqual(3);
  });

  it("settles to the tokens actually used", async () => {
    const store = createMemoryStore();
    await (await reserveTokens(store, 100, 100))!.settle(30);
    expect(await reserveTokens(store, 71, 100)).toBeNull();
    expect(await reserveTokens(store, 70, 100)).not.toBeNull();
  });

  it("charges extra when an answer used more than it reserved", async () => {
    const store = createMemoryStore();
    await (await reserveTokens(store, 10, 100))!.settle(90);
    expect(await reserveTokens(store, 11, 100)).toBeNull();
  });

  it("starts again each UTC day, settling against the day of the reservation", async () => {
    const store = createMemoryStore();
    const late = (await reserveTokens(store, 100, 100))!;
    vi.setSystemTime(new Date("2026-12-29T00:00:01Z"));
    expect(await reserveTokens(store, 100, 100)).not.toBeNull();
    await late.settle(0);
    expect(await reserveTokens(store, 1, 100)).toBeNull();
  });
});

describe("estimateTokens", () => {
  it("grows with the bytes of the conversation, which is re-sent each round", () => {
    const base = estimateTokens([{ content: "" }]);
    expect(estimateTokens([{ content: "abc" }, { content: "d" }])).toBeGreaterThan(base);
    expect(estimateTokens([{ content: "আমি" }])).toBeGreaterThan(estimateTokens([{ content: "abc" }]));
  });
});
