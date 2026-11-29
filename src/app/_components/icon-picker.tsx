"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { Popover, PopoverTrigger } from "@/components/ui/popover";

const IconPickerPanel = dynamic(() => import("./icon-picker-panel"), { ssr: false });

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
  const [wanted, setWanted] = useState(open);
  if (open && !wanted) setWanted(true);
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      {wanted && <IconPickerPanel open={open} current={current} onPick={onPick} onRemove={onRemove} />}
    </Popover>
  );
}
