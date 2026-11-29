"use client";

import { createContext, Fragment, useCallback, useContext, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Editor, JSONContent } from "@tiptap/react";
import { Check, LinkIcon, SmilePlus } from "lucide-react";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { comparable } from "@/lib/comparable";
import { exactTime, timeAgo } from "@/lib/dates";
import type { McpBase, McpEdit, NotePage, NotePatch } from "@/lib/types";
import { useBackend } from "./backend";
import { useNotes } from "./notes-provider";
import IconPicker from "./icon-picker";
import NoteEditor from "./editor";
import TopBar from "./top-bar";
import TitleEditor, { type TitleEditorHandle } from "./title-editor";
import TitleText, { useTitle } from "./title-text";
import { applyRemoteContent } from "./remote-content";
import { goToChange, revealChange, setChangesBase, useClaudeChanges, type ClaudeChange } from "./claude-changes";
import { describe as inWords, diffUnits, unitsOf } from "@/lib/block-diff";
import { mergeBlocks } from "@/lib/merge";

type SaveStatus = "saved" | "unsaved" | "saving" | "error" | "conflict" | "missing";

const SAVE_DELAY = 800;

const newer = (a: string, b: string) => Date.parse(a) > Date.parse(b);

/**
 * Lets something under the page hold its autosave for a while: the demo's stand-in for
 * Claude holds it through the countdown, so typing then is still unsaved when the edit
 * lands, which is what makes a real conflict. Edits still save when you leave the page.
 */
const HoldSavesContext = createContext<(held: boolean) => void>(() => {});
export const useHoldSaves = () => useContext(HoldSavesContext);

/**
 * For the demo's stand-in for Claude: where the page stands, and a way to bring the next
 * change into view once it lands, the way the owner would scroll to it.
 */
const PageStatusContext = createContext<SaveStatus>("saved");
export const usePageStatus = () => useContext(PageStatusContext);
const RevealContext = createContext<() => void>(() => {});
export const useRevealNextChange = () => useContext(RevealContext);

/**
 * Batches edits into one debounced, strictly ordered save per pause in typing. Every save
 * names the version it was made on; if the page was saved elsewhere since (Claude over
 * MCP, another tab), the server refuses it and the page stops saving until the conflict
 * is resolved, rather than writing an old copy over the newer one.
 */
