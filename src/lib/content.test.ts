import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadChunks } from "./content";
import { createSearch } from "./search";

const chunks = loadChunks(path.resolve(__dirname, "../../content"));
const search = createSearch(chunks);
const topDocs = (query: string) => search(query, 3).map((c) => c.docId);

describe("published content", () => {
  it.each([
    ["How did you cut form rendering latency by 40%?", "form-builder"],
    ["How do you use AI agents in your work?", "agentic-workflow"],
    ["What charts did you build with ECharts?", "energy-analytics"],
    ["How do you choose a framework?", "blog-frameworks"],
    ["Did you write a book?", "handbook"],
    ["Where did you study?", "resume"],
  ])("finds the source for %s", (query, docId) => {
    expect(topDocs(query)).toContain(docId);
  });

  it("publishes no phone number", () => {
    expect(chunks.map((c) => c.text).join(" ")).not.toMatch(/\+880|1911/);
  });
});
