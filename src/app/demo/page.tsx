"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import EmptyState from "../_components/empty-state";
import PageView from "../_components/page-view";
import TopBar from "../_components/top-bar";
import { claudePageId, DEMO_BASE, demoHref, firstRootId, peekPage, subscribe } from "./_lib/demo-store";
import SimulateClaude from "./_lib/simulate-claude";

/**
 * `/demo?page=<id>` shows that page; plain `/demo` opens the first one, as the real
 * workspace does.
 */
export default function DemoPage() {
  const id = useSearchParams().get("page");
  return id ? <OpenPage id={id} /> : <FirstPage />;
}

const NARROW = "(max-width: 639px)";
const watchNarrow = (listener: () => void) => {
  const query = window.matchMedia(NARROW);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
};

function OpenPage({ id }: { id: string }) {
  const read = useCallback(() => peekPage(id), [id]);
  // A save from another tab arrives here as a newer copy; the page view handles it.
  const page = useSyncExternalStore(subscribe, read, read);
  // On a phone the button sits under the title, where it's seen without scrolling; the
  // page then scrolls down to the to-do it adds.
  const narrow = useSyncExternalStore(watchNarrow, () => window.matchMedia(NARROW).matches, () => false);

  if (!page) return <Missing />;
  const claude = page.id === claudePageId();
  // Keyed so moving between pages remounts the editor with fresh state.
  return (
    <PageView
      key={page.id}
      page={page}
      before={claude && narrow ? <SimulateClaude pageId={page.id} placement="top" /> : null}
      after={claude && !narrow ? <SimulateClaude pageId={page.id} /> : null}
    />
  );
}

function FirstPage() {
  const router = useRouter();
  const first = useSyncExternalStore(subscribe, firstRootId, firstRootId);

  useEffect(() => {
    if (first) router.replace(demoHref(`/${first}`));
  }, [first, router]);

  return first ? null : <EmptyState />;
}

function Missing() {
  return (
    <>
      <TopBar />
      <div className="mx-auto flex max-w-md flex-col items-start px-6 py-20 sm:py-28">
        <h1 className="mb-3 text-2xl font-semibold tracking-tight">This page isn&apos;t here</h1>
        <p className="mb-6 text-muted-foreground">
          It may be in the trash, or it belonged to a demo that was reset. Demo pages live in the browser they were
          written in.
        </p>
        <Button asChild>
          <Link href={DEMO_BASE}>Back to the demo</Link>
        </Button>
      </div>
    </>
  );
}
