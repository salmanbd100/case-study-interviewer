import { z } from "zod";
import type { Chunk } from "./chunk";
import { CONTACT } from "./contact";
import { createSearch } from "./search";

const inputs = {
  search_content: z.object({ query: z.string().min(1).max(500) }),
  get_resume_section: z.object({ name: z.enum(["summary", "experience", "education", "skills"]) }),
  get_contact_options: z.object({}),
};

export type ToolResult = { chunks: Chunk[] } | { contact: typeof CONTACT } | { error: string };

/** Read-only tools over the indexed content. Input comes from the model, so it is validated here. */
export function createTools(chunks: Chunk[]) {
  const search = createSearch(chunks);

  return (name: string, input: unknown): ToolResult => {
    switch (name) {
      case "search_content": {
        const parsed = inputs.search_content.safeParse(input);
        return parsed.success ? { chunks: search(parsed.data.query) } : { error: "Invalid input" };
      }
      case "get_resume_section": {
        const parsed = inputs.get_resume_section.safeParse(input);
        if (!parsed.success) return { error: "Invalid input" };
        const section = parsed.data.name;
        return {
          chunks: chunks.filter((c) =>
            section === "skills"
              ? c.type === "skills"
              : c.type === "resume" && c.heading.toLowerCase().startsWith(section),
          ),
        };
      }
      case "get_contact_options":
        return { contact: CONTACT };
      default:
        return { error: "Unknown tool" };
    }
  };
}
