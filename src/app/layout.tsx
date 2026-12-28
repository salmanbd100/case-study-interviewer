import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Case Study Interviewer",
  description: "Ask an AI agent about Salman Rahman's work, answered only from his published case studies.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
