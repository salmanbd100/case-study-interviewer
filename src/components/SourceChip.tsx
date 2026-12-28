import type { Citation } from "@/lib/events";

const KINDS: Record<Citation["kind"], string> = {
  "case-study": "Case study",
  resume: "Resume",
  skills: "Skills",
  blog: "Blog",
};

export function SourceChip({ kind, title, heading, url }: Citation) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className="rounded-full border border-control px-3 py-1 text-sm hover:border-accent"
    >
      {KINDS[kind]}: {title}, {heading}
    </a>
  );
}
