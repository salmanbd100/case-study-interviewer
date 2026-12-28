/**
 * Reads content/*.md, splits each file into chunks at "## " headings and writes
 * src/generated/search-index.json for MiniSearch (SPEC.md section 5).
 * Run: npm run build-index
 */
import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";

type Chunk = { id: string; docId: string; title: string; heading: string; url: string; tags: string[]; text: string };

const contentDir = path.join(process.cwd(), "content");
const outFile = path.join(process.cwd(), "src", "generated", "search-index.json");

const chunks: Chunk[] = [];
for (const file of fs.readdirSync(contentDir).filter((f) => f.endsWith(".md"))) {
  const { data, content } = matter(fs.readFileSync(path.join(contentDir, file), "utf8"));
  const sections = content.split(/^## /m).filter((s) => s.trim());
  sections.forEach((section, i) => {
    const [heading = "Overview", ...rest] = section.split("\n");
    chunks.push({
      id: `${data.id ?? file}#${i}`,
      docId: String(data.id ?? file),
      title: String(data.title ?? file),
      heading: heading.trim(),
      url: String(data.url ?? ""),
      tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
      text: rest.join("\n").trim(),
    });
  });
}

fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, JSON.stringify(chunks, null, 2));
console.log(`Indexed ${chunks.length} chunks from ${contentDir}`);
