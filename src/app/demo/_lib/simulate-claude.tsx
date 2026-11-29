"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useHoldSaves, usePageStatus, useRevealNextChange } from "@/app/_components/page-view";
import { simulateClaudeEdit } from "./demo-store";

/** Long enough to click into the page and start typing, for a real conflict. */
const COUNTDOWN = 4;

/**
 * Stands in for Claude on the page that explains it, because no MCP client can reach a
 * demo that lives in the browser. After a short countdown it writes to the page through
 * the store, and the page takes it as it would a real MCP edit: the text appears, the
 * save status names Claude, and unsaved typing turns it into a conflict.
 *
 * The page holds its autosave through the countdown. Otherwise anything typed would save
 * in under a second and only typing in the very last moment would ever conflict.
 *
 * When the edit lands, the page scrolls to it and a sentence says where to look: the new
 * to-do, marked in the margin, and the status at the top that lists the change.
 */
export default function SimulateClaude({ pageId, placement = "end" }: { pageId: string; placement?: "top" | "end" }) {
  const [left, setLeft] = useState<number | null>(null);
  const [landed, setLanded] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const holdSaves = useHoldSaves();
  const reveal = useRevealNextChange();
  const status = usePageStatus();

  // Leaving the page (or resetting the demo) calls the edit off.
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
        {/* aria-disabled rather than disabled, so focus stays on the button while it waits. */}
        <Button
          variant="outline"
          size="sm"
          aria-disabled={waiting}
          onClick={start}
          className="aria-disabled:cursor-default aria-disabled:opacity-50 [@media(pointer:coarse)]:h-10"
        >
          Simulate an edit from Claude
        </Button>
        {/* Announced once; the count itself only changes on screen. */}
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
