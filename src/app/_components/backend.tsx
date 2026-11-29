"use client";

import { createContext, useContext, useMemo } from "react";
import { useRouter } from "next/navigation";
import type { UpdateResult } from "@/lib/db";
import type { NoteNode, NotePage, NotePatch, SearchHit } from "@/lib/types";
import { prepareImage, uploadToServer, type PreparedImage } from "./image-upload";
import {
  createPageAction,
  deleteForeverAction,
  emptyTrashAction,
  getPageAction,
  markReviewedAction,
  movePageAction,
  restorePageAction,
  searchPagesAction,
  trashPageAction,
  updatePageAction,
  type MoveResult,
} from "../actions";

export interface NotesBackend {
  demo: boolean;
  href: (path: string) => string;
  refresh: () => void;
  createPage: (parentId: string | null, title?: string) => Promise<NoteNode>;
  getPage: (id: string) => Promise<NotePage | null>;
  updatePage: (id: string, patch: NotePatch, baseUpdatedAt: string | null) => Promise<UpdateResult>;
  markReviewed: (id: string) => Promise<void>;
  trashPage: (id: string) => Promise<void>;
  restorePage: (id: string) => Promise<NoteNode | null>;
  deleteForever: (id: string) => Promise<void>;
  emptyTrash: () => Promise<void>;
  movePage: (id: string, parentId: string | null, position: number) => Promise<MoveResult>;
  searchPages: (query: string) => Promise<SearchHit[]>;
  addImage: (file: File) => Promise<PreparedImage & { src: string }>;
  reset?: () => Promise<void>;
}

const BackendContext = createContext<NotesBackend | null>(null);

export function useBackend(): NotesBackend {
  const value = useContext(BackendContext);
  if (!value) throw new Error("useBackend must be used inside a backend provider");
  return value;
}

export function BackendProvider({ backend, children }: { backend: NotesBackend; children: React.ReactNode }) {
  return <BackendContext.Provider value={backend}>{children}</BackendContext.Provider>;
}

export function ServerBackendProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const backend = useMemo<NotesBackend>(
    () => ({
      demo: false,
      href: (path) => path,
      refresh: () => router.refresh(),
      createPage: createPageAction,
      getPage: getPageAction,
      updatePage: updatePageAction,
      markReviewed: markReviewedAction,
      trashPage: trashPageAction,
      restorePage: restorePageAction,
      deleteForever: deleteForeverAction,
      emptyTrash: emptyTrashAction,
      movePage: movePageAction,
      searchPages: searchPagesAction,
      addImage: async (file) => {
        const image = await prepareImage(file);
        return { ...image, src: await uploadToServer(image.blob) };
      },
    }),
    [router]
  );
  return <BackendProvider backend={backend}>{children}</BackendProvider>;
}
