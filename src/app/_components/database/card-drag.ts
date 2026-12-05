"use client";

import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type RefObject } from "react";

const SLOP_PX = 5;
const HOLD_MS = 250;
const EDGE_PX = 56;
const STEP_PX = 12;
const OFF_BOARD_PX = 48;

export interface CardDrag {
  id: string;
  title: string;
  /** Where the card would land now: the lane (null is the "No ..." lane) and the card it would go before. */
  column: string | null;
  before: string | null;
  /** The card's size when it was picked up, for the placeholder and the floating copy. */
  width: number;
  height: number;
}

type Spot = { column: string | null; before: string | null };

/**
 * Moves cards between and within lanes. Pointer events drive it, so mouse, pen and touch all work: a mouse
 * or pen picks a card up once it moves a few pixels, a finger once it has held still for a moment (a quick
 * swipe still scrolls the page or the board). While a card is up, a dashed slot of the card's own height
 * shows where it will land; the slot is never under the pointer's decision point, so it cannot flicker.
 * Esc, a lost window or dropping far off the board puts the card back.
 */
export function useCardDrag(
  board: RefObject<HTMLElement | null>,
  move: (id: string, column: string | null, before: string | null) => void,
  laneName: (column: string | null) => string,
  announce: (text: string) => void
) {
  const [drag, setDrag] = useState<CardDrag | null>(null);
  const ghost = useRef<HTMLDivElement>(null);
  const run = useRef<{ stop: () => void } | null>(null);
  const at = useRef({ x: 0, y: 0 });
  const latest = useRef({ move, laneName });
  latest.current = { move, laneName };

  useEffect(() => () => run.current?.stop(), []);

  useLayoutEffect(() => {
    if (ghost.current) ghost.current.style.transform = `translate(${at.current.x}px, ${at.current.y}px)`;
  });

  const start = (event: PointerEvent<HTMLElement>, id: string, title: string) => {
    if (event.button !== 0 || !event.isPrimary) return;
    run.current?.stop();
    const card = event.currentTarget.closest<HTMLElement>("[data-card]");
    if (!card) return;
    const { clientX: x0, clientY: y0, pointerId, pointerType } = event;
    const touch = pointerType === "touch";
    const grab = card.getBoundingClientRect();
    const offset = { x: x0 - grab.left, y: y0 - grab.top };
    let begun = false;
    let x = x0;
    let y = y0;
    let frame = 0;
    let origin: Spot | null = null;
    let hold: ReturnType<typeof setTimeout> | undefined;

    const compute = (): Spot | null => {
      const el = board.current;
      if (!el) return null;
      const box = el.getBoundingClientRect();
      if (y < box.top - OFF_BOARD_PX || y > box.bottom + OFF_BOARD_PX || x < box.left - OFF_BOARD_PX || x > box.right + OFF_BOARD_PX) {
        return null;
      }
      let lane: HTMLElement | null = null;
      let best = Infinity;
      for (const candidate of Array.from(el.querySelectorAll<HTMLElement>("[data-column]"))) {
        const r = candidate.getBoundingClientRect();
        const distance = x < r.left ? r.left - x : x > r.right ? x - r.right : 0;
        if (distance < best) {
          best = distance;
          lane = candidate;
        }
      }
      if (!lane) return null;
      const cards = Array.from(lane.querySelectorAll<HTMLElement>("[data-card]")).filter((c) => c.dataset.card !== id);
      const next = cards.find((c) => {
        const r = c.getBoundingClientRect();
        return y < r.top + r.height / 2;
      });
      return { column: lane.dataset.column || null, before: next?.dataset.card ?? null };
    };

    const place = () => {
      at.current = { x: x - offset.x, y: y - offset.y };
      if (ghost.current) ghost.current.style.transform = `translate(${at.current.x}px, ${at.current.y}px)`;
    };

    const refresh = () => {
      const target = compute() ?? origin;
      if (!target) return;
      setDrag((prev) =>
        prev && prev.column === target.column && prev.before === target.before ? prev : prev && { ...prev, ...target }
      );
    };

    const begin = () => {
      clearTimeout(hold);
      origin = compute();
      if (!origin) return stop();
      begun = true;
      document.documentElement.style.setProperty("user-select", "none");
      place();
      setDrag({ id, title, ...origin, width: grab.width, height: grab.height });
      frame = requestAnimationFrame(tick);
      announce(`Moving ${title}. Esc puts it back.`);
    };

    const scroller = () => board.current?.closest("main") ?? document.scrollingElement;
    const speed = (near: number, far: number, at: number) =>
      at < near + EDGE_PX ? -Math.min(1, (near + EDGE_PX - at) / EDGE_PX) : at > far - EDGE_PX ? Math.min(1, (at - (far - EDGE_PX)) / EDGE_PX) : 0;

    const tick = () => {
      const el = board.current;
      let moved = false;
      if (el) {
        const box = el.getBoundingClientRect();
        const sideways = speed(box.left, box.right, x);
        if (sideways && y > box.top - OFF_BOARD_PX && y < box.bottom + OFF_BOARD_PX) {
          const before = el.scrollLeft;
          el.scrollLeft += sideways * STEP_PX;
          moved ||= el.scrollLeft !== before;
        }
      }
      const page = scroller();
      if (page) {
        const box = page === document.scrollingElement ? { top: 0, bottom: window.innerHeight } : page.getBoundingClientRect();
        const upDown = speed(box.top, box.bottom, y);
        if (upDown) {
          const before = page.scrollTop;
          page.scrollTop += upDown * STEP_PX;
          moved ||= page.scrollTop !== before;
        }
      }
      if (moved) refresh();
      frame = requestAnimationFrame(tick);
    };

    const onMove = (e: globalThis.PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      x = e.clientX;
      y = e.clientY;
      if (!begun) {
        if (Math.hypot(x - x0, y - y0) < SLOP_PX) return;
        // A finger that moves before the hold is up is scrolling, not dragging.
        if (touch) return stop();
        begin();
        if (!begun) return;
      }
      e.preventDefault();
      place();
      refresh();
    };

    // Once a finger has picked a card up, the page must not scroll under it.
    const onTouchMove = (e: TouchEvent) => {
      if (begun && e.cancelable) e.preventDefault();
    };

    const swallowClick = () => {
      const eat = (e: MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
      };
      window.addEventListener("click", eat, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", eat, { capture: true }), 0);
    };

    const end = (drop: boolean) => {
      const wasBegun = begun;
      const target = drop && wasBegun ? compute() : null;
      const from = origin;
      stop();
      if (!wasBegun) return;
      swallowClick();
      const same = target && from && target.column === from.column && target.before === from.before;
      if (target && !same) {
        latest.current.move(id, target.column, target.before);
        announce(`${title} moved to ${latest.current.laneName(target.column)}`);
      } else {
        announce(target ? `${title} dropped where it was` : `${title} not moved`);
      }
    };

    const onUp = (e: globalThis.PointerEvent) => e.pointerId === pointerId && end(true);
    const onCancel = (e: globalThis.PointerEvent) => e.pointerId === pointerId && end(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && begun) {
        e.preventDefault();
        e.stopPropagation();
        end(false);
      }
    };
    const onMenu = (e: Event) => e.preventDefault();
    const onLost = () => end(false);
    const onHidden = () => document.hidden && end(false);

    const stop = () => {
      clearTimeout(hold);
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("touchmove", onTouchMove);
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
    window.addEventListener("blur", onLost);
    document.addEventListener("visibilitychange", onHidden);
    if (touch) {
      window.addEventListener("touchmove", onTouchMove, { passive: false });
      window.addEventListener("contextmenu", onMenu);
      hold = setTimeout(begin, HOLD_MS);
    }
    run.current = { stop };
  };

  return { drag, ghost, start };
}
