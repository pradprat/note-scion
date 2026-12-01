"use client";

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from "react";

const SLOP_PX = 5;
const EDGE_PX = 56;
const STEP_PX = 10;
const OFF_BOARD_PX = 48;

export interface LaneDrag {
  name: string;
  /** Index the lane would take if dropped now; null when that is where it already is. */
  to: number | null;
  /** Where the insertion bar goes, in the board's own (scrolling) coordinates. */
  bar: number | null;
}

/**
 * Reorders the lanes of a board. Pointer events (mouse, touch and pen alike) drive a drag that starts on a
 * lane's grip, so it never shares a dataTransfer with the cards' HTML5 drag and never reacts to one.
 * The keyboard path: Enter or Space on the grip picks the lane up, the arrow keys, Home and End move it,
 * Enter or Space drops it and Esc puts it back.
 */
export function useLaneReorder(
  board: RefObject<HTMLElement | null>,
  names: string[],
  move: (name: string, to: number) => void,
  announce: (text: string) => void
) {
  const [drag, setDrag] = useState<LaneDrag | null>(null);
  const [grabbed, setGrabbed] = useState<string | null>(null);
  const ghost = useRef<HTMLDivElement>(null);
  const run = useRef<{ stop: () => void } | null>(null);
  const keep = useRef<string | null>(null);
  const origin = useRef(0);
  const keepTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const clearLater = () => {
    clearTimeout(keepTimer.current);
    keepTimer.current = setTimeout(() => (keep.current = null), 400);
  };
  const at = useRef({ x: 0, y: 0 });
  const latest = useRef({ names, move });
  latest.current = { names, move };

  const lanes = () => Array.from(board.current?.querySelectorAll<HTMLElement>("[data-lane]") ?? []);
  const place = (name: string) => {
    const from = latest.current.names.indexOf(name);
    return from < 0 ? `` : `position ${from + 1} of ${latest.current.names.length}`;
  };

  useEffect(
    () => () => {
      run.current?.stop();
      clearTimeout(keepTimer.current);
    },
    []
  );

  useLayoutEffect(() => {
    if (ghost.current) ghost.current.style.transform = `translate(${at.current.x + 12}px, ${at.current.y + 12}px)`;
  });

  // Moving a lane moves its DOM node and the browser may drop focus: put it back on the grip.
  useEffect(() => {
    const name = keep.current;
    if (!name) return;
    const grip = lanes().find((el) => el.dataset.lane === name)?.querySelector<HTMLElement>("[data-grip]");
    if (grip && document.activeElement !== grip) grip.focus({ preventScroll: true });
    keep.current = null;
  });

  const start = (event: PointerEvent<HTMLElement>, name: string) => {
    if (event.button !== 0 || !event.isPrimary) return;
    run.current?.stop();
    const { clientX: x0, clientY: y0, pointerId } = event;
    if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
    let begun = false;
    let who = name;
    const before = latest.current.names.slice();
    const index = before.indexOf(name);
    let x = x0;
    let y = y0;
    let frame = 0;

    // Pressing the grip commits an open rename first, so the name captured here can be stale: find the lane
    // again by its name, else by its place when the number of lanes has not changed.
    const resolve = () => {
      const now = latest.current.names;
      if (now.includes(who)) return who;
      const same = now.length === before.length && index >= 0 ? now[index] : undefined;
      if (same !== undefined && !before.includes(same)) who = same;
      return now.includes(who) ? who : null;
    };
    const compute = (): LaneDrag => {
      const els = lanes();
      resolve();
      const from = els.findIndex((el) => el.dataset.lane === who);
      let slot = 0;
      for (const el of els) {
        const box = el.getBoundingClientRect();
        if (x > box.left + box.width / 2) slot++;
      }
      const to = slot > from ? slot - 1 : slot;
      const edge = els[slot] ? els[slot].offsetLeft - 6 : els.length ? els[els.length - 1].offsetLeft + els[els.length - 1].offsetWidth + 6 : 0;
      return { name: who, to: from < 0 || to === from ? null : to, bar: from < 0 || to === from ? null : edge };
    };
    const refresh = () => {
      const next = compute();
      setDrag((prev) => (prev && prev.to === next.to && prev.bar === next.bar ? prev : next));
    };
    const outside = () => {
      const box = board.current?.getBoundingClientRect();
      return !box || y < box.top - OFF_BOARD_PX || y > box.bottom + OFF_BOARD_PX || x < box.left - OFF_BOARD_PX || x > box.right + OFF_BOARD_PX;
    };
    const place_ghost = () => {
      at.current = { x, y };
      if (ghost.current) ghost.current.style.transform = `translate(${x + 12}px, ${y + 12}px)`;
    };
    const tick = () => {
      const el = board.current;
      if (el && begun) {
        const box = el.getBoundingClientRect();
        const step = x < box.left + EDGE_PX ? -Math.min(1, (box.left + EDGE_PX - x) / EDGE_PX) : x > box.right - EDGE_PX ? Math.min(1, (x - (box.right - EDGE_PX)) / EDGE_PX) : 0;
        if (step) {
          el.scrollLeft += step * STEP_PX;
          refresh();
        }
      }
      frame = requestAnimationFrame(tick);
    };
    const onMove = (e: globalThis.PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      x = e.clientX;
      y = e.clientY;
      if (!begun) {
        if (Math.hypot(x - x0, y - y0) < SLOP_PX) return;
        begun = true;
        place_ghost();
        refresh();
        frame = requestAnimationFrame(tick);
        announce(`Moving lane ${who}`);
      }
      e.preventDefault();
      place_ghost();
      refresh();
    };
    const end = (drop: boolean) => {
      const fire = drop && begun && !outside();
      const next = begun ? compute() : null;
      const found = resolve() !== null;
      stop();
      if (fire && next?.to != null && found) {
        keep.current = who;
        clearLater();
        latest.current.move(who, next.to);
        announce(`Lane ${who} moved to position ${next.to + 1} of ${latest.current.names.length}`);
      } else if (begun) announce(fire && !found ? `Lane ${name} could not be moved` : `Lane ${who} not moved`);
    };
    const onUp = (e: globalThis.PointerEvent) => e.pointerId === pointerId && end(true);
    const onCancel = (e: globalThis.PointerEvent) => e.pointerId === pointerId && end(false);
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        end(false);
      }
    };
    const onMenu = (e: Event) => e.preventDefault();
    const onLost = () => end(false);
    const onHidden = () => document.hidden && end(false);
    const stop = () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("contextmenu", onMenu);
      window.removeEventListener("blur", onLost);
      document.removeEventListener("visibilitychange", onHidden);
      document.documentElement.style.removeProperty("user-select");
      run.current = null;
      setDrag(null);
    };
    window.addEventListener("pointermove", onMove, { passive: false });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("contextmenu", onMenu);
    window.addEventListener("blur", onLost);
    document.addEventListener("visibilitychange", onHidden);
    document.documentElement.style.setProperty("user-select", "none");
    run.current = { stop };
  };

  const key = (event: KeyboardEvent<HTMLElement>, name: string) => {
    const before = latest.current.names.slice();
    const index = before.indexOf(name);
    const last = latest.current.names.length - 1;
    if (grabbed !== name) {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        if (event.repeat) return;
        origin.current = index;
        setGrabbed(name);
        announce(`Lane ${name} picked up, ${place(name)}. Use the left and right arrow keys to move it, Enter to drop, Escape to put it back.`);
      }
      return;
    }
    const to =
      event.key === "ArrowLeft" ? index - 1 : event.key === "ArrowRight" ? index + 1 : event.key === "Home" ? 0 : event.key === "End" ? last : null;
    if (to !== null) {
      event.preventDefault();
      const target = Math.max(0, Math.min(last, to));
      if (target === index) {
        announce(`Lane ${name} is already ${index === 0 ? "first" : "last"}, ${place(name)}`);
        return;
      }
      keep.current = name;
      clearLater();
      latest.current.move(name, target);
      announce(`Lane ${name} moved to position ${target + 1} of ${last + 1}`);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (event.repeat) return;
      setGrabbed(null);
      announce(`Lane ${name} dropped, ${place(name)}`);
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      setGrabbed(null);
      if (index !== origin.current) {
        keep.current = name;
        clearLater();
        latest.current.move(name, origin.current);
      }
      announce(`Lane ${name} put back, position ${origin.current + 1} of ${last + 1}`);
    }
  };

  const blur = () => {
    if (keep.current) return;
    setGrabbed(null);
  };

  return { drag, grabbed, ghost, start, key, blur };
}