function useAutosave(page: NotePage, applyRemote: (page: NotePage) => void) {
  const backend = useBackend();
  const [status, setStatus] = useState<SaveStatus>("saved");
  // The last edit, if an MCP client made it. Our own save makes us the last editor.
  const [mcpEdit, setMcpEdit] = useState(page.mcpEdit);
  const pending = useRef<NotePatch>({});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const chain = useRef<Promise<void>>(Promise.resolve());
  const base = useRef(page.updatedAt);
  const inFlight = useRef(false);
  const blocked = useRef(false);
  const held = useRef(false);
  // The body as stored now, to tell an edit from the editor tidying what it loaded.
  const stored = useRef(comparable(page.content));
  // The same stored copy as it is, for comparing both sides of a conflict with it.
  const storedPage = useRef<McpBase>({ title: page.title, icon: page.icon, content: page.content });

  const hasPending = () => Object.keys(pending.current).length > 0;

  const flush = useCallback(
    (overwrite = false) => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      if (blocked.current && !overwrite) return chain.current;
      // Chained so an older save can never land after a newer one.
      chain.current = chain.current.then(async () => {
        const patch = pending.current;
        if (Object.keys(patch).length === 0) return;
        pending.current = {};
        inFlight.current = true;
        setStatus("saving");
        try {
          // ProseMirror builds node attrs with Object.create(null). React's action
          // serializer only sends plain objects as data and turns anything else into an
          // opaque reference the server can't read, so hand it plain JSON.
          const result = await backend.updatePage(
            page.id,
            JSON.parse(JSON.stringify(patch)) as NotePatch,
            overwrite ? null : base.current
          );
          if (result.status === "saved") {
            base.current = result.updatedAt;
            if (patch.content !== undefined) stored.current = comparable(patch.content);
            storedPage.current = { ...storedPage.current, ...patch };
            blocked.current = false;
            setMcpEdit(null);
            setStatus(hasPending() ? "unsaved" : "saved");
          } else {
            // Keep what didn't land, under anything typed since.
            pending.current = { ...patch, ...pending.current };
            blocked.current = true;
            setStatus(result.status);
          }
        } catch {
          pending.current = { ...patch, ...pending.current };
          setStatus("error");
        } finally {
          inFlight.current = false;
        }
      });
      return chain.current;
    },
    [backend, page.id]
  );

  const schedule = useCallback(
    (patch: NotePatch) => {
      // Not an edit: the editor only tidied the stored page. Saving it would cost a write
      // for nothing, and if Claude's edit arrived meanwhile it would pass for a conflict.
      const keys = Object.keys(patch);
      if (
        keys.length === 1 &&
        keys[0] === "content" &&
        !hasPending() &&
        comparable(patch.content) === stored.current
      ) {
        return;
      }
      Object.assign(pending.current, patch);
      if (blocked.current) return;
      setStatus("unsaved");
      if (timer.current) clearTimeout(timer.current);
      timer.current = held.current ? null : setTimeout(() => void flush(), SAVE_DELAY);
    },
    [flush]
  );

  const hold = useCallback(
    (on: boolean) => {
      held.current = on;
      // Released: what was typed meanwhile saves as usual, unless it's now a conflict.
      if (!on && hasPending() && !blocked.current) schedule({});
    },
    [schedule]
  );

  // A fresher copy from the server (refresh on focus). Nothing unsaved here: take it.
  // Unsaved edits on top of an older copy: that's a conflict, say so before saving.
  useEffect(() => {
    if (inFlight.current || !newer(page.updatedAt, base.current)) return;
    if (hasPending() || blocked.current) {
      blocked.current = true;
      if (timer.current) clearTimeout(timer.current);
      setStatus("conflict");
      return;
    }
    base.current = page.updatedAt;
    stored.current = comparable(page.content);
    storedPage.current = { title: page.title, icon: page.icon, content: page.content };
    setMcpEdit(page.mcpEdit);
    applyRemote(page);
  }, [page, applyRemote]);

  /** Drops local edits and loads what is stored now. */
  const loadLatest = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    await chain.current;
    const latest = await backend.getPage(page.id);
    if (!latest) {
      setStatus("missing");
      return;
    }
    pending.current = {};
    blocked.current = false;
    base.current = latest.updatedAt;
    stored.current = comparable(latest.content);
    storedPage.current = { title: latest.title, icon: latest.icon, content: latest.content };
    setMcpEdit(latest.mcpEdit);
    applyRemote(latest);
    setStatus("saved");
  }, [backend, page.id, applyRemote]);

  const keepMine = useCallback(() => flush(true), [flush]);

  /**
   * "Keep both": takes the newer copy as the version to save on, puts the combined page
   * in the editor, and saves it. If the page changes yet again meanwhile, that's a new
   * conflict, as any save would be.
   */
  const keepBoth = useCallback(
    async (latest: NotePage, merged: McpBase) => {
      if (timer.current) clearTimeout(timer.current);
      await chain.current;
      base.current = latest.updatedAt;
      stored.current = comparable(latest.content);
      storedPage.current = { title: latest.title, icon: latest.icon, content: latest.content };
      setMcpEdit(latest.mcpEdit);
      applyRemote({ ...latest, ...merged });
      const patch: NotePatch = {};
      if (merged.title !== latest.title) patch.title = merged.title;
      if (merged.icon !== latest.icon) patch.icon = merged.icon;
      if (merged.content && comparable(merged.content) !== stored.current) patch.content = merged.content;
      pending.current = patch;
      blocked.current = false;
      setStatus(hasPending() ? "unsaved" : "saved");
      await flush();
    },
    [applyRemote, flush]
  );

  /** The owner has looked over the changes: stop marking them, here and in storage. */
  const markReviewed = useCallback(async () => {
    await backend.markReviewed(page.id);
    setMcpEdit((edit) => edit && { ...edit, base: null });
  }, [backend, page.id]);

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") void flush();
    };
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!hasPending()) return;
      void flush();
      event.preventDefault();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("beforeunload", onBeforeUnload);
      // Leaving the page inside the app: save whatever is still waiting.
      void flush();
    };
  }, [flush]);

  return { status, mcpEdit, storedPage, schedule, flush, loadLatest, keepMine, keepBoth, markReviewed, hold };
}

