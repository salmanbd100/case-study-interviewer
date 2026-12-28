import { describe, expect, it } from "vitest";
import type { Chunk } from "./chunk";
import { createTools } from "./tools";

const chunk = (id: string, type: Chunk["type"], heading: string): Chunk => ({
  id, docId: id.split("#")[0]!, type, title: "T", heading, url: "https://example.com", tags: [], text: `About ${heading}`,
});

const run = createTools([
  chunk("resume#summary", "resume", "Summary"),
  chunk("resume#experience-acme", "resume", "Experience: Acme"),
  chunk("resume#education", "resume", "Education"),
  chunk("skills#frontend", "skills", "Frontend"),
]);

const ids = (result: ReturnType<typeof run>) => ("chunks" in result ? result.chunks.map((c) => c.id) : []);

describe("createTools", () => {
  it("search_content returns matching chunks", () => {
    expect(ids(run("search_content", { query: "education" }))).toContain("resume#education");
  });

  it("get_resume_section returns the named section", () => {
    expect(ids(run("get_resume_section", { name: "experience" }))).toEqual(["resume#experience-acme"]);
    expect(ids(run("get_resume_section", { name: "skills" }))).toEqual(["skills#frontend"]);
  });

  it("get_contact_options returns the public contact links", () => {
    expect(run("get_contact_options", {})).toMatchObject({ contact: { email: "salman.bd100@gmail.com" } });
  });

  it("returns an error for unknown tools and bad input", () => {
    expect(run("fetch_url", { url: "https://evil.test" })).toHaveProperty("error");
    expect(run("get_resume_section", { name: "../../etc/passwd" })).toHaveProperty("error");
    expect(run("search_content", {})).toHaveProperty("error");
  });
});
