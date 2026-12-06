import type { MutableRefObject } from "react";

export type FocusMemory = MutableRefObject<HTMLElement | null>;

export function rememberFocus(memory: FocusMemory) {
  const active = document.activeElement;
  memory.current = active instanceof HTMLElement && active !== document.body ? active : null;
}

export function returnFocus(memory: FocusMemory, event: Event) {
  event.preventDefault();
  const active = document.activeElement;
  if (active && active !== document.body) return;
  const target = memory.current;
  memory.current = null;
  if (target?.isConnected) target.focus({ preventScroll: true });
}
