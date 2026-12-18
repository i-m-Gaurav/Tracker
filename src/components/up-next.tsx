"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { toggleTopic } from "@/app/actions";

export type UpNextItem = { id: string; title: string; sectionTitle: string };

export function UpNext({ items }: { items: UpNextItem[] }) {
  const router = useRouter();
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  function markStudied(id: string) {
    setChecked((prev) => new Set(prev).add(id));
    setError(null);
    startTransition(async () => {
      try {
        await toggleTopic(id, true);
        router.refresh();
      } catch {
        setChecked((prev) => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
        setError("That didn't save. Check your connection and try again.");
      }
    });
  }

  return (
    <div>
      <ul className="divide-y divide-line">
        {items.map((item) => {
          const done = checked.has(item.id);
          return (
            <li key={item.id} className="flex items-start gap-3 py-3">
              <button
                type="button"
                onClick={() => markStudied(item.id)}
                disabled={done}
                aria-label={`Mark "${item.title}" as studied`}
                className={`mt-0.5 grid size-[22px] shrink-0 place-items-center rounded-[7px] border-[1.5px] transition-colors ${
                  done ? "border-iris bg-iris text-white" : "border-muted/50 bg-surface hover:border-iris"
                }`}
              >
                {done ? <Check className="size-3.5" strokeWidth={3} /> : null}
              </button>
              <div className="min-w-0">
                <p className={`leading-snug ${done ? "text-muted line-through" : ""}`}>{item.title}</p>
                <p className="mt-0.5 truncate text-[13px] text-muted">{item.sectionTitle}</p>
              </div>
            </li>
          );
        })}
      </ul>
      {error ? (
        <p role="alert" className="mt-2 text-sm text-rose">
          {error}
        </p>
      ) : null}
    </div>
  );
}
