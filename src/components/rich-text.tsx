import { Fragment } from "react";

/** Renders the small subset of Markdown quiz questions use: fenced code and `inline code`. */
export function RichText({ text, className = "" }: { text: string; className?: string }) {
  const blocks = text.split(/```[\w-]*\n?([\s\S]*?)```/g);
  return (
    <div className={`space-y-3 ${className}`}>
      {blocks.map((block, i) =>
        i % 2 === 1 ? (
          <pre key={i} className="overflow-x-auto rounded-xl border border-line bg-paper px-4 py-3 font-mono text-[13px] leading-relaxed text-ink">
            <code>{block.replace(/\n$/, "")}</code>
          </pre>
        ) : block.trim() ? (
          <p key={i} className="whitespace-pre-line">
            <Inline text={block.trim()} />
          </p>
        ) : null,
      )}
    </div>
  );
}

export function Inline({ text }: { text: string }) {
  const parts = text.split(/`([^`]+)`/g);
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <code key={i} className="rounded-md bg-ink/10 px-1.5 py-0.5 font-mono text-[0.88em]">
            {part}
          </code>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        ),
      )}
    </>
  );
}
