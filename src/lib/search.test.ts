import { describe, expect, it } from "vitest";
import type { Chunk } from "./chunk";
import { createSearch } from "./search";

const chunk = (id: string, heading: string, text: string, tags: string[] = []): Chunk => ({
  id, docId: id.split("#")[0]!, type: "case-study", title: id, heading, url: "https://example.com", tags, text,
});

const search = createSearch([
  chunk("forms#result", "Result", "Cut form rendering latency by 40%."),
  chunk("charts#result", "Result", "Built 30+ ECharts visualisations.", ["echarts"]),
]);

describe("createSearch", () => {
  it("ranks the matching chunk first", () => {
    expect(search("How did you cut form rendering latency?")[0]?.id).toBe("forms#result");
  });

  it("matches tags and prefixes", () => {
    expect(search("echart")[0]?.id).toBe("charts#result");
  });

  it("returns nothing for filler words or unrelated questions", () => {
    expect(search("what is the")).toEqual([]);
    expect(search("What's the weather today?")).toEqual([]);
  });

  it("honours the limit", () => {
    expect(search("result", 1)).toHaveLength(1);
  });
});
