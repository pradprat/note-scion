"use client";

import { Suspense, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { BackendProvider } from "../../_components/backend";
import { NotesProvider } from "../../_components/notes-provider";
import NotesShell from "../../_components/notes-shell";
import { SIDEBAR_WIDTH_COOKIE_NAME, parseSidebarWidth } from "@/lib/sidebar-width";
import { createDemoBackend, DEMO_BASE, getTree, loadDemo, subscribe } from "./demo-store";

export default function DemoApp({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let live = true;
    void loadDemo().then(() => {
      if (live) setReady(true);
    });
    return () => {
      live = false;
    };
  }, []);

  const blank = <div className="h-dvh bg-background" aria-busy="true" />;
  if (!ready) return blank;
  return (
    <Suspense fallback={blank}>
      <DemoWorkspace>{children}</DemoWorkspace>
    </Suspense>
  );
}

function DemoWorkspace({ children }: { children: React.ReactNode }) {
  const backend = useMemo(() => createDemoBackend(), []);
  const tree = useSyncExternalStore(subscribe, getTree, getTree);
  const pathname = usePathname();
  const page = useSearchParams().get("page");
  const activeId = pathname === DEMO_BASE ? page : null;
  const [sidebarOpen] = useState(() => !document.cookie.includes("sidebar_state=false"));
  const [sidebarWidth] = useState(() =>
    parseSidebarWidth(
      document.cookie
        .split("; ")
        .find((pair) => pair.startsWith(`${SIDEBAR_WIDTH_COOKIE_NAME}=`))
        ?.slice(SIDEBAR_WIDTH_COOKIE_NAME.length + 1)
    )
  );

  return (
    <BackendProvider backend={backend}>
      <NotesProvider initialTree={tree} activeId={activeId}>
        <NotesShell sidebarOpen={sidebarOpen} sidebarWidth={sidebarWidth}>{children}</NotesShell>
      </NotesProvider>
    </BackendProvider>
  );
}
