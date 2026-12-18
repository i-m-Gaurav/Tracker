"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Minus, Plus } from "lucide-react";
import { updateSettings } from "@/app/actions";

export function GoalStepper({ goal }: { goal: number }) {
  const router = useRouter();
  const [value, setValue] = useState(goal);
  const [, startTransition] = useTransition();

  function change(delta: number) {
    const next = Math.min(30, Math.max(1, value + delta));
    if (next === value) return;
    setValue(next);
    startTransition(async () => {
      await updateSettings({ dailyGoal: next });
      router.refresh();
    });
  }

  const button = "grid size-6 place-items-center rounded-md border border-line text-muted hover:border-iris hover:text-iris";
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] text-muted">
      Daily goal
      <button type="button" className={button} onClick={() => change(-1)} aria-label="Lower daily goal">
        <Minus className="size-3" />
      </button>
      <span className="tabular w-4 text-center font-semibold text-ink">{value}</span>
      <button type="button" className={button} onClick={() => change(1)} aria-label="Raise daily goal">
        <Plus className="size-3" />
      </button>
    </span>
  );
}
