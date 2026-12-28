import { Chat } from "@/components/Chat";
import { CONTACT } from "@/lib/contact";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-8 px-5 pt-10 sm:pt-16">
      <header className="flex flex-col gap-3">
        <h1 className="font-display text-4xl font-semibold tracking-tight sm:text-5xl">Ask about Salman&apos;s work</h1>
        <p className="max-w-prose text-muted">
          Senior software engineer in React, TypeScript and AI agents. You can also{" "}
          <a className="text-accent underline underline-offset-4" href={`mailto:${CONTACT.email}`}>
            email Salman
          </a>
          .
        </p>
      </header>
      <Chat />
    </main>
  );
}
