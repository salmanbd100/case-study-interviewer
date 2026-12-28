export const STARTER_QUESTIONS = [
  "How did you cut form rendering latency by 40%?",
  "How do you use AI agents in your work?",
  "What did you build on the energy analytics platform?",
  "How do you make architecture decisions?",
] as const;

export function StarterQuestions({ onPick }: { onPick: (question: string) => void }) {
  return (
    <ul aria-label="Suggested questions" className="border-t border-line">
      {STARTER_QUESTIONS.map((question) => (
        <li key={question} className="border-b border-line">
          <button
            type="button"
            onClick={() => onPick(question)}
            className="w-full cursor-pointer py-3 text-left text-accent hover:underline"
          >
            {question}
          </button>
        </li>
      ))}
    </ul>
  );
}
