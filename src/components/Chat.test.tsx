// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { MOCK_REPLY } from "@/lib/mock-reply";
import { Chat } from "./Chat";
import { STARTER_QUESTIONS } from "./StarterQuestions";

afterEach(cleanup);

const setup = () => {
  render(<Chat tokenDelayMs={0} />);
  return { user: userEvent.setup(), box: screen.getByRole<HTMLTextAreaElement>("textbox", { name: /question/i }) };
};
const replied = () => waitFor(() => expect(screen.getByRole("log").textContent).toContain(MOCK_REPLY));

describe("Chat", () => {
  it("shows the disclaimer and starter questions", () => {
    setup();
    expect(screen.getByText(/AI answering from Salman's published work/i)).toBeTruthy();
    for (const q of STARTER_QUESTIONS) expect(screen.getByRole("button", { name: q })).toBeTruthy();
  });

  it("sends with Enter, streams a reply and clears the box", async () => {
    const { user, box } = setup();
    await user.type(box, "What do you do?{Enter}");
    expect(screen.getByRole("log").textContent).toContain("What do you do?");
    await replied();
    expect(box.value).toBe("");
  });

  it("sends a starter question and then hides the starters", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: STARTER_QUESTIONS[0] }));
    await replied();
    expect(screen.queryByRole("button", { name: STARTER_QUESTIONS[1] })).toBeNull();
  });

  it("announces the finished reply once to screen readers", async () => {
    const { user, box } = setup();
    await user.type(box, "Hi{Enter}");
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe(MOCK_REPLY));
  });

  it("ignores blank input, keeps Shift+Enter as a newline and caps length", async () => {
    const { user, box } = setup();
    await user.type(box, "   {Enter}");
    expect(screen.getByRole("log").textContent).toBe("");
    await user.clear(box);
    await user.type(box, "a{Shift>}{Enter}{/Shift}b");
    expect(box.value).toBe("a\nb");
    expect(box.maxLength).toBe(500);
  });
});
