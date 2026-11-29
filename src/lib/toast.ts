import type { ExternalToast } from "sonner";

type Sonner = typeof import("sonner");
type Message = Parameters<Sonner["toast"]>[0];
type Id = string | number;

let sonner: Promise<Sonner> | null = null;
let wanted = false;
let ready: Promise<void> | null = null;
let markReady: () => void = () => {};
const wantListeners = new Set<() => void>();

export const toasterWanted = () => wanted;
export function onToasterWanted(listener: () => void) {
  wantListeners.add(listener);
  return () => void wantListeners.delete(listener);
}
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

export const toast = Object.assign(show("message"), {
  success: show("success"),
  error: show("error"),
  loading: show("loading"),
  dismiss(id: Id) {
    if (sonner) run((toast) => void toast.dismiss(id));
  },
});
