export type Message = { id: number; role: "user" | "assistant"; content: string };

export function MessageList({ messages, busy }: { messages: Message[]; busy: boolean }) {
  return (
    // Live announcements are off here so screen readers do not read every token; Chat announces the finished reply.
    <div role="log" aria-label="Conversation" aria-live="off" aria-busy={busy} className="flex flex-col gap-6">
      {messages.map(({ id, role, content }) => (
        <div
          key={id}
          className={
            role === "user"
              ? "max-w-[85%] self-end whitespace-pre-wrap break-words rounded-2xl rounded-br-sm bg-accent px-4 py-2 text-on-accent"
              : "max-w-prose self-start whitespace-pre-wrap break-words leading-relaxed"
          }
        >
          <span className="sr-only">{role === "user" ? "You: " : "Agent: "}</span>
          {content || <span className="text-muted">Thinking…</span>}
        </div>
      ))}
    </div>
  );
}
