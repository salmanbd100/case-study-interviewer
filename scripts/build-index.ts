/**
 * Chunks content/*.md into src/generated/search-index.json (SPEC.md section 5).
 * Run: npm run build-index
 */
import fs from "node:fs";
import path from "node:path";
import { loadChunks } from "../src/lib/content";

const contentDir = path.join(process.cwd(), "content");
const outFile = path.join(process.cwd(), "src", "generated", "search-index.json");

const chunks = loadChunks(contentDir);
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, JSON.stringify(chunks, null, 2));
console.log(`Indexed ${chunks.length} chunks from ${contentDir}`);
