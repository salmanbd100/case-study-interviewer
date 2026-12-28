import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

const agent = vi.hoisted(() => vi.fn());
vi.mock("@/lib/agent", () => ({ runAgent: agent }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  agent.mockReset();
});

const post = (body: unknown) =>
  POST(new Request("http://localhost/api/chat", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) }));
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

  it("makes no model call in production until rate limit and budget exist", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
    vi.stubEnv("NODE_ENV", "production");
    expect((await post({ messages: [user("hi")] })).status).toBe(503);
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
});
