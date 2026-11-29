"use client";

import { useSyncExternalStore } from "react";
import { toISODate } from "@/lib/dates";
import { titleText } from "@/lib/title-dates";

function subscribeDay(onChange: () => void): () => void {
  let timer: ReturnType<typeof setTimeout>;
  const schedule = () => {
    const now = new Date();
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 5);
    timer = setTimeout(() => {
      onChange();
      schedule();
    }, next.getTime() - now.getTime());
  };
  const onVisible = () => {
    if (document.visibilityState === "visible") onChange();
  };
  schedule();
  document.addEventListener("visibilitychange", onVisible);
  return () => {
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", onVisible);
  };
}

export function useNow(): Date | null {
  const day = useSyncExternalStore(
    subscribeDay,
    () => toISODate(new Date()),
    () => null
  );
  return day ? new Date() : null;
}

export function useTitle(title: string): string {
  return titleText(title, useNow());
}

export default function TitleText({ title }: { title: string }) {
  return <>{useTitle(title)}</>;
}
