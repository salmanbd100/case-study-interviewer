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

  it.each(["strongest project", "projects", "case study results"])("finds case studies for %s", (query) => {
    const found = search(query);
    expect(found.length).toBeGreaterThan(0);
    expect(found[0]!.type).toBe("case-study");
  });

  it("shows the agent every case study when it compares projects", () => {
    const all = new Set(chunks.filter((c) => c.type === "case-study").map((c) => c.docId));
    expect(new Set(search("projects").map((c) => c.docId))).toEqual(all);
  });

  it("labels every improvement figure as an estimate", () => {
    const claims = chunks.flatMap((c) =>
      [...c.text.matchAll(/\bby (an estimated |about )?\d+%/g)].map((match) => ({
        figure: `${c.docId}: ${match[0]}`,
        labelled: match[1] === "an estimated " || c.text.includes("This figure is an estimate"),
      })),
    );
    expect(claims).toHaveLength(6);
    expect(claims.filter((claim) => !claim.labelled)).toEqual([]);
  });

  it("publishes no phone number", () => {
    expect(chunks.map((c) => c.text).join(" ")).not.toMatch(/\+880|1911/);
  });
});
