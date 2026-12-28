// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { encodeEvent, type ChatEvent } from "@/lib/events";
import { Chat } from "./Chat";
import { STARTER_QUESTIONS } from "./StarterQuestions";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const ANSWER: ChatEvent[] = [
  { type: "tool_call", id: "t1", name: "search_content", input: { query: "latency" } },
  { type: "tool_result", id: "t1", count: 2, isError: false },
  { type: "token", text: "By " },
  { type: "token", text: "40%." },
  {
    type: "citation", id: "form-builder#result", kind: "case-study",
    title: "Form Builder", heading: "Result", url: "https://example.com/forms",
  },
  { type: "done" },
];

const sse = (events: ChatEvent[]) => () => new Response(events.map(encodeEvent).join(""));

function setup(respond: () => Response | Promise<Response> = sse(ANSWER)) {
  const fetch = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () => respond());
  vi.stubGlobal("fetch", fetch);
  render(<Chat />);
  const box = screen.getByRole<HTMLTextAreaElement>("textbox", { name: /question/i });
  const sent = (call: number) => JSON.parse(fetch.mock.calls[call]![1].body as string).messages;
  return { user: userEvent.setup(), box, fetch, sent };
}

const log = () => screen.getByRole("log", { name: /conversation/i });
const finished = () => waitFor(() => expect(log().getAttribute("aria-busy")).toBe("false"));

describe("Chat", () => {
  it("sends a starter question and streams the reply", async () => {
    const { user, sent } = setup();
    await user.click(screen.getByRole("button", { name: STARTER_QUESTIONS[0] }));
    await finished();

    expect(sent(0)).toEqual([{ role: "user", content: STARTER_QUESTIONS[0] }]);
    expect(within(log()).getByText("By 40%.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: STARTER_QUESTIONS[0] })).toBeNull();
    expect(screen.getByRole("status").textContent).toContain("By 40%.");
  });

  it("shows a source chip linking to the cited section", async () => {
    const { user, box } = setup();
    await user.type(box, "latency?{Enter}");
    await finished();

    const chip = screen.getByRole("link", { name: /case study: form builder, result/i });
    expect(chip.getAttribute("href")).toBe("https://example.com/forms");
    expect(screen.queryByRole("link", { name: /email salman/i })).toBeNull();
  });

  it("lists the tool calls with inputs and result counts in a collapsed trace", async () => {
    const { user, box } = setup();
    await user.type(box, "latency?{Enter}");
    await finished();

    const trace = screen.getByText(/tool trace \(1\)/i).closest("details")!;
    expect(trace.open).toBe(false);
    expect(trace.textContent).toContain("search_content");
    expect(trace.textContent).toContain('"query":"latency"');
    expect(trace.textContent).toContain("2 results");
  });

  it("drops text the model wrote before calling a tool", async () => {
    const { user, box } = setup(sse([{ type: "token", text: "I'll search." }, ...ANSWER]));
    await user.type(box, "latency?{Enter}");
    await finished();
    expect(within(log()).getByText("By 40%.")).toBeTruthy();
    expect(log().textContent).not.toContain("I'll search.");
  });

  it("keeps an answer the model wrote before looking up contact details", async () => {
    const { user, box } = setup(
      sse([
        { type: "token", text: "I don't have that in my published work." },
        { type: "tool_call", id: "c1", name: "get_contact_options", input: {} },
        { type: "tool_result", id: "c1", count: 1, isError: false },
        { type: "token", text: "You can email Salman." },
        { type: "done" },
      ]),
    );
    await user.type(box, "Kubernetes?{Enter}");
    await finished();
    expect(log().textContent).toMatch(/published work\.\s+You can email Salman\./);
  });

  it("offers email when an answer has no sources", async () => {
    const { user, box } = setup(sse([{ type: "token", text: "I don't have that." }, { type: "done" }]));
    await user.type(box, "salary?{Enter}");
    await finished();
    expect(screen.getByRole("link", { name: /email salman/i }).getAttribute("href")).toMatch(/^mailto:/);
  });

  it.each([
    [429, "rate_limited", /wait a minute/i],
    [503, "unavailable", /not available/i],
    [500, undefined, /something went wrong/i],
  ])("explains a %i %s response and accepts another question", async (status, code, message) => {
    const { user, box } = setup(() => Response.json({ code }, { status }));
    await user.type(box, "hi{Enter}");
    await finished();
    expect(within(log()).getByText(message)).toBeTruthy();
    await user.type(box, "again");
    expect(screen.getByRole<HTMLButtonElement>("button", { name: /send/i }).disabled).toBe(false);
  });

  it.each([
    [429, "daily_limit", /today's question limit/i],
    [503, "budget_exhausted", /daily limit reached/i],
  ])("stops taking questions and offers email on a %i %s response", async (status, code, message) => {
    const { user, box, fetch } = setup(() => Response.json({ code }, { status }));
    await user.type(box, "hi{Enter}");
    await finished();
    expect(within(log()).getByText(message)).toBeTruthy();
    expect(screen.getByRole("status").textContent).toMatch(message);
    expect(screen.getByRole("link", { name: /email salman/i })).toBeTruthy();
    expect(box.disabled).toBe(true);
    await user.type(box, "again{Enter}");
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("survives an error response that is not JSON", async () => {
    const { user, box } = setup(() => new Response("<html>", { status: 502 }));
    await user.type(box, "hi{Enter}");
    await finished();
    expect(within(log()).getByText(/something went wrong/i)).toBeTruthy();
    expect(box.disabled).toBe(false);
  });

  it("recovers from a network failure", async () => {
    const { user, box } = setup(() => Promise.reject(new TypeError("offline")));
    await user.type(box, "hi{Enter}");
    await finished();
    expect(within(log()).getByText(/something went wrong/i)).toBeTruthy();
  });

  it("reports a stream that ends without done", async () => {
    const { user, box } = setup(sse([{ type: "token", text: "Half" }]));
    await user.type(box, "hi{Enter}");
    await finished();
    expect(within(log()).getByText(/something went wrong/i)).toBeTruthy();
  });

  it("keeps the history within the API limits", async () => {
    const { user, box, sent } = setup(sse([{ type: "token", text: "a".repeat(600) }, { type: "done" }]));
    for (let i = 0; i < 6; i++) {
      await user.type(box, `q${i}{Enter}`);
      await finished();
    }
    const history: { role: string; content: string }[] = sent(5);
    expect(history.length).toBeLessThanOrEqual(10);
    expect(history[0]!.role).toBe("user");
    expect(history.at(-1)).toEqual({ role: "user", content: "q5" });
    expect(Math.max(...history.map((m) => m.content.length))).toBe(500);
  });

  it("sends on Enter, keeps Shift+Enter as a new line and caps the length", async () => {
    const { user, box, fetch } = setup();
    expect(box.maxLength).toBe(500);

    await user.type(box, "one{Shift>}{Enter}{/Shift}two");
    expect(box.value).toBe("one\ntwo");
    expect(fetch).not.toHaveBeenCalled();

    await user.type(box, "{Enter}");
    expect(box.value).toBe("");
    await finished();
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("does not send a blank question", async () => {
    const { user, box, fetch } = setup();
    await user.type(box, "   {Enter}");
    expect(fetch).not.toHaveBeenCalled();
    expect(screen.getByRole<HTMLButtonElement>("button", { name: /send/i }).disabled).toBe(true);
  });
});
