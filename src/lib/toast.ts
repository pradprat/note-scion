import type { ExternalToast } from "sonner";

// Sonner (the toast library) is about 11 kB of JavaScript that nothing needs until the first
// toast, so it loads then. A toast call asks the shell to mount the <Toaster>, waits until
// it is listening (Sonner drops toasts that arrive before that), then hands the call over.

type Sonner = typeof import("sonner");
type Message = Parameters<Sonner["toast"]>[0];
type Id = string | number;

let sonner: Promise<Sonner> | null = null;
let wanted = false;
let ready: Promise<void> | null = null;
let markReady: () => void = () => {};
const wantListeners = new Set<() => void>();

/** For the shell: whether a toast has been asked for, and a way to hear that it has. */
export const toasterWanted = () => wanted;
export function onToasterWanted(listener: () => void) {
  wantListeners.add(listener);
  return () => void wantListeners.delete(listener);
}
/** The mounted <Toaster> calls this once it is listening. */
export const toasterReady = () => markReady();

function load(): Promise<Sonner> {
  if (!wanted) {
    wanted = true;
    ready = new Promise<void>((resolve) => (markReady = resolve));
    wantListeners.forEach((listener) => listener());
  }
  return (sonner ??= import("sonner"));
}

let counter = 0;
/** Runs `show` once Sonner is loaded and the Toaster is up; the id is known right away. */
function run(show: (toast: Sonner["toast"]) => void) {
  void Promise.all([load(), ready]).then(([module]) => show(module.toast));
}

function withId(options?: ExternalToast): ExternalToast & { id: Id } {
  return { ...options, id: options?.id ?? `notes-toast-${++counter}` };
}

function show(kind: "success" | "error" | "loading" | "message") {
  return (message: Message, options?: ExternalToast): Id => {
    const opts = withId(options);
    run((toast) => (kind === "message" ? toast(message, opts) : toast[kind](message, opts)));
    return opts.id;
  };
}

/** The part of Sonner's `toast` this app uses, loaded on demand. */
export const toast = Object.assign(show("message"), {
  success: show("success"),
  error: show("error"),
  loading: show("loading"),
  /** Dismisses one toast. Nothing to do if Sonner was never loaded: nothing is showing. */
  dismiss(id: Id) {
    // Queued behind the toast it dismisses, so a quick dismiss can't land first.
    if (sonner) run((toast) => void toast.dismiss(id));
  },
});