/** `after` sits in the page column under the last block, outside the editable text. */
export default function PageView({
  page,
  before,
  after,
}: {
  page: NotePage;
  /** Between the title and the body. */
  before?: React.ReactNode;
  after?: React.ReactNode;
}) {
  const { ancestorsOf, patchNode, createPage } = useNotes();
  const router = useRouter();
  const backend = useBackend();
  const { href } = backend;
  const [title, setTitle] = useState(page.title);
  const [icon, setIcon] = useState(page.icon);
  const [pickerOpen, setPickerOpen] = useState(false);
  const editorRef = useRef<Editor | null>(null);
  // Also kept as state, for what has to follow the editor once it exists (the marks).
  const [editor, setEditor] = useState<Editor | null>(null);
  const titleRef = useRef<TitleEditorHandle>(null);

  const applyRemote = useCallback(
    (latest: NotePage) => {
      setTitle(latest.title);
      titleRef.current?.setTitle(latest.title);
      setIcon(latest.icon);
      patchNode(latest.id, { title: latest.title, icon: latest.icon });
      if (editorRef.current) applyRemoteContent(editorRef.current, latest.content);
    },
    [patchNode]
  );

  const { status, mcpEdit, storedPage, schedule, flush, loadLatest, keepMine, keepBoth, markReviewed, hold } =
    useAutosave(page, applyRemote);

  // Mark what Claude changed since the owner's last save. The new body is in the editor
  // by now (applyRemote runs before this renders), so it's measured against the right copy.
  const base = mcpEdit?.base ?? null;
  useEffect(() => {
    if (!editor) return;
    setChangesBase(editor, base ? (base.content ?? { type: "doc", content: [] }) : null);
  }, [editor, base]);
  const { changes, summary } = useClaudeChanges(editor);

  // Asked for just before an edit arrives: once it's marked, scroll to the newest change
  // (the last one down the page). Stale after a few seconds, so a conflict or an edit
  // that never came doesn't move the page later.
  const revealAsked = useRef(0);
  const revealNextChange = useCallback(() => {
    revealAsked.current = Date.now();
  }, []);
  useEffect(() => {
    const current = editorRef.current;
    const target = [...changes].reverse().find((change) => change.at !== null);
    if (!current || !target || Date.now() - revealAsked.current > 3000) return;
    revealAsked.current = 0;
    revealChange(current, target.at);
  }, [changes]);
  const review = base
    ? [
        ...(base.title !== title ? [{ text: `Renamed from “${base.title || "Untitled"}”`, at: null }] : []),
        ...(base.icon !== icon
          ? [{ text: base.icon ? (icon ? "Changed the icon" : "Removed the icon") : "Added an icon", at: null }]
          : []),
        ...changes,
      ]
    : [];

  /** Both sides of a save conflict, measured against the copy they were both made on. */
  const compare = useCallback(async (): Promise<Comparison> => {
    const latest = await backend.getPage(page.id);
    const current = editorRef.current;
    if (!latest) return { kind: "missing" };
    if (!current) return { kind: "error" };
    const shared = storedPage.current;
    let baseDoc, theirsDoc;
    try {
      baseDoc = current.schema.nodeFromJSON(shared.content ?? { type: "doc", content: [] });
      theirsDoc = current.schema.nodeFromJSON(latest.content ?? { type: "doc", content: [] });
    } catch {
      return { kind: "error" };
    }
    const mineDoc = current.state.doc;
    const blocks = (to: typeof mineDoc) => diffUnits(unitsOf(baseDoc), unitsOf(to), to.content.size).map(inWords);
    const fields = (side: { title: string; icon: string | null }) => [
      ...(side.title !== shared.title ? [`Renamed to “${side.title || "Untitled"}”`] : []),
      ...(side.icon !== shared.icon ? [side.icon ? (shared.icon ? "Changed the icon" : "Added an icon") : "Removed the icon"] : []),
    ];
    const mine = { title, icon };
    const pick = <T,>(ours: T, theirs: T, was: T): { value: T } | null =>
      ours === was ? { value: theirs } : theirs === was || theirs === ours ? { value: ours } : null;
    const mergedTitle = pick(mine.title, latest.title, shared.title);
    const mergedIcon = pick(mine.icon, latest.icon, shared.icon);
    const body = mergeBlocks(baseDoc, mineDoc, theirsDoc);
    const reason = !mergedTitle
      ? "Both versions changed the title."
      : !mergedIcon
        ? "Both versions changed the icon."
        : !body.ok
          ? body.reason
          : null;
    return {
      kind: "ready",
      latest,
      theirs: [...fields(latest), ...blocks(theirsDoc)],
      mine: [...fields(mine), ...blocks(mineDoc)],
      merged:
        mergedTitle && mergedIcon && body.ok
          ? { title: mergedTitle.value, icon: mergedIcon.value, content: body.content }
          : null,
      reason,
    };
  }, [backend, page.id, storedPage, title, icon]);

  const ancestors = ancestorsOf(page.id);

  // The browser tab follows the title as it's typed, with its dates read relative to today.
  const tabTitle = useTitle(title);
  useEffect(() => {
    // The demo is named for the project, as its sidebar and its other tabs are.
    document.title = `${backend.demo ? "note-scion demo" : "Notes"} | ${tabTitle}`;
  }, [tabTitle, backend.demo]);

  const changeTitle = useCallback(
    (value: string) => {
      setTitle(value);
      patchNode(page.id, { title: value });
      schedule({ title: value });
    },
    [patchNode, page.id, schedule]
  );

  const changeIcon = (value: string | null) => {
    setIcon(value);
    // The popover hands focus back to its trigger as it closes.
    setPickerOpen(false);
    patchNode(page.id, { icon: value });
    schedule({ icon: value });
  };

  const onEditorChange = useCallback((content: JSONContent) => schedule({ content }), [schedule]);
  const onEditorReady = useCallback((ready: Editor) => {
    editorRef.current = ready;
    setEditor(ready);
  }, []);

  /** "/page" in the body: a new page inside this one. */
  const createChild = useCallback(async () => {
    try {
      return (await createPage(page.id)).id;
    } catch {
      return null;
    }
  }, [createPage, page.id]);
  // Leaving saves the new block here first (the autosave flushes on unmount).
  const openPage = useCallback((id: string) => router.push(href(`/${id}`)), [router, href]);

  /** Back up from the page body: the cursor lands at the end of the title. */
  const focusTitleEnd = useCallback(() => titleRef.current?.focusEnd(), []);

  /**
   * Enter or Down in the title moves into the page. What followed the cursor comes down
   * as the page's first line; on an empty page it takes the blank line's place.
   */
  const leaveTitle = useCallback((rest: JSONContent[] | null) => {
    const editor = editorRef.current;
    if (!editor) return;
    if (!rest?.length) {
      editor.commands.focus("start");
      return;
    }
    const at = editor.isEmpty ? { from: 0, to: editor.state.doc.content.size } : 0;
    editor.chain().insertContentAt(at, { type: "paragraph", content: rest }).setTextSelection(1).focus().run();
  }, []);

  /**
   * A click in the open space under the page writes at its end. When the page ends in a
   * list, heading or code, a fresh line is added there first so the click starts plain text.
   */
  const writeAtEnd = (event: React.MouseEvent) => {
    const editor = editorRef.current;
    if (!editor || event.button !== 0) return;
    event.preventDefault();
    const last = editor.state.doc.lastChild;
    const endsInEmptyLine = last?.type.name === "paragraph" && last.content.size === 0;
    const chain = editor.chain();
    if (!endsInEmptyLine) chain.insertContentAt(editor.state.doc.content.size, { type: "paragraph" });
    chain.focus("end").run();
  };

  return (
    <>
      <TopBar
        end={
          <>
            <SaveIndicator
              status={status}
              mcpEdit={mcpEdit}
              changes={review}
              summary={summary}
              onGo={(at) => editorRef.current && goToChange(editorRef.current, at)}
              onReviewed={markReviewed}
              onRetry={() => void flush()}
            />
            <CopyLinkButton id={page.id} />
          </>
        }
      >
        <Breadcrumb>
          <BreadcrumbList className="flex-nowrap gap-1 sm:gap-1">
            {ancestors.map((node) => (
              <Fragment key={node.id}>
                <BreadcrumbItem className="min-w-0 max-w-[4.5rem] shrink-[2] sm:max-w-none">
                  <BreadcrumbLink asChild>
                    <Link href={href(`/${node.id}`)} className="flex min-w-0 items-center gap-1.5 rounded-md px-1 py-0.5">
                      {node.icon && <span aria-hidden>{node.icon}</span>}
                      <span className="truncate">
                        <TitleText title={node.title} />
                      </span>
                    </Link>
                  </BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator />
              </Fragment>
            ))}
            {/* Ancestors give way first. Factors stay at 1 or more: below that, a page with
                no ancestors would take only part of the squeeze and spill into the status. */}
            <BreadcrumbItem className="min-w-[7rem] shrink">
              <BreadcrumbPage className="flex min-w-0 items-center gap-1.5 px-1">
                {icon && <span aria-hidden>{icon}</span>}
                <span className="truncate">
                  <TitleText title={title} />
                </span>
              </BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </TopBar>

      {(status === "conflict" || status === "missing") && (
        <ConflictBar
          status={status}
          compare={compare}
          onLoadLatest={() => void loadLatest()}
          onKeepMine={() => void keepMine()}
          onKeepBoth={(latest, merged) => void keepBoth(latest, merged)}
        />
      )}

      <article className="mx-auto w-full max-w-3xl px-6 pt-10 sm:px-16 sm:pt-16">
        <header className="group/header mb-4">
          <div className="mb-2">
            <IconPicker
              open={pickerOpen}
              onOpenChange={setPickerOpen}
              current={icon}
              onPick={changeIcon}
              onRemove={icon ? () => changeIcon(null) : null}
            >
              {/* One trigger for both states, so focus returns to it after a pick. */}
              <Button
                variant="ghost"
                aria-label={icon ? "Change icon" : undefined}
                className={cn(
                  icon
                    ? "-ml-1 h-auto px-1 py-0 text-6xl font-normal leading-none"
                    : "-ml-2 h-8 px-2 text-muted-foreground opacity-0 transition-opacity focus-visible:opacity-100 group-hover/header:opacity-100 data-[state=open]:opacity-100 [@media(hover:none)]:opacity-100"
                )}
              >
                {icon ?? (
                  <>
                    <SmilePlus /> Add icon
                  </>
                )}
              </Button>
            </IconPicker>
          </div>

          {/* The title is a text box, which a screen reader doesn't list among headings:
              this gives the page its one level-1 heading to jump to. */}
          <h1 className="sr-only">{tabTitle || "Untitled"}</h1>
          <TitleEditor
            ref={titleRef}
            title={page.title}
            // A fresh page opens with the cursor in the title (only on first open).
            autoFocus={!page.title && !page.content}
            onChange={changeTitle}
            onExit={leaveTitle}
          />
        </header>

        {before && <PageControls hold={hold} status={status} reveal={revealNextChange}>{before}</PageControls>}
        <NoteEditor
          content={page.content}
          onChange={onEditorChange}
          onReady={onEditorReady}
          onExitTop={focusTitleEnd}
          onCreateChild={createChild}
          onOpenPage={openPage}
        />
        {after && <PageControls hold={hold} status={status} reveal={revealNextChange}>{after}</PageControls>}
        {/* Mouse-only shortcut; from the keyboard the end of the page is Mod+End. */}
        <div aria-hidden className="h-[max(10rem,35vh)] cursor-text" onMouseDown={writeAtEnd} />
      </article>
    </>
  );
}

