"use client";

import { lazy, Suspense } from "react";
import { NodeViewWrapper, ReactNodeViewRenderer, type ReactNodeViewProps } from "@tiptap/react";
import { Database } from "@/lib/database";

const DatabaseView = lazy(() => import("./database-view"));

function LazyDatabaseView(props: ReactNodeViewProps) {
  return (
    <Suspense fallback={<NodeViewWrapper className="notes-database my-3" data-database="" aria-busy="true" style={{ minHeight: "12rem" }} />}>
      <DatabaseView {...props} />
    </Suspense>
  );
}

export const DatabaseBlock = Database.extend({
  addNodeView() {
    return ReactNodeViewRenderer(LazyDatabaseView, { stopEvent: () => true });
  },
});
