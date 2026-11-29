"use client";

import { useEffect } from "react";
import { Toaster } from "@/components/ui/sonner";
import { toasterReady } from "@/lib/toast";

export default function LazyToaster() {
  useEffect(() => toasterReady(), []);
  return <Toaster position="bottom-center" />;
}
