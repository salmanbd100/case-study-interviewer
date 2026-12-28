export type TraceStep = { id: string; name: string; input: unknown; count?: number; isError?: boolean };

function outcome({ count, isError }: TraceStep) {
  if (count === undefined) return "running…";
  if (isError) return "failed";
  return count === 1 ? "1 result" : `${count} results`;
}

export function ToolTrace({ steps }: { steps: TraceStep[] }) {
  return (
    <details className="text-sm text-muted">
      <summary className="cursor-pointer">Tool trace ({steps.length})</summary>
      <ol className="mt-2 flex flex-col gap-1 border-l border-control pl-3 font-mono">
        {steps.map((step) => (
          <li key={step.id}>
            {step.name}({JSON.stringify(step.input)}) → {outcome(step)}
          </li>
        ))}
      </ol>
    </details>
  );
}
