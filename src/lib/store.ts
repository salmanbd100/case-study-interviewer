import { Redis } from "@upstash/redis";

const TIMEOUT_MS = 2_000;

/** Expiring counters behind the rate limit and the token budget. */
export type Store = {
  /** Adds to a counter and returns the new value. The expiry runs from the first add, not the latest. */
  add(key: string, amount: number, ttlSeconds: number): Promise<number>;
};

export function createRedisStore(config: { url: string; token: string }): Store {
  const redis = new Redis({
    ...config,
    retry: { retries: 1 },
    // As a function, a timeout throws. A plain signal would resolve with an empty result instead.
    signal: () => AbortSignal.timeout(TIMEOUT_MS),
  });

  return {
    async add(key, amount, ttlSeconds) {
      const [count] = await redis.multi().incrby(key, amount).expire(key, ttlSeconds, "NX").exec();
      // A missing count would compare as under every limit.
      if (typeof count !== "number") throw new Error("Redis returned no count");
      return count;
    },
  };
}

/** For development and tests only: serverless instances do not share memory. */
export function createMemoryStore(): Store {
  const counters = new Map<string, { count: number; expires: number }>();

  return {
    async add(key, amount, ttlSeconds) {
      const now = Date.now();
      const current = counters.get(key);
      const live = current && current.expires > now ? current : { count: 0, expires: now + ttlSeconds * 1000 };
      live.count += amount;
      counters.set(key, live);
      return live.count;
    },
  };
}
