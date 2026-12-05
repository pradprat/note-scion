"use client";

import { useState } from "react";
import { ArrowLeft, ArrowRight, Check, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { STATUS_GROUPS, type StatusGroup } from "@/lib/database-model";
import { StatusIcon } from "./cells";
import { GROUP_LABELS, ITEM } from "./property-menu";

const SECTION = "mt-1 border-t pt-1";

/** The ⋯ menu on a board lane: rename, where a status lane sits, move it left or right, delete it. */
export function LaneMenu({
  name,
  group,
  index,
  count,
  onRename,
  onGroup,
  onMove,
  onDelete,
}: {
  name: string;
  /** The lane's status group, or undefined for a select lane. */
  group: StatusGroup | undefined;
  index: number;
  count: number;
  onRename: () => void;
  onGroup: (group: StatusGroup) => void;
  onMove: (by: -1 | 1) => void;
  onDelete: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const pick = (action: () => void) => () => {
    setOpen(false);
    action();
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`Lane ${name} options`}
          title="Lane options"
          className={cn(
            "flex h-7 w-7 shrink-0 items-center justify-center rounded text-muted-foreground opacity-0 outline-none transition-opacity duration-120 hover:bg-accent hover:text-foreground focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring group-hover/lane:opacity-100 data-[state=open]:bg-accent data-[state=open]:opacity-100 [@media(hover:none)]:opacity-100 [@media(pointer:coarse)]:h-10 [@media(pointer:coarse)]:w-10"
          )}
        >
          <MoreHorizontal aria-hidden size={14} />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-52 p-1"
        aria-label={`Lane ${name}`}
        onCloseAutoFocus={(event) => {
          // Renaming puts focus in the lane's name field; don't pull it back to the ⋯ button.
          if (renaming) {
            event.preventDefault();
            setRenaming(false);
            onRename();
          }
        }}
      >
        <button
          type="button"
          className={ITEM}
          onClick={() => {
            setRenaming(true);
            setOpen(false);
          }}
        >
          <Pencil aria-hidden size={14} className="text-muted-foreground" />
          Rename
        </button>
        {group !== undefined && (
          <div role="group" aria-label="Shows as" className={SECTION}>
            <p className="px-2 pb-1 pt-0.5 text-xs text-muted-foreground">Shows as</p>
            {STATUS_GROUPS.map((g) => (
              <button
                key={g}
                type="button"
                aria-pressed={g === group}
                className={ITEM}
                onClick={pick(() => onGroup(g))}
              >
                <StatusIcon group={g} />
                <span className="flex-1">{GROUP_LABELS[g]}</span>
                {g === group && <Check aria-hidden size={14} />}
              </button>
            ))}
          </div>
        )}
        <div className={SECTION}>
          <button type="button" className={cn(ITEM, "disabled:pointer-events-none disabled:opacity-50")} disabled={index === 0} onClick={pick(() => onMove(-1))}>
            <ArrowLeft aria-hidden size={14} className="text-muted-foreground" />
            Move left
          </button>
          <button
            type="button"
            className={cn(ITEM, "disabled:pointer-events-none disabled:opacity-50")}
            disabled={index === count - 1}
            onClick={pick(() => onMove(1))}
          >
            <ArrowRight aria-hidden size={14} className="text-muted-foreground" />
            Move right
          </button>
        </div>
        <div className={SECTION}>
          <button type="button" className={cn(ITEM, "text-destructive hover:text-destructive focus-visible:text-destructive")} onClick={pick(onDelete)}>
            <Trash2 aria-hidden size={14} />
            Delete lane
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