function PageControls({
  hold,
  status,
  reveal,
  children,
}: {
  hold: (held: boolean) => void;
  status: SaveStatus;
  reveal: () => void;
  children: React.ReactNode;
}) {
  return (
    <HoldSavesContext.Provider value={hold}>
      <PageStatusContext.Provider value={status}>
        <RevealContext.Provider value={reveal}>{children}</RevealContext.Provider>
      </PageStatusContext.Provider>
    </HoldSavesContext.Provider>
  );
}

type Comparison =
  | {
      kind: "ready";
      latest: NotePage;
      /** What the newer version changed, in words. */
      theirs: string[];
      /** What your unsaved edits changed, in words. */
      mine: string[];
      /** Both sets of edits together, when they touch different blocks. */
      merged: McpBase | null;
      /** Why they can't be kept together. */
      reason: string | null;
    }
  | { kind: "missing" }
  | { kind: "error" };

function ConflictBar({
  status,
  compare,
  onLoadLatest,
  onKeepMine,
  onKeepBoth,
}: {
  status: "conflict" | "missing";
  compare: () => Promise<Comparison>;
  onLoadLatest: () => void;
  onKeepMine: () => void;
  onKeepBoth: (latest: NotePage, merged: McpBase) => void;
}) {
  const { href } = useBackend();
  const [showChanges, setShowChanges] = useState(false);
  const [comparison, setComparison] = useState<Comparison | "loading">("loading");

  // Measured as the bar appears, so "Keep both" can say at once whether it's possible,
  // and again when the changes are opened, in case the page moved on meanwhile.
  const compareRef = useRef(compare);
  compareRef.current = compare;
  useEffect(() => {
    if (status !== "conflict") return;
    let live = true;
    setComparison("loading");
    compareRef
      .current()
      .then((result) => live && setComparison(result))
      .catch(() => live && setComparison({ kind: "error" }));
    return () => {
      live = false;
    };
  }, [status, showChanges]);

  const ready = comparison !== "loading" && comparison.kind === "ready" ? comparison : null;
  const merged = ready?.merged ?? null;

  return (
    <div className="sticky top-12 z-10 border-y bg-muted px-6 py-2.5 sm:px-0">
      {/* Same column as the page text below, so the warning reads as part of the page. */}
      <div className="mx-auto max-w-3xl text-sm sm:px-16">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {status === "conflict" ? (
            <>
              {/* Only the message is the alert, so opening the changes isn't read out again. */}
              <p role="alert" className="min-w-0 flex-1 basis-64">
                <span className="font-medium">This page changed somewhere else</span>
                <span className="text-muted-foreground">
                  {" "}
                  since you opened it, in another tab or by Claude. Your recent edits aren&apos;t saved yet.
                </span>
                <span id="notes-keep-both-note" className="text-muted-foreground">
                  {" "}
                  {merged
                    ? "Keep both to combine them, or keep one version in place of the other."
                    : ready?.reason
                      ? `${ready.reason} Keep one version: it replaces the other.`
                      : "The version you keep replaces the other one."}
                </span>
              </p>
              {/* Neither single version is the obvious choice, so neither looks like the default. */}
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  aria-expanded={showChanges}
                  aria-controls="notes-what-changed"
                  onClick={() => setShowChanges((open) => !open)}
                  // The bar is already the muted fill a ghost hover uses: the page color shows instead.
                  className={cn("hover:bg-background", COARSE_BUTTON)}
                >
                  {showChanges ? "Hide what changed" : "See what changed"}
                </Button>
                <div className="flex flex-wrap gap-2">
                  {ready && (
                    // Focusable while it can't be used, so its reason (in the message) is read with it.
                    <Button
                      variant="outline"
                      size="sm"
                      aria-disabled={!merged}
                      aria-describedby="notes-keep-both-note"
                      onClick={() => merged && onKeepBoth(ready.latest, merged)}
                      className={cn("aria-disabled:cursor-default aria-disabled:opacity-50", COARSE_BUTTON)}
                    >
                      Keep both
                    </Button>
                  )}
                  <Button variant="outline" size="sm" onClick={onKeepMine} className={COARSE_BUTTON}>
                    Keep my version
                  </Button>
                  <Button variant="outline" size="sm" onClick={onLoadLatest} className={COARSE_BUTTON}>
                    Keep the newer version
                  </Button>
                </div>
              </div>
            </>
          ) : (
            <>
              <p role="alert" className="min-w-0 flex-1 basis-64">
                <span className="font-medium">This page was deleted somewhere else.</span>
                <span className="text-muted-foreground"> Edits here can&apos;t be saved. Copy anything you need first.</span>
              </p>
              <Button asChild variant="outline" size="sm" className={cn("shrink-0", COARSE_BUTTON)}>
                <Link href={href("/")}>Back to your pages</Link>
              </Button>
            </>
          )}
        </div>
        {status === "conflict" && showChanges && <WhatChanged id="notes-what-changed" comparison={comparison} />}
      </div>
    </div>
  );
}

