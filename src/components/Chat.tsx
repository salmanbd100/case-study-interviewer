"use client";

import { useEffect, useRef, useState } from "react";
import { streamMockReply } from "@/lib/mock-reply";
import { MessageList, type Message } from "./MessageList";
import { StarterQuestions } from "./StarterQuestions";

/** SPEC.md section 8. */
const MAX_LENGTH = 500;

export function Chat({ tokenDelayMs }: { tokenDelayMs?: number }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const nextId = useRef(0);
  const input = useRef<HTMLTextAreaElement>(null);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (messages.length) end.current?.scrollIntoView?.({ block: "end" });
  }, [messages]);

  async function send(text: string) {
    const question = text.trim();
    if (!question || busy) return;

    const replyId = nextId.current + 1;
    setMessages((previous) => [
      ...previous,
      { id: nextId.current, role: "user", content: question },
      { id: replyId, role: "assistant", content: "" },
    ]);
    nextId.current += 2;
    setDraft("");
    setBusy(true);
    setAnnouncement("");
    input.current?.focus();

    let reply = "";
    for await (const token of streamMockReply(tokenDelayMs)) {
      reply += token;
      const content = reply;
      setMessages((previous) => previous.map((m) => (m.id === replyId ? { ...m, content } : m)));
    }
    setAnnouncement(reply);
    setBusy(false);
  }

  return (
    <div className="flex flex-1 flex-col gap-8">
      {messages.length === 0 && <StarterQuestions onPick={send} />}
      <div className="flex-1">
        <MessageList messages={messages} busy={busy} />
        <div ref={end} className="scroll-mb-40" />
      </div>
      <p role="status" className="sr-only">
        {announcement}
      </p>

      <form
        className="sticky bottom-0 bg-background pb-4 pt-2"
        onSubmit={(event) => {
          event.preventDefault();
          void send(draft);
        }}
      >
        <label htmlFor="question" className="sr-only">
          Your question
        </label>
        <div className="flex items-end gap-2 rounded-2xl border border-control p-2 focus-within:border-accent focus-within:ring-1 focus-within:ring-accent">
          <textarea
            id="question"
            ref={input}
            rows={2}
            maxLength={MAX_LENGTH}
            value={draft}
            placeholder="Ask about my work"
            className="flex-1 resize-none bg-transparent px-2 py-1 placeholder:text-muted focus-visible:outline-none"
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                void send(draft);
              }
            }}
          />
          <button
            type="submit"
            disabled={busy || !draft.trim()}
            className="cursor-pointer rounded-xl bg-accent px-4 py-2 font-medium text-on-accent disabled:cursor-default disabled:opacity-50"
          >
            Send
          </button>
        </div>
        <p className="mt-2 text-sm text-muted">AI answering from Salman&apos;s published work. It can make mistakes.</p>
      </form>
    </div>
  );
}
