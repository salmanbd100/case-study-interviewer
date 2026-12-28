"use client";

import { useEffect, useRef, useState } from "react";
import { readEvents, textBeforeTool, type ChatEvent, type ErrorCode } from "@/lib/events";
import { toHistory } from "@/lib/history";
import { MessageList, type Message } from "./MessageList";
import { StarterQuestions } from "./StarterQuestions";

/** SPEC.md section 8. */
const MAX_LENGTH = 500;

const FAILED = "Something went wrong. Please try again.";
const ERRORS: Partial<Record<ErrorCode, string>> = {
  rate_limited: "Too many questions just now. Please wait a minute and try again.",
  daily_limit: "You've reached today's question limit. Please email me directly.",
  budget_exhausted: "Daily limit reached. Please email me directly.",
  unavailable: "The agent is not available right now.",
};
/** Asking again today cannot succeed after these. */
const FINAL: ErrorCode[] = ["daily_limit", "budget_exhausted"];

async function errorCode(response: Response): Promise<ErrorCode | undefined> {
  const body: { code?: ErrorCode } | null = await response.json().catch(() => null);
  return body?.code;
}

function apply(message: Message, event: ChatEvent): Message {
  switch (event.type) {
    case "token":
      return { ...message, content: message.content + event.text };
    case "tool_call":
      return {
        ...message,
        content: textBeforeTool(message.content, event.name),
        steps: [...message.steps, { id: event.id, name: event.name, input: event.input }],
      };
    case "tool_result": {
      const { id, count, isError } = event;
      return { ...message, steps: message.steps.map((s) => (s.id === id ? { ...s, count, isError } : s)) };
    }
    case "citation":
      return { ...message, citations: [...message.citations, event] };
    case "error":
      return { ...message, error: event.message, done: true };
    case "done":
      return { ...message, done: true };
  }
}

export function Chat() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [closed, setClosed] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const nextId = useRef(0);
  const input = useRef<HTMLTextAreaElement>(null);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (messages.length) end.current?.scrollIntoView?.({ block: "end" });
  }, [messages]);

  async function send(text: string) {
    const question = text.trim();
    if (!question || busy || closed) return;

    const history = toHistory(messages, question);
    const replyId = nextId.current + 1;
    let reply: Message = { id: replyId, role: "assistant", content: "", steps: [], citations: [], done: false };
    setMessages((previous) => [
      ...previous,
      { id: replyId - 1, role: "user", content: question, steps: [], citations: [], done: true },
      reply,
    ]);
    nextId.current += 2;
    setDraft("");
    setBusy(true);
    setAnnouncement("");
    input.current?.focus();

    const update = (event: ChatEvent) => {
      reply = apply(reply, event);
      const next = reply;
      setMessages((previous) => previous.map((m) => (m.id === replyId ? next : m)));
    };

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history }),
      });
      if (!response.ok || !response.body) {
        const code = await errorCode(response);
        update({ type: "error", message: (code && ERRORS[code]) ?? FAILED });
        if (code && FINAL.includes(code)) setClosed(true);
      } else {
        for await (const event of readEvents(response.body)) update(event);
        if (!reply.done) update({ type: "error", message: FAILED });
      }
    } catch {
      update({ type: "error", message: FAILED });
    } finally {
      setAnnouncement(reply.error ?? reply.content);
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-1 flex-col gap-8">
      {messages.length === 0 && (
        <div className="flex flex-col gap-4">
          <StarterQuestions onPick={send} />
          <p className="text-sm text-muted">
            Questions go to Anthropic&apos;s Claude and are not stored here. A hash of your IP address is kept for up to a
            day to limit use.
          </p>
        </div>
      )}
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
            disabled={closed}
            placeholder={closed ? "No more questions today" : "Ask about my work"}
            className="flex-1 resize-none bg-transparent px-2 py-1 placeholder:text-muted focus-visible:outline-none disabled:cursor-not-allowed"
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
            disabled={busy || closed || !draft.trim()}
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
