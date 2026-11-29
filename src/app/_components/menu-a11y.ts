"use client";

import { useEffect, useRef } from "react";

/**
 * The "/", "@" and Turn into menus leave focus in the text, so a screen reader would not
 * hear the arrow keys move through them. While one is open, the text it belongs to (the
 * focused editor or title) points at the list and at the highlighted option, the pattern
 * for a text box with a list of suggestions. Everything is taken off again when the menu
 * closes.
 *
 * `active` is the highlighted option's index, or null when the list is empty. Options get
 * their ids from `optionId(listId, index)`.
 */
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
