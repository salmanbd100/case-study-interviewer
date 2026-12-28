import { CONTACT } from "@/lib/contact";
import type { Citation } from "@/lib/events";
import { SourceChip } from "./SourceChip";
import { ToolTrace, type TraceStep } from "./ToolTrace";

export type Message = {
  id: number;
  role: "user" | "assistant";
  content: string;
  steps: TraceStep[];
  citations: Citation[];
  error?: string;
  done: boolean;
};

const emailLink = (
  <a className="text-accent underline underline-offset-4" href={`mailto:${CONTACT.email}`}>
    Email Salman
  </a>
);

export function MessageList({ messages, busy }: { messages: Message[]; busy: boolean }) {
  return (
    // Live announcements are off here so screen readers do not read every token; Chat announces the finished reply.
    <div role="log" aria-label="Conversation" aria-live="off" aria-busy={busy} className="flex flex-col gap-6">
      {messages.map(({ id, role, content, steps, citations, error, done }) =>
        role === "user" ? (
          <div
            key={id}
            className="max-w-[85%] self-end whitespace-pre-wrap break-words rounded-2xl rounded-br-sm bg-accent px-4 py-2 text-on-accent"
          >
            <span className="sr-only">You: </span>
            {content}
          </div>
        ) : (
          <div key={id} className="flex max-w-prose flex-col items-start gap-3 self-start">
            {steps.length > 0 && <ToolTrace steps={steps} />}
            <div className="whitespace-pre-wrap break-words leading-relaxed">
              <span className="sr-only">Agent: </span>
              {content || (!done && <span className="text-muted">Thinking…</span>)}
            </div>
            {error && <p className="text-muted">{error}</p>}
            {citations.length > 0 && (
              <ul aria-label="Sources" className="flex flex-wrap gap-2">
                {citations.map((citation) => (
                  <li key={citation.id}>
                    <SourceChip {...citation} />
                  </li>
                ))}
              </ul>
            )}
            {/* Refusals and unknown answers cite nothing, so they get the contact CTA. */}
            {done && citations.length === 0 && <p>{emailLink}</p>}
          </div>
        ),
      )}
    </div>
  );
}
