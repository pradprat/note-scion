"use client";

import { useEffect } from "react";
import { Toaster } from "@/components/ui/sonner";
import { toasterReady } from "@/lib/toast";

/** The Toaster, mounted by the shell on the first toast (see src/lib/toast.ts). */
export default function LazyToaster() {
  // A parent's effect runs after its children's, so Sonner is already listening here.
  useEffect(() => toasterReady(), []);
  return <Toaster position="bottom-center" />;
}
