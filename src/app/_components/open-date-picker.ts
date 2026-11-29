import type { openDatePicker as OpenDatePicker } from "./date-picker";

export function openDatePicker(options: Parameters<typeof OpenDatePicker>[0]): void {
  void import("./date-picker").then((picker) => {
    if (!options.anchor.isConnected) return;
    picker.openDatePicker(options);
  });
}
