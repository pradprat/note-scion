import { useState } from "react";

export function createStableKeys() {
  const ids = new Map<string, string>();
  let next = 0;
  return {
    keyOf(name: string): string {
      let id = ids.get(name);
      if (!id) {
        id = `k${next++}`;
        ids.set(name, id);
      }
      return id;
    },
    renamed(from: string, to: string) {
      const id = ids.get(from);
      if (!id) return;
      ids.delete(from);
      ids.set(to, id);
    },
  };
}

export const useStableKeys = () => useState(createStableKeys)[0];