/**
 * What each side changed since the copy both were made on, in words, so the choice
 * between versions isn't made blind. The whole newer page, as Markdown (the form Claude
 * reads and writes), is one click further.
 */
function WhatChanged({ id, comparison }: { id: string; comparison: Comparison | "loading" }) {
  const [whole, setWhole] = useState(false);
  return (
    <div
      id={id}
      className="mt-2.5 mb-1 max-h-[40vh] overflow-auto rounded-md border bg-background px-4 py-3 [@media(pointer:coarse)]:max-h-[30vh]"
    >
      {comparison === "loading" ? (
        <p className="text-muted-foreground">Comparing the two versions…</p>
      ) : comparison.kind === "error" ? (
        <p className="text-muted-foreground">Couldn&apos;t load the newer version. Check your connection and try again.</p>
      ) : comparison.kind === "missing" ? (
        <p className="text-muted-foreground">The newer version is gone: this page was deleted somewhere else.</p>
      ) : (
        <>
          <div className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
            <ChangeList heading="Only in the newer version" items={comparison.theirs} />
            <ChangeList heading="Only in yours" items={comparison.mine} />
          </div>
          <Button
            variant="ghost"
            size="sm"
            aria-expanded={whole}
            onClick={() => setWhole((open) => !open)}
            className={cn("-ml-3 mt-2 text-muted-foreground", COARSE_BUTTON)}
          >
            {whole ? "Hide the whole newer page" : "Show the whole newer page"}
          </Button>
          {whole && <NewerPage page={comparison.latest} />}
        </>
      )}
    </div>
  );
}

