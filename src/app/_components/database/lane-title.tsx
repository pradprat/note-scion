"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { cn } from "@/lib/utils";

const TAP_GAP_MS = 350;
const TAP_SLOP_PX = 24;

function useDoubleTap(onDouble: () => void) {
  const last = useRef<{ at: number; x: number; y: number } | null>(null);
  return (event: PointerEvent) => {
    if (event.pointerType === "mouse") return;
    const now = Date.now();
    const before = last.current;
    if (before && now - before.at <= TAP_GAP_MS && Math.hypot(event.clientX - before.x, event.clientY - before.y) <= TAP_SLOP_PX) {
      last.current = null;
      onDouble();
    } else {
      last.current = { at: now, x: event.clientX, y: event.clientY };
    }
  };
}

/**
 * `fresh` is a lane that does not exist yet: it opens in edit mode, Enter or tapping away creates it
 * (even with the suggested name, unless the window itself lost focus), Esc or an empty name calls
 * `onCancel` and nothing is left behind.
 */
export function LaneTitle({
  name,
  onRename,
  onCancel,
  editSignal = 0,
}: {
  name: string;
  /** Bumping this number opens the name for editing, as the lane menu's Rename does. */
  editSignal?: number;
  onRename: (to: string, how: "enter" | "escape" | "blur") => void;
  onCancel?: (how: "enter" | "escape" | "blur") => void;
}) {
  const fresh = onCancel !== undefined;
  const [editing, setEditing] = useState(fresh);
  const [draft, setDraft] = useState(name);
  const open = useRef(fresh);
  const text = useRef(name);
  const box = useRef<HTMLDivElement>(null);

  const start = () => {
    if (open.current) return;
    open.current = true;
    text.current = name;
    setDraft(name);
    setEditing(true);
  };

  const finish = (how: "enter" | "escape" | "blur") => {
    if (!open.current) return;
    open.current = false;
    setEditing(false);
    const next = text.current.trim();
    // A new lane is created by a blur only if the user typed a name or is still on the page: a window or
    // tab that loses focus (or a phone keyboard that closes with it) must not leave a lane behind.
    const quiet = fresh && how === "blur" && next === name && !document.hasFocus();
    if (how !== "escape" && next && !quiet && (fresh || next !== name)) onRename(next, how);
    else if (fresh) onCancel(how);
    if (how !== "blur" && !fresh) requestAnimationFrame(() => box.current?.querySelector<HTMLElement>("button")?.focus());
  };

  const seen = useRef(editSignal);
  useEffect(() => {
    const bumped = editSignal > seen.current;
    seen.current = editSignal;
    if (bumped) start();
  });

  const tap = useDoubleTap(start);

  if (editing) {
    return (
      <div ref={box} className="min-w-0 flex-1">
        <input
          autoFocus
          value={draft}
          aria-label={`Rename lane ${name}`}
          onFocus={(event) => event.currentTarget.select()}
          onChange={(event) => {
            text.current = event.target.value;
            setDraft(event.target.value);
          }}
          onBlur={() => finish("blur")}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              if (!event.repeat) finish("enter");
            } else if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              finish("escape");
            }
          }}
          className="h-7 w-full min-w-0 text-ellipsis rounded bg-background px-1 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:text-base"
        />
      </div>
    );
  }

  return (
    <div ref={box} data-lane-title className="min-w-0 flex-1">
      <div role="heading" aria-level={2} className="min-w-0 text-sm font-medium">
        <button
          type="button"
          aria-label={`Rename lane ${name}. Press Enter or F2, or double-tap`}
          aria-keyshortcuts="Enter F2"
          onPointerUp={tap}
          onDoubleClick={start}
          onKeyDown={(event) => {
            if (event.key === "F2" || event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              if (!event.repeat) start();
            }
          }}
          style={{ touchAction: "manipulation" }}
          className={cn(
            "block w-full min-w-0 cursor-text select-none truncate rounded px-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring",
            "[@media(pointer:coarse)]:min-h-11"
          )}
        >
          {name}
        </button>
      </div>
    </div>
  );
}
