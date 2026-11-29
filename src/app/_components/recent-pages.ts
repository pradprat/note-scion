const MAX = 5;

const keyFor = (demo: boolean) => (demo ? "notes-demo-recent" : "notes-recent");

export function readRecent(demo: boolean): string[] {
  try {
    const raw = localStorage.getItem(keyFor(demo));
    const ids: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string").slice(0, MAX) : [];
  } catch {
    return [];
  }
}

export function rememberOpened(demo: boolean, id: string): void {
  try {
    const ids = [id, ...readRecent(demo).filter((other) => other !== id)].slice(0, MAX);
    localStorage.setItem(keyFor(demo), JSON.stringify(ids));
  } catch {
  }
}
