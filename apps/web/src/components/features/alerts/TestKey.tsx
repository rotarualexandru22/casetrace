// A lettered key tying a rule's test to the transactions that count toward it.
export function TestKey({ letter }: { letter: string }) {
  return (
    <span className="relative inline-grid size-[1.125rem] shrink-0 place-items-center rounded-full border border-ink-secondary font-mono text-label leading-none font-medium text-ink-secondary">
      <span className="sr-only">test </span>
      {letter}
    </span>
  );
}
