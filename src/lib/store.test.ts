import { afterEach, describe, expect, it, vi } from "vitest";
import { createMemoryStore, createRedisStore } from "./store";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("createMemoryStore", () => {
  it("counts per key and starts again once the first hit expires", async () => {
    vi.useFakeTimers();
    const store = createMemoryStore();
    expect(await store.add("a", 1, 60)).toBe(1);
    vi.advanceTimersByTime(59_000);
    expect(await store.add("a", 2, 60)).toBe(3);
    expect(await store.add("b", 1, 60)).toBe(1);
    vi.advanceTimersByTime(1_000);
    expect(await store.add("a", 1, 60)).toBe(1);
  });
});

describe("createRedisStore", () => {
  const redis = { url: "https://redis.test", token: "token" };
  const respond = (reply: unknown) => {
    const fetch = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () => Response.json(reply));
    vi.stubGlobal("fetch", fetch);
    return fetch;
  };

  it("increments and sets the expiry in one transaction", async () => {
    const fetch = respond([{ result: 7 }, { result: 1 }]);
    expect(await createRedisStore(redis).add("a", 5, 60)).toBe(7);
    expect(fetch).toHaveBeenCalledOnce();
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toContain("multi-exec");
    expect(JSON.parse(init.body as string)).toEqual([["incrby", "a", 5], ["expire", "a", 60, "NX"]]);
  });

  it("throws when Redis returns no count, so callers cannot let a request through", async () => {
    respond([{ result: null }, { result: 1 }]);
    await expect(createRedisStore(redis).add("a", 1, 60)).rejects.toThrow();
  });

  it("throws when Redis does not answer in time", async () => {
    vi.spyOn(AbortSignal, "timeout").mockImplementation(() => AbortSignal.abort("too slow"));
    vi.stubGlobal("fetch", (_: string, init: RequestInit) => {
      init.signal?.throwIfAborted();
      return Promise.resolve(Response.json([{ result: 1 }, { result: 1 }]));
    });
    await expect(createRedisStore(redis).add("a", 1, 60)).rejects.toThrow();
    vi.restoreAllMocks();
  });
});
