import { describe, expect, it } from "vitest";
import { chunkDocument } from "./chunk";

const front = `---
id: doc
title: Doc
type: case-study
url: https://example.com/#a
tags: [react]
---
`;

describe("chunkDocument", () => {
  it("splits at ## headings and keeps metadata", () => {
    const chunks = chunkDocument(`${front}## Problem\nSlow forms.\n\n## Result\n40% faster.`);
    expect(chunks.map((c) => c.id)).toEqual(["doc#problem", "doc#result"]);
    expect(chunks[1]).toMatchObject({ title: "Doc", heading: "Result", url: "https://example.com/#a", text: "40% faster." });
  });

  it("labels text before the first heading as Overview", () => {
    const [first] = chunkDocument(`${front}Intro line.\n\n## Result\nDone.`);
    expect(first).toMatchObject({ heading: "Overview", text: "Intro line." });
  });

  it("splits a long section at paragraph breaks with unique ids", () => {
    const paragraph = "word ".repeat(250).trim();
    const chunks = chunkDocument(`${front}## Long\n${paragraph}\n\n${paragraph}\n\n${paragraph}`);
    expect(chunks.map((c) => c.id)).toEqual(["doc#long", "doc#long-2", "doc#long-3"]);
  });

  it("rejects invalid front matter", () => {
    expect(() => chunkDocument("---\ntitle: No id\n---\n## A\nb")).toThrow();
  });
});
