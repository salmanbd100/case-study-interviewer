import fs from "node:fs";
import path from "node:path";
import { chunkDocument, type Chunk } from "./chunk";

export function loadChunks(dir: string): Chunk[] {
  const chunks = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".md"))
    .sort()
    .flatMap((f) => chunkDocument(fs.readFileSync(path.join(dir, f), "utf8")));

  const seen = new Set<string>();
  for (const { id } of chunks) {
    if (seen.has(id)) throw new Error(`Duplicate chunk id: ${id}`);
    seen.add(id);
  }
  return chunks;
}
