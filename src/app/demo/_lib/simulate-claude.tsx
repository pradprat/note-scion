"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useHoldSaves, usePageStatus, useRevealNextChange } from "@/app/_components/page-view";
import { simulateClaudeEdit } from "./demo-store";

const COUNTDOWN = 4;

export default function SimulateClaude({ pageId, placement = "end" }: { pageId: string; placement?: "top" | "end" }) {
  const [left, setLeft] = useState<number | null>(null);
  const [landed, setLanded] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const holdSaves = useHoldSaves();
  const reveal = useRevealNextChange();
  const status = usePageStatus();

  useEffect(
    () => () => {
      if (!timer.current) return;
      clearInterval(timer.current);
      holdSaves(false);
    },
    [holdSaves]
  );

  const start = () => {
    if (timer.current) return;
    let count = COUNTDOWN;
    setLeft(count);
    setLanded(false);
    holdSaves(true);
    timer.current = setInterval(() => {
      count -= 1;
      if (count > 0) {
        setLeft(count);
        return;
      }
      if (timer.current) clearInterval(timer.current);
      timer.current = null;
      setLeft(null);
      reveal();
      void simulateClaudeEdit(pageId).finally(() => {
        holdSaves(false);
        setLanded(true);
      });
    }, 1000);
  };

  const waiting = left !== null;

  return (
    <aside
      aria-label="Demo"
      className={cn("text-sm", placement === "top" ? "mb-8 border-b pb-6" : "mt-10 border-t pt-6")}
    >
      <p className="mb-4 max-w-[65ch] text-muted-foreground [text-wrap:pretty]">
        This demo can&apos;t reach Claude, so this button plays its part. It adds a to-do to the end of this page,
        as Claude would over MCP. To see a conflict, type something on the page while it counts down.
      </p>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Button
          variant="outline"
          size="sm"
          aria-disabled={waiting}
          onClick={start}
          className="aria-disabled:cursor-default aria-disabled:opacity-50 [@media(pointer:coarse)]:h-10"
        >
          Simulate an edit from Claude
        </Button>
        <span aria-live="polite" className="min-w-0 flex-1 basis-64 text-muted-foreground tabular-nums [text-wrap:pretty]">
          {waiting ? (
            <>
              Claude edits this page in <span aria-hidden>{left}…</span>
              <span className="sr-only">a few seconds</span>
            </>
          ) : landed && status === "conflict" ? (
            "Claude added a to-do while you were typing. Choose what to keep in the bar at the top."
          ) : landed && status === "saved" ? (
            <>
              Claude added a to-do at the end, marked in the margin. The status at the top now says “Claude edited”:
              open it to see the change.
            </>
          ) : null}
        </span>
      </div>
    </aside>
  );
}
