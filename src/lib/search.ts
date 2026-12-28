import MiniSearch from "minisearch";
import type { Chunk } from "./chunk";

/** Filler words, plus the subject's own name, which would otherwise match any question. */
const STOP_WORDS = new Set(
  ("a about an and any are as at be been but by can could did do does for from had has have he her him his how i in is it its " +
    "me my of on or our s salman rahman she so tell than that the their them then there they this to today us was we were " +
    "what when where which who why will with would you your").split(" "),
);

/** Words visitors use for a type of content, which its text rarely contains. */
const TYPE_WORDS: Partial<Record<Chunk["type"], string>> = { "case-study": "case study project projects" };

const processTerm = (term: string) => {
  const lower = term.toLowerCase();
  return STOP_WORDS.has(lower) ? null : lower;
};

export function createSearch(chunks: Chunk[]) {
  const byId = new Map(chunks.map((c) => [c.id, c]));
  const index = new MiniSearch<Chunk>({
    fields: ["title", "heading", "tags", "text", "type"],
    extractField: (chunk, field) =>
      field === "type" ? (TYPE_WORDS[chunk.type] ?? "") : (chunk[field as keyof Chunk] as string),
    processTerm,
    searchOptions: { boost: { heading: 2, title: 2, tags: 2 }, prefix: (term) => term.length > 3 },
  });
  index.addAll(chunks);

  return (query: string, limit = 10): Chunk[] =>
    index
      .search(query)
      .slice(0, limit)
      .map((hit) => byId.get(hit.id as string)!);
}
