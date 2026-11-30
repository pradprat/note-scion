"use client";

import { Plus } from "lucide-react";

/** The dashed column after the last lane. A div, not a section, so wide mode does not stretch it. */
export function AddLane({ onAdd }: { onAdd: () => void }) {
  return (
    <div className="w-64 shrink-0 self-stretch [@media(max-width:480px)]:w-60">
      <button
        type="button"
        onClick={onAdd}
        data-add-lane
        style={{ touchAction: "manipulation" }}
        className="flex h-11 w-full items-center justify-center gap-1.5 rounded-lg border border-dashed text-sm text-muted-foreground outline-none transition-colors duration-120 hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Plus aria-hidden size={14} />
        Add lane
      </button>
    </div>
  );
}
