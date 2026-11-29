"use client";

import { useEffect, useRef } from "react";

export function useOwnedListbox(listId: string, active: number | null) {
  const owner = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const focused = document.activeElement;
    if (!(focused instanceof HTMLElement) || !focused.isContentEditable) return;
    owner.current = focused;
    focused.setAttribute("aria-controls", listId);
    focused.setAttribute("aria-autocomplete", "list");
    return () => {
      focused.removeAttribute("aria-controls");
      focused.removeAttribute("aria-autocomplete");
      focused.removeAttribute("aria-activedescendant");
      owner.current = null;
    };
  }, [listId]);

  useEffect(() => {
    const element = owner.current;
    if (!element) return;
    if (active === null) element.removeAttribute("aria-activedescendant");
    else element.setAttribute("aria-activedescendant", optionId(listId, active));
  }, [listId, active]);
}

export const optionId = (listId: string, index: number) => `${listId}-option-${index}`;
