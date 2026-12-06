"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { SidebarInset, SidebarProvider, useSidebar } from "@/components/ui/sidebar";
import { onToasterWanted, toasterWanted } from "@/lib/toast";
import { useNotes } from "./notes-provider";
import Sidebar from "./sidebar";
import { rememberFocus } from "./return-focus";
import UndoToast from "./undo-toast";

const LazyToaster = dynamic(() => import("./lazy-toaster"), { ssr: false });

const QuickSwitcher = dynamic(() => import("./quick-switcher"), { ssr: false });

interface ShellContextValue {
  openSwitcher: () => void;
  modKey: string;
}

const ShellContext = createContext<ShellContextValue | null>(null);

export function useShell(): ShellContextValue {
  const value = useContext(ShellContext);
  if (!value) throw new Error("useShell must be used inside <NotesShell>");
  return value;
}

export default function NotesShell({
  sidebarOpen,
  sidebarWidth,
  children,
}: {
  sidebarOpen: boolean;
  sidebarWidth?: number;
  children: React.ReactNode;
}) {
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [switcherUsed, setSwitcherUsed] = useState(false);
  if (switcherOpen && !switcherUsed) setSwitcherUsed(true);
  const [modKey, setModKey] = useState("");
  const [toasts, setToasts] = useState(false);
  useEffect(() => {
    if (toasterWanted()) setToasts(true);
    return onToasterWanted(() => setToasts(true));
  }, []);
  const opener = useRef<HTMLElement | null>(null);
  const showSwitcher = useCallback(() => {
    rememberFocus(opener);
    setSwitcherOpen(true);
  }, []);

  useEffect(() => {
    setModKey(/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl");
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey) return;
      const mod = event.metaKey || event.ctrlKey;
      if (mod && !event.shiftKey && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (!document.activeElement?.closest("[role=dialog]")) rememberFocus(opener);
        setSwitcherOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <SidebarProvider defaultOpen={sidebarOpen} defaultWidth={sidebarWidth} className="h-dvh overflow-hidden">
      <ShellBody openSwitcher={showSwitcher} modKey={modKey}>
        {children}
      </ShellBody>
      {switcherUsed && <QuickSwitcher open={switcherOpen} onOpenChange={setSwitcherOpen} opener={opener} />}
      <UndoToast />
      {toasts && <LazyToaster />}
    </SidebarProvider>
  );
}

function ShellBody({
  openSwitcher: open,
  modKey,
  children,
}: {
  openSwitcher: () => void;
  modKey: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { activeId } = useNotes();
  const { setOpenMobile } = useSidebar();

  useEffect(() => setOpenMobile(false), [pathname, activeId, setOpenMobile]);

  const openSwitcher = useCallback(() => {
    setOpenMobile(false);
    open();
  }, [open, setOpenMobile]);

  return (
    <ShellContext.Provider value={{ openSwitcher, modKey }}>
      <a
        href="#main"
        onClick={(event) => {
          const title = document.querySelector<HTMLElement>("#main [aria-label='Page title']");
          if (!title) return;
          event.preventDefault();
          title.focus();
        }}
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-2 focus:z-50 focus:rounded-md focus:border focus:bg-background focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:shadow-md focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:ring-offset-background"
      >
        Skip to page
      </a>
      <Sidebar />
      <SidebarInset
        id="main"
        tabIndex={-1}
        className="min-h-0 min-w-0 overflow-y-auto outline-none [scrollbar-gutter:stable]"
      >
        {children}
      </SidebarInset>
    </ShellContext.Provider>
  );
}
