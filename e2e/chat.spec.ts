import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { encodeEvent, type ChatEvent, type ErrorCode } from "../src/lib/events";

const ANSWER: ChatEvent[] = [
  { type: "tool_call", id: "t1", name: "search_content", input: { query: "public sector" } },
  { type: "tool_result", id: "t1", count: 2, isError: false },
  { type: "token", text: "Salman architected a form-builder " },
  { type: "token", text: "platform." },
  {
    type: "citation", id: "form-builder#context", kind: "case-study",
    title: "Public-sector form builder", heading: "Context", url: "https://www.salmanrahman.com/#experience",
  },
  { type: "done" },
];

const answer = (page: Page) =>
  page.route("**/api/chat", (route) =>
    route.fulfill({ contentType: "text/event-stream", body: ANSWER.map(encodeEvent).join("") }),
  );
const reject = (page: Page, status: number, code: ErrorCode) =>
  page.route("**/api/chat", (route) => route.fulfill({ status, json: { code } }));

const box = (page: Page) => page.getByRole("textbox", { name: /question/i });
const log = (page: Page) => page.getByRole("log");

async function ask(page: Page) {
  await box(page).fill("What did you build?");
  await box(page).press("Enter");
}

test("answers with a source chip and an expandable tool trace", async ({ page }) => {
  await answer(page);
  await page.goto("/");
  await ask(page);

  await expect(log(page).getByText("Salman architected a form-builder platform.")).toBeVisible();
  await expect(log(page).getByRole("link", { name: /case study: public-sector form builder, context/i })).toBeVisible();

  const call = log(page).getByText(/search_content\(/);
  await expect(call).toBeHidden();
  await log(page).getByText("Tool trace (1)").click();
  await expect(call).toBeVisible();
  await expect(call).toContainText("2 results");
});

test("shows the reply while it is still streaming", async ({ page }) => {
  // route.fulfill sends the whole body at once, so the page gets a fetch that pauses half-way.
  await page.addInitScript((frames) => {
    window.fetch = async () =>
      new Response(
        new ReadableStream({
          start(controller) {
            const bytes = new TextEncoder();
            controller.enqueue(bytes.encode(frames[0]));
            window.addEventListener("finish-reply", () => {
              controller.enqueue(bytes.encode(frames[1]));
              controller.close();
            });
          },
        }),
      );
  }, [encodeEvent({ type: "token", text: "First half" }), encodeEvent({ type: "token", text: ", second half." }) + encodeEvent({ type: "done" })]);
  await page.goto("/");
  await ask(page);

  await expect(log(page).getByText(/First half$/)).toBeVisible();
  await expect(log(page)).toHaveAttribute("aria-busy", "true");
  await page.evaluate(() => window.dispatchEvent(new Event("finish-reply")));
  await expect(log(page).getByText("First half, second half.")).toBeVisible();
  await expect(log(page)).toHaveAttribute("aria-busy", "false");
});

test("sends security headers that the page itself does not break", async ({ page }) => {
  await page.addInitScript(() => {
    const blocked: string[] = [];
    Object.assign(window, { blocked });
    document.addEventListener("securitypolicyviolation", (event) =>
      blocked.push(`${event.violatedDirective} ${event.blockedURI}`),
    );
  });
  await answer(page);
  const headers = (await page.goto("/"))!.headers();
  expect(headers["content-security-policy"]).toContain("default-src 'self'");
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers["content-security-policy"]).not.toContain("unsafe-eval");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");

  await ask(page);
  await expect(log(page).getByText("Salman architected a form-builder platform.")).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { blocked: string[] }).blocked)).toEqual([]);
});

test("lets the page call its own API", async ({ page }) => {
  await page.goto("/");
  // An invalid body is refused with 400 after the origin check, before any model call.
  const status = await page.evaluate(async () => (await fetch("/api/chat", { method: "POST", body: "{}" })).status);
  expect(status).toBe(400);
});

test("keeps the input open after the per-minute limit", async ({ page }) => {
  await reject(page, 429, "rate_limited");
  await page.goto("/");
  await ask(page);
  await expect(log(page).getByText(/wait a minute/i)).toBeVisible();
  await expect(box(page)).toBeEnabled();
});

test("closes the input and offers email once the daily budget is spent", async ({ page }) => {
  await reject(page, 503, "budget_exhausted");
  await page.goto("/");
  await ask(page);
  await expect(log(page).getByText(/daily limit reached/i)).toBeVisible();
  await expect(log(page).getByRole("link", { name: /email salman/i })).toHaveAttribute("href", /^mailto:/);
  await expect(box(page)).toBeDisabled();
});

test("works with the keyboard alone", async ({ page }) => {
  await answer(page);
  await page.goto("/");

  const starter = page.getByRole("list", { name: /suggested/i }).getByRole("button").first();
  await page.keyboard.press("Tab"); // email link in the header
  await page.keyboard.press("Tab");
  await expect(starter).toBeFocused();
  await expect(starter).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("Enter");

  // The starter questions are gone, so focus must land somewhere useful.
  await expect(box(page)).toBeFocused();
  await expect(page.getByRole("status")).toContainText("Salman architected");

  const trace = log(page).locator("summary");
  await trace.focus();
  await page.keyboard.press("Enter");
  await expect(log(page).getByText(/search_content\(/)).toBeVisible();
});

test("does not scroll sideways at 320px", async ({ page }) => {
  await answer(page);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  await ask(page);
  await log(page).getByText("Tool trace (1)").click();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBe(0);
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`has no detectable accessibility problems in ${colorScheme} mode`, async ({ page }) => {
    const violations = async () =>
      (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze()).violations;
    await page.emulateMedia({ colorScheme });
    await answer(page);
    await page.goto("/");
    expect(await violations()).toEqual([]);

    await ask(page);
    await log(page).getByText("Tool trace (1)").click();
    expect(await violations()).toEqual([]);

    await reject(page, 429, "daily_limit");
    await ask(page);
    await expect(box(page)).toBeDisabled();
    expect(await violations()).toEqual([]);
  });
}
