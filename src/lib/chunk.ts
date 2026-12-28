import matter from "gray-matter";
import { z } from "zod";

const frontMatter = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  type: z.enum(["case-study", "resume", "skills", "blog"]),
  url: z.url(),
  tags: z.array(z.string()).default([]),
});

export type Chunk = {
  id: string;
  docId: string;
  type: z.infer<typeof frontMatter>["type"];
  title: string;
  heading: string;
  url: string;
  tags: string[];
  text: string;
};

/** Roughly 500 tokens (SPEC.md section 5). */
const MAX_CHARS = 2000;

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function splitLong(text: string): string[] {
  const parts: string[] = [];
  for (const paragraph of text.split(/\n{2,}/)) {
    const last = parts.at(-1);
    if (last !== undefined && last.length + paragraph.length + 2 <= MAX_CHARS) {
      parts[parts.length - 1] = `${last}\n\n${paragraph}`;
    } else {
      parts.push(paragraph);
    }
  }
  return parts;
}

export function chunkDocument(source: string): Chunk[] {
  const { data, content } = matter(source);
  const meta = frontMatter.parse(data);
  const [preamble = "", ...sections] = content.split(/^## /m);

  const titled = sections.map((section) => {
    const [heading = "", ...rest] = section.split("\n");
    return { heading: heading.trim(), body: rest.join("\n").trim() };
  });
  if (preamble.trim()) titled.unshift({ heading: "Overview", body: preamble.trim() });

  return titled
    .filter((s) => s.body)
    .flatMap(({ heading, body }) =>
      splitLong(body).map((text, i) => ({
        id: `${meta.id}#${slug(heading)}${i ? `-${i + 1}` : ""}`,
        docId: meta.id,
        type: meta.type,
        title: meta.title,
        heading,
        url: meta.url,
        tags: meta.tags,
        text,
      })),
    );
}
