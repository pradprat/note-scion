"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { Popover, PopoverTrigger } from "@/components/ui/popover";

// The emoji list and the grid are only needed once the popover opens, so they load then.
const IconPickerPanel = dynamic(() => import("./icon-picker-panel"), { ssr: false });

/** The page icon popover. `children` is the trigger (the icon itself, or "Add icon"). */
export default function IconPicker({
  open,
  onOpenChange,
  current,
  onPick,
  onRemove,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  current: string | null;
  onPick: (emoji: string) => void;
  onRemove: (() => void) | null;
  children: React.ReactNode;
}) {
  // Mounted from the first opening on, so closing still plays the popover's exit animation.
  const [wanted, setWanted] = useState(open);
  if (open && !wanted) setWanted(true);
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      {wanted && <IconPickerPanel open={open} current={current} onPick={onPick} onRemove={onRemove} />}
    </Popover>
  );
}
