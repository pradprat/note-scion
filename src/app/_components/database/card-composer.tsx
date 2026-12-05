"use client";

import { useRef, useState } from "react";

/**
 * The inline field at the bottom of a lane for adding cards by name. Enter adds the card and keeps the
 * field open for the next one; Enter on an empty field or Esc closes it; tapping away adds what was typed.
 */
export function CardComposer({
  lane,
  onAdd,
  onClose,
}: {
  lane: string;
  onAdd: (name: string) => void;
  onClose: (how: "enter" | "escape" | "blur") => void;
}) {
  const [text, setText] = useState("");
  const done = useRef(false);

  const close = (how: "enter" | "escape" | "blur") => {
    if (done.current) return;
    done.current = true;
    onClose(how);
  };

  return (
    <input
      autoFocus
      value={text}
      aria-label={`New card in ${lane}`}
      placeholder="Type a name…"
      enterKeyHint="enter"
      onChange={(event) => setText(event.target.value)}
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing) return;
        if (event.key === "Enter") {
          event.preventDefault();
          if (event.repeat) return;
          const name = text.trim();
          if (!name) return close("enter");
          onAdd(name);
          setText("");
        } else if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          close("escape");
        }
      }}
      onBlur={() => {
        const name = text.trim();
        if (name && !done.current) onAdd(name);
        close("blur");
      }}
      className="h-auto w-full rounded-md border bg-background px-2.5 py-2 text-sm leading-snug outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring [@media(pointer:coarse)]:text-base"
    />
  );
}
