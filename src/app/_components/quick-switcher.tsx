"use client";

import { useEffect, useMemo, useState } from "react";
import { returnFocus, type FocusMemory } from "./return-focus";
import { useRouter } from "next/navigation";
import { FileText, Plus } from "lucide-react";
import {
  CommandDialog,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import type { NoteNode, SearchHit } from "@/lib/types";
import { titleText } from "@/lib/title-dates";
import { useBackend } from "./backend";
import { readRecent } from "./recent-pages";
import { useNow } from "./title-text";
import { useNotes } from "./notes-provider";

const SEARCH_DELAY = 180;

export default function QuickSwitcher({
  open,
  onOpenChange,
  opener,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  opener: FocusMemory;
}) {
  const [selected, setSelected] = useState("");
  useEffect(() => {
    if (open) setSelected("");
  }, [open]);

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      onCloseAutoFocus={(event) => returnFocus(opener, event)}
      title="Go to a page"
      description="Search pages by title or text, or type a title to start a new page."
      commandProps={{ shouldFilter: false, loop: true, value: selected, onValueChange: setSelected }}
    >
      <SwitcherBody onClose={() => onOpenChange(false)} selected={selected} onSelect={setSelected} />
    </CommandDialog>
  );
}

function SwitcherBody({
  onClose,
  selected,
  onSelect,
}: {
  onClose: () => void;
  selected: string;
  onSelect: (value: string) => void;
}) {
  const router = useRouter();
  const { href, searchPages, demo } = useBackend();
  const { tree, ancestorsOf, addPage, activeId } = useNotes();
  const [query, setQuery] = useState("");
  const [textHits, setTextHits] = useState<SearchHit[]>([]);
  const [searching, setSearching] = useState(false);
  const today = useNow();
  const read = (node: NoteNode) => titleText(node.title, today);

  const q = query.trim().toLowerCase();

  const titleHits = useMemo(() => {
    if (!q) {
      const byId = new Map(tree.map((node) => [node.id, node]));
      const recent = readRecent(demo)
        .map((id) => byId.get(id))
        .filter((node): node is NoteNode => Boolean(node));
      const seen = new Set(recent.map((node) => node.id));
      return [...recent, ...tree.filter((node) => !seen.has(node.id))].filter((node) => node.id !== activeId).slice(0, 8);
    }
    return tree
      .map((node) => {
        const title = read(node).toLowerCase();
        const at = title.indexOf(q);
        const wordStart = at === 0 || (at > 0 && /\s/.test(title[at - 1]));
        return { node, at, score: at === 0 ? 0 : wordStart ? 1 : 2 };
      })
      .filter((hit) => hit.at >= 0)
      .sort((a, b) => a.score - b.score || a.node.title.length - b.node.title.length)
      .slice(0, 8)
      .map((hit) => hit.node);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tree, q, activeId, demo, today?.toDateString()]);

  useEffect(() => {
    if (q.length < 2) {
      setTextHits([]);
      setSearching(false);
      return;
    }
    let live = true;
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const hits = await searchPages(q);
        if (live) setTextHits(hits);
      } catch {
        if (live) setTextHits([]);
      } finally {
        if (live) setSearching(false);
      }
    }, SEARCH_DELAY);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [q, searchPages]);

  const bodyHits = useMemo(() => {
    const seen = new Set(titleHits.map((node) => node.id));
    const known = new Set(tree.map((node) => node.id));
    return textHits.filter((node) => !seen.has(node.id) && known.has(node.id));
  }, [titleHits, textHits, tree]);

  const values = useMemo(
    () => [...titleHits.map((node) => `pages-${node.id}`), ...bodyHits.map((node) => `text-${node.id}`)],
    [titleHits, bodyHits]
  );
  useEffect(() => {
    if (values.length === 0) return;
    if (selected === "create" || !values.includes(selected)) onSelect(values[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [values]);

  const openPage = (node: NoteNode) => {
    onClose();
    router.push(href(`/${node.id}`));
  };

  const createPage = async () => {
    onClose();
    await addPage(null, query.trim());
  };

  const pathOf = (node: NoteNode) =>
    ancestorsOf(node.id)
      .map(read)
      .join(" / ");

  const pageItem = (node: NoteNode | SearchHit, group: string) => {
    const path = pathOf(node);
    const snippet = "snippet" in node ? node.snippet : null;
    return (
      <CommandItem key={`${group}-${node.id}`} value={`${group}-${node.id}`} onSelect={() => openPage(node)}>
        <span className="flex w-5 shrink-0 justify-center self-start leading-6" aria-hidden>
          {node.icon ?? <FileText className="mt-0.5 text-muted-foreground" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate">
            {read(node)}
            {path && <span className="ml-2 text-xs text-muted-foreground">{path}</span>}
          </span>
          {snippet && (
            <span className="mt-0.5 block truncate text-xs text-muted-foreground">
              {snippet.before}
              <mark className="bg-transparent font-medium text-foreground">{snippet.match}</mark>
              {snippet.after}
            </span>
          )}
        </span>
      </CommandItem>
    );
  };

  const title = query.trim();
  const nothingFound = q && !searching && titleHits.length === 0 && bodyHits.length === 0;

  return (
    <>
      <CommandInput
        value={query}
        onValueChange={setQuery}
        placeholder="Search pages or type a new title"
        className="[@media(pointer:coarse)]:text-base"
      />
      <CommandList className="max-h-[min(24rem,60vh)]">
        {titleHits.length > 0 && (
          <CommandGroup heading={q ? "Pages" : "Jump to"}>{titleHits.map((node) => pageItem(node, "pages"))}</CommandGroup>
        )}
        {bodyHits.length > 0 && (
          <CommandGroup heading="Found in page text">{bodyHits.map((node) => pageItem(node, "text"))}</CommandGroup>
        )}
        {searching && <p className="px-4 py-2 text-xs text-muted-foreground">Searching page text…</p>}
        {nothingFound && <p className="px-4 pb-1 pt-3 text-sm text-muted-foreground">No page matches “{title}”.</p>}
        {(titleHits.length > 0 || bodyHits.length > 0) && <CommandSeparator />}
        <CommandGroup>
          <CommandItem value="create" onSelect={() => void createPage()}>
            <span className="flex w-5 shrink-0 justify-center text-muted-foreground" aria-hidden>
              <Plus />
            </span>
            <span className="min-w-0 flex-1 truncate">
              {title ? (
                <>
                  New page <span className="font-medium">“{title}”</span>
                </>
              ) : (
                "New page"
              )}
            </span>
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </>
  );
}
