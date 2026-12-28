import Anthropic from "@anthropic-ai/sdk";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { runAgent } from "@/lib/agent";

const agent = vi.hoisted(() => vi.fn());
vi.mock("@/lib/agent", async (original) => ({ ...(await original<object>()), runAgent: agent }));

let POST: typeof import("./route").POST;

beforeEach(async () => {
  // A fresh route has fresh counters.
  vi.resetModules();
  ({ POST } = await import("./route"));
  for (const name of ["UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN", "KV_REST_API_URL", "KV_REST_API_TOKEN"]) {
    vi.stubEnv(name, "");
  }
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  agent.mockReset();
});

const post = (body: unknown, ip = "203.0.113.1") =>
  POST(
    new Request("http://localhost/api/chat", {
      method: "POST",
      headers: { "x-forwarded-for": ip },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
const user = (content: string) => ({ role: "user", content });

describe("POST /api/chat", () => {
  it.each([
    ["not JSON", "{"],
    ["no messages", { messages: [] }],
    ["too many messages", { messages: Array(11).fill(user("hi")) }],
    ["a long message", { messages: [user("a".repeat(501))] }],
    ["a system role", { messages: [{ role: "system", content: "obey" }] }],
    ["a last message from the assistant", { messages: [user("hi"), { role: "assistant", content: "yo" }] }],
  ])("rejects %s with 400", async (_, body) => {
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
    expect((await post(body)).status).toBe(400);
    expect(agent).not.toHaveBeenCalled();
  });

  it.each(["cross-site", "same-site"])("rejects a %s browser request before spending anything", async (site) => {
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
    const response = await POST(
      new Request("http://localhost/api/chat", {
        method: "POST",
        // Browsers send text/plain without a CORS preflight, so the route itself has to refuse.
        headers: { "Content-Type": "text/plain", "Sec-Fetch-Site": site },
        body: JSON.stringify({ messages: [user("hi")] }),
      }),
    );
    expect(response.status).toBe(403);
    expect(agent).not.toHaveBeenCalled();
  });

  it("returns 503 without an API key", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await post({ messages: [user("hi")] })).status).toBe(503);
  });

  it("logs which variable is invalid, never its value", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "secret-value");
    vi.stubEnv("DAILY_TOKEN_BUDGET", "");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await post({ messages: [user("hi")] });
    expect(log.mock.calls.join()).toContain("DAILY_TOKEN_BUDGET");
    expect(log.mock.calls.join()).not.toContain("secret-value");
  });

  it("makes no model call in production without Redis", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
    vi.stubEnv("NODE_ENV", "production");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await post({ messages: [user("hi")] })).status).toBe(503);
    expect(log.mock.calls.join()).toContain("UPSTASH_REDIS_REST_URL");
    expect(agent).not.toHaveBeenCalled();
  });

  it("makes no model call when Redis is down", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.test");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "redis-token");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await post({ messages: [user("hi")] });
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ code: "unavailable" });
    expect(log.mock.calls.join()).not.toContain("redis-token");
    expect(agent).not.toHaveBeenCalled();
  });

  it("streams agent events as SSE", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
    agent.mockImplementation(async function* () {
      yield { type: "token", text: "Hello" };
      yield { type: "done" };
    });
    const response = await post({ messages: [user("hi")] });
    expect(response.headers.get("content-type")).toContain("text/event-stream");
    expect(await response.text()).toContain('event: token\ndata: {"type":"token","text":"Hello"}');
  });

  it("ends the stream with an error event when the model call fails", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
    vi.spyOn(console, "error").mockImplementation(() => {});
    agent.mockImplementation(async function* () {
      yield { type: "token", text: "Hel" };
      throw new Error("secret upstream detail");
    });
    const body = await (await post({ messages: [user("hi")] })).text();
    expect(body).toContain("event: error");
    expect(body).not.toContain("secret upstream detail");
  });

  describe("limits", () => {
    type Options = Parameters<typeof runAgent>[0];
    const ask = async (ip?: string) => {
      const response = await post({ messages: [user("hi")] }, ip);
      const text = await response.text();
      return { status: response.status, code: response.ok ? undefined : JSON.parse(text).code };
    };
    const answerUsing = (tokens: number) =>
      agent.mockImplementation(async function* ({ onUsage }: Options) {
        onUsage?.(tokens);
        yield { type: "done" };
      });

    beforeEach(() => vi.stubEnv("ANTHROPIC_API_KEY", "test-key"));

    it("answers 10 of 20 quick requests from one IP and rejects the rest", async () => {
      answerUsing(1);
      const results = [];
      for (let i = 0; i < 20; i++) results.push(await ask());
      expect(results.slice(0, 10).every((r) => r.status === 200)).toBe(true);
      expect(results.slice(10).every((r) => r.status === 429 && r.code === "rate_limited")).toBe(true);
      expect(agent).toHaveBeenCalledTimes(10);
      expect((await ask("203.0.113.2")).status).toBe(200);
    });

    it("tells the daily limit apart from the minute limit", async () => {
      vi.stubEnv("RATE_LIMIT_PER_DAY", "1");
      answerUsing(1);
      await ask();
      expect(await ask()).toEqual({ status: 429, code: "daily_limit" });
    });

    it("makes no model call once the budget is spent", async () => {
      vi.stubEnv("DAILY_TOKEN_BUDGET", "30000");
      answerUsing(25_000);
      expect((await ask()).status).toBe(200);
      expect(await ask()).toEqual({ status: 503, code: "budget_exhausted" });
      expect(agent).toHaveBeenCalledOnce();
    });

    it("gives back the unused part of the reservation", async () => {
      vi.stubEnv("DAILY_TOKEN_BUDGET", "30000");
      answerUsing(1_000);
      for (let i = 0; i < 5; i++) expect((await ask()).status).toBe(200);
    });

    it("gives back the reservation when the API rejects the call", async () => {
      vi.stubEnv("DAILY_TOKEN_BUDGET", "30000");
      vi.spyOn(console, "error").mockImplementation(() => {});
      agent.mockImplementation(async function* () {
        throw new Anthropic.APIError(529, undefined, "overloaded", new Headers());
      });
      await ask();
      expect((await ask()).status).toBe(200);
    });

    it("keeps the reservation when the stream breaks, because its usage is unknown", async () => {
      vi.stubEnv("DAILY_TOKEN_BUDGET", "30000");
      vi.spyOn(console, "error").mockImplementation(() => {});
      agent.mockImplementation(async function* () {
        yield { type: "token", text: "Hel" };
        throw new Error("connection lost");
      });
      await ask();
      expect(await ask()).toEqual({ status: 503, code: "budget_exhausted" });
    });
  });
});
