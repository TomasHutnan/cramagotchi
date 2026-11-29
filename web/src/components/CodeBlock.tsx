/** A code block (TASK9 part 2): dark, monospace 13 px, line numbers, horizontal scroll, never wrapped. */
export function CodeBlock({ code, className = "" }: { code: string; className?: string }) {
  const lines = code.replace(/\n$/, "").split("\n");
  return (
    <pre
      className={`overflow-x-auto rounded-[12px] bg-[#1F1B16] py-3 font-mono text-[13px] leading-[1.55] text-[#F4EBDD] ${className}`}
      data-testid="code-block"
    >
      <code className="block min-w-max">
        {lines.map((line, i) => (
          <span key={i} className="flex">
            <span aria-hidden className="w-9 shrink-0 pr-3 text-right text-[#8A7F70] select-none">
              {i + 1}
            </span>
            <span className="pr-4 whitespace-pre">{line || " "}</span>
          </span>
        ))}
      </code>
    </pre>
  );
}
