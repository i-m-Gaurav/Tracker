import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

const BUTTON =
  "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-[15px] font-semibold transition-colors disabled:opacity-50";
const VARIANTS = {
  primary: "bg-iris text-paper hover:bg-iris-deep",
  quiet: "border border-line bg-surface text-ink hover:border-iris hover:text-iris",
};

export function ButtonLink({ variant = "primary", className = "", ...props }: ComponentProps<typeof Link> & { variant?: keyof typeof VARIANTS }) {
  return <Link {...props} className={`${BUTTON} ${VARIANTS[variant]} ${className}`} />;
}

export function Button({ variant = "primary", className = "", ...props }: ComponentProps<"button"> & { variant?: keyof typeof VARIANTS }) {
  return <button type="button" {...props} className={`${BUTTON} ${VARIANTS[variant]} ${className}`} />;
}

export function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-line bg-surface p-5 sm:p-6 ${className}`}>{children}</section>;
}

export function Bar({ value, className = "" }: { value: number; className?: string }) {
  return (
    <div className={`h-1.5 overflow-hidden rounded-full bg-heat-0 ${className}`}>
      <div className="h-full rounded-full bg-iris transition-[width] duration-500" style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    </div>
  );
}

/** Shown when the database can't be reached, instead of a blank page. */
export function LoadError({ error }: { error: unknown }) {
  const detail = error instanceof Error ? error.message : "Unknown error";
  return (
    <Panel className="max-w-xl">
      <h1 className="text-2xl font-semibold">The database isn’t reachable</h1>
      <p className="mt-2 text-muted">
        Check that MONGODB_URI is set where this app is hosted, and that MongoDB Atlas allows connections from it (Network Access).
      </p>
      <p className="mt-3 break-words rounded-lg bg-paper px-3 py-2 font-mono text-xs text-muted">{detail}</p>
    </Panel>
  );
}