function ChangeList({ heading, items }: { heading: string; items: string[] }) {
  return (
    <section>
      <h3 className="mb-1 text-xs font-medium text-muted-foreground">{heading}</h3>
      {items.length ? (
        <ul className="space-y-1">
          {items.map((item, index) => (
            <li key={index}>{item}</li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground">No changes to the text.</p>
      )}
    </section>
  );
}

/** The newer copy, read-only, as Markdown. */
function NewerPage({ page }: { page: NotePage }) {
  const { tree } = useNotes();
  const [body, setBody] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void import("@/lib/markdown").then(({ toMarkdown }) => {
      const titleOf = (target: string) => tree.find((node) => node.id === target)?.title;
      if (live) setBody(toMarkdown(page.content, titleOf));
    });
    return () => {
      live = false;
    };
  }, [page, tree]);

  return (
    <div className="mt-1 border-t pt-3">
      <p className="mb-2 font-medium">
        <TitleText title={page.title || "Untitled"} />
      </p>
      {body === null ? (
        <p className="text-muted-foreground">Loading…</p>
      ) : body ? (
        <pre className="whitespace-pre-wrap break-words font-mono text-sm leading-[1.55] text-foreground">{body}</pre>
      ) : (
        <p className="text-muted-foreground">This version of the page is empty.</p>
      )}
    </div>
  );
}

/** Taller buttons where the pointer is a finger. */
const COARSE_BUTTON = "[@media(pointer:coarse)]:h-10";

/** Copies this page's address. The link only opens for someone signed in. */
function CopyLinkButton({ id }: { id: string }) {
  const { href, demo } = useBackend();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  // A demo link only opens in the browser that wrote the page.
  if (demo) return null;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${href(`/${id}`)}`);
      setCopied(true);
      toast.success("Link copied", { id: "notes-copy-link" });
    } catch {
      toast.error("Couldn't copy the link", { id: "notes-copy-link" });
    }
  };

  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={() => void copy()}
      aria-label="Copy link to this page"
      title="Copy link"
      className="h-8 w-8 shrink-0 text-muted-foreground [@media(pointer:coarse)]:h-10 [@media(pointer:coarse)]:w-10"
    >
      {copied ? <Check /> : <LinkIcon />}
    </Button>
  );
}

type ReviewItem = { text: string; at: number | null } | ClaudeChange;

/**
 * Where the page stands: "Saved", "Saving…", "Editing", or, when an MCP client made the
 * last edit, who and when ("Claude Code edited 4m ago"), in words and in the same quiet
 * style. Only the words sit in the live region, which stays mounted, so a screen reader
 * hears "Claude Code edited" once as the edit arrives, not again as the time counts up.
 *
 * While the changes since the owner's last save are known, the status opens a list of
 * them in words; each one goes to its block, and "Mark as reviewed" clears the marks.
 */
function SaveIndicator({
  status,
  mcpEdit,
  changes,
  summary,
  onGo,
  onReviewed,
  onRetry,
}: {
  status: SaveStatus;
  mcpEdit: McpEdit | null;
  changes: ReviewItem[];
  summary: string;
  onGo: (at: number) => void;
  onReviewed: () => Promise<void>;
  onRetry: () => void;
}) {
  const [open, setOpen] = useState(false);
  // Set when the popover closes because focus is going somewhere on purpose.
  const handingOff = useRef(false);

  if (status === "error") {
    return (
      <Button variant="link" size="sm" onClick={onRetry} className="h-auto shrink-0 p-0 text-xs text-destructive">
        Couldn&apos;t save · Retry
      </Button>
    );
  }
  const edit = status === "saved" ? mcpEdit : null;
  const who = edit ? (edit.client ?? "An MCP app") : null;
  const text = edit
    ? edit.client
      ? `${edit.client} edited`
      : "Edited over MCP"
    : status === "saved"
      ? "Saved"
      : status === "saving"
        ? "Saving…"
        : status === "unsaved"
          ? "Editing"
          : "Not saved";

  const words = (
    <>
      {/* A long client name gives way before the time does. */}
      <span aria-live="polite" className="min-w-0 max-w-[8rem] truncate sm:max-w-[14rem]">
        {text}
        {edit && summary && <span className="sr-only">: {summary}</span>}
      </span>
      {/* On a phone the top bar is too narrow for both, and the page name needs the room
          more than the time does: there it reads "Claude edited" (the list has the time).
          A real space inside, so the two read as words, not "edited4m ago". */}
      {edit && (
        <span className="hidden shrink-0 sm:inline">
          {" "}
          <EditedAgo at={edit.at} />
        </span>
      )}
    </>
  );

  const quiet = cn(
    "flex min-w-0 items-baseline gap-1 text-xs text-muted-foreground",
    (status === "conflict" || status === "missing") && "text-destructive"
  );

  if (!edit || !changes.length) return <span className={quiet}>{words}</span>;

  const go = (at: number) => {
    handingOff.current = true;
    setOpen(false);
    onGo(at);
  };

  const reviewed = async () => {
    try {
      await onReviewed();
      handingOff.current = true;
      setOpen(false);
      // The status stops being a button: put focus back in the page, where it was going.
      document.querySelector<HTMLElement>(".notes-editor")?.focus({ preventScroll: true });
    } catch {
      toast.error("Couldn't mark the changes as reviewed. Try again.", { id: "notes-review" });
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        className={cn(
          quiet,
          "-mx-1.5 rounded px-1.5 py-1 underline decoration-dotted decoration-from-font underline-offset-[3px] transition-colors duration-[120ms] hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-accent data-[state=open]:text-foreground [@media(pointer:coarse)]:py-2.5"
        )}
      >
        {words}
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-[min(22rem,calc(100vw-2rem))] p-1"
        onCloseAutoFocus={(event) => {
          if (!handingOff.current) return;
          handingOff.current = false;
          event.preventDefault();
        }}
      >
        <p className="px-2 pb-1.5 pt-2 text-sm">
          <span className="font-medium">{who} edited this page</span>{" "}
          <span className="text-muted-foreground">
            <EditedAgo at={edit.at} />
          </span>
        </p>
        <p className="px-2 pb-2 text-xs text-muted-foreground">Since you last saved it. Changed blocks are marked in the margin.</p>
        <ul className="max-h-[50vh] overflow-y-auto">
          {changes.map((change, index) => (
            <li key={index}>
              {change.at === null ? (
                <p className="px-2 py-1.5 text-sm">{change.text}</p>
              ) : (
                <button
                  type="button"
                  onClick={() => go(change.at as number)}
                  className="w-full rounded px-2 py-1.5 text-left text-sm transition-colors duration-[120ms] hover:bg-accent focus-visible:bg-accent focus-visible:outline-none [@media(pointer:coarse)]:py-2.5"
                >
                  {change.text}
                </button>
              )}
            </li>
          ))}
        </ul>
        <div className="mt-1 border-t px-1 pt-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void reviewed()}
            className="w-full justify-start px-1 [@media(pointer:coarse)]:h-10"
          >
            Mark as reviewed
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** "4m ago", kept current while it's on screen; the exact time on hover. */
function EditedAgo({ at }: { at: string }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const tick = () => setNow(new Date());
    const timer = setInterval(tick, 30_000);
    // A laptop waking from sleep shows the right time at once.
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  return (
    <time dateTime={at} title={exactTime(at)} className="shrink-0 whitespace-nowrap" suppressHydrationWarning>
      {timeAgo(at, now)}
    </time>
  );
}
