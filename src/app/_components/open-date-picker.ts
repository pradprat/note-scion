import type { openDatePicker as OpenDatePicker } from "./date-picker";

/**
 * Opens the month picker, loading its code on first use: it is not needed until someone
 * clicks a date, so it stays out of the editor's first load. Same arguments as the
 * picker's own `openDatePicker`. Dropped if the anchor is gone by the time it loads.
 */
export function openDatePicker(options: Parameters<typeof OpenDatePicker>[0]): void {
  void import("./date-picker").then((picker) => {
    // Its date may have left the page while the code loaded (another view, another page);
    // the picker mounts on document.body, so it would be left behind there.
    if (!options.anchor.isConnected) return;
    picker.openDatePicker(options);
  });
}
