"use client";

import { createPortal } from "react-dom";

/**
 * A polite live region for screen reader announcements, rendered on document.body rather than inside the
 * editor. A dialog hides the rest of the page from screen readers but keeps live regions visible; a live
 * region inside the editor makes it set aria-hidden on nodes inside ProseMirror's DOM, which redraws the
 * database block and closes the dialog it just opened.
 */
export function Announcer({ text }: { text: string }) {
  if (typeof document === "undefined") return null;
  return createPortal(
    <span role="status" aria-live="polite" className="sr-only">
      {text}
    </span>,
    document.body
  );
}
