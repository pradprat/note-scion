import type { openDatePicker as OpenDatePicker } from "./date-picker";

/**
 * Opens the month picker, loading its code on first use: it is not needed until someone
 * clicks a date, so it stays out of the editor's first load. Same arguments as the
 * picker's own `openDatePicker`.
 */
export function openDatePicker(options: Parameters<typeof OpenDatePicker>[0]): void {
  void import("./date-picker").then((picker) => picker.openDatePicker(options));
}
