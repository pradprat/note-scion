# Inventory of hand-built controls (re-done on `main` d7494bb)

Method: grep of `src/app` for raw `<select>`, `<input>`, `<textarea>`, `<button>`, ARIA roles, portals
and Radix imports, then reading each hit. Counts are of JSX tags in the file. This is a read of the
code, not a run of the app; ratings are judgement. Already shadcn today (`src/components/ui`): button, input,
label, popover, dialog, sheet, sidebar, command, tooltip, separator, skeleton, sonner, breadcrumb.

Risk: **Low** = swap, same markup behaviour. **Medium** = behaviour or touch UX changes, needs a
focused test. **High** = shares focus, keyboard or layout rules with drag, rename, undo or the editor.

| # | Hand-built control | Where | shadcn part | Risk | Why |
|---|---|---|---|---|---|
| 1 | Checkbox cell (native `input type=checkbox`, 16 px, 40 px touch label) | `database/cells.tsx:139` | Checkbox | Low | Radix checkbox is a `button`; must keep `aria-label`, Space toggle, 40 px hit area, 3 px radius. +lazy kB |
| 2 | Text / number / URL cell inputs and multiline `textarea` | `cells.tsx:65, 73, 110` | Input, Textarea (add) | Low | Keep `CELL_INPUT` look (borderless, dense) so not stock; commit-on-blur and Enter logic stays |
| 3 | Option / status cell picker: Popover with filter input and a hand-made `role=listbox` | `cells.tsx:191-264` | Popover + Command | Medium | cmdk filtering and arrow keys replace hand code; Esc, Enter, create-option row and focus return must match |
| 4 | Date cell picker (own 7-column grid in a Popover, lazy-loaded, anchored by virtual ref) | `date-picker.tsx` (233 lines), `open-date-picker.ts` | Calendar (react-day-picker) | Medium | Adds `react-day-picker` + `date-fns`-sized dependency; must stay lazy; virtual anchor for `@` dates; week start, keyboard grid and today highlight must not change |
| 5 | Group-by native `select` | `database-view.tsx:235` | Select | Medium | Loses OS picker on phones; 28 px trigger vs stock 40 px; 16 px on coarse; focus after change |
| 6 | Card "Move to" native `select` hidden under an icon (opacity-0 overlay) | `board-view.tsx:210` | Select (icon trigger) or DropdownMenu | Medium to High | Native picker is the phone UX; `refocus` timer returns focus to the card; board must not remount |
| 7 | Status group native `select` in property menu ("where option sits") | `property-menu.tsx:141` | Select | Medium | Inside a Popover: nested layers, Esc closes inner first |
| 8 | Table / Board tabs (role=tablist with `onTabKey`, selected underline, in-place rename field) | `database-view.tsx:189-215` | Tabs (Radix) | **High** | Roving tabindex and arrow keys are custom; the board tab swaps for a rename input (F2, double-click); pencil, Full width and Group by sit in the same row. Radix `Tabs` expects `TabsContent`; this has one shared panel |
| 9 | Rename pencil and Full width toggle (`aria-pressed` icon button) | `database-view.tsx:221, 249` | Button ghost, Toggle | Low to Medium | Full width must keep `aria-pressed`, 32 px / 44 px touch |
| 10 | Property menu: Popover form (name input, type `select`, options list with rename/reorder, delete with inline confirm) | `property-menu.tsx:200-275` (368 lines) | keep Popover; inner Select, Input; AlertDialog for the confirm | **High** | Form not a menu; inline two-step delete confirm with `useReturnFocus`; rename option logic is covered by tests (`rename-option`, `rename-property`) |
| 11 | New property popover | `property-menu.tsx:330-366` | Popover + Input + Select (keep) | Medium | Same layers as 10 |
| 12 | Header cell rename input + button; lane title input; add-lane button | `header-cell.tsx`, `lane-title.tsx`, `add-lane.tsx` | Input, Button | Medium | Rename shortcut set (double-click, double-tap, F2, Enter, Space) and lane drag grip; swapping Input is safe, swapping Button could change Space/Enter handling next to the drag grip (untested) |
| 13 | Row dialog (`Dialog`, already shadcn) | `row-dialog.tsx` | Dialog (already) | Low | Only check a11y description and the close button |
| 14 | Sidebar row actions: "…" Popover with hand-made buttons (move up/down/in/out, add subpage, trash), touch-only trigger | `sidebar.tsx:595-663` | DropdownMenu | **High** | Keyboard move shortcuts (Alt+Shift+arrows) mirror the items; trigger only on `hover:none`; roving focus in an 838-line tree. Do only the row-actions menu, keep the tree |
| 15 | Sidebar tree, drag reorder, expand/collapse | `sidebar.tsx` | none (keep) | n/a | Not a shadcn part |
| 16 | Sidebar and Trash inline confirms ("Delete? Yes / No", `useReturnFocus`) | `sidebar.tsx:261-300`, `trash-view.tsx:20, 109, 202` | AlertDialog | Medium | A modal AlertDialog changes the look (inline to centred), so it is a **visible change**; either keep inline or accept and flag. Brief lists AlertDialog as Low: this inventory says Medium |
| 17 | Turn-into menu (own `createPortal` list, reuses slash list, floated by `floatMenu`) | `turn-into-menu.tsx` | Command in Popover | **High** | Anchored to the editor selection, must not steal editor focus; lazy-loaded; covered by `turn-into.test` |
| 18 | Slash menu (`BlockMenuList`, `role=listbox`, tiptap suggestion, 329 lines) | `slash-menu.tsx`, `slash-command.ts` | Command (cmdk) | **High** | Lives inside ProseMirror; selection and IME; shared by turn-into and `@` date menu; Command filtering differs from `matchesQuery` |
| 19 | `@` date mention menu | `date-mention.tsx` (276 lines) | keep (follows slash menu decision) | High | Same suggestion plumbing as 18 |
| 20 | Editor bubble toolbar: icon buttons with `aria-pressed`, link input | `editor.tsx:479-720` | Toggle, Button ghost, Input | Medium | Must not blur editor selection on mousedown; `aria-pressed` kept |
| 21 | Icon picker (Popover + own grid, lazy, focuses current icon on coarse) | `icon-picker*.tsx` | keep Popover; maybe Command for search | Medium | Focus rule on coarse pointers (no on-screen keyboard) |
| 22 | "Claude changes" review popover (Popover, `handingOff` focus hack) | `page-view.tsx:849-902` | Popover (already) | Low | Leave; it is shadcn already |
| 23 | Quick switcher (Command in Dialog) | `quick-switcher.tsx` | Command (already) | n/a | Already shadcn |
| 24 | Login form, OAuth consent | `login/login-form.tsx`, `oauth/authorize/page.tsx` | Input, Button, Label (already) | Low | Mostly done; add Label on OAuth input check |
| 25 | Trash view buttons, empty state, apps view | `trash-view.tsx`, `empty-state.tsx`, `apps-view.tsx` | Button (already) | Low | Only the confirms (row 16) are hand-built |
| 26 | Toasts and undo toast | `lazy-toaster.tsx`, `undo-toast.tsx` | Sonner (already) | Low | Already shadcn |
| 27 | Badges (property and status chips, DM Mono key hints) | `cells.tsx`, `table-view.tsx` | Badge (add) | Low | Look is chip-like, not stock Badge; keep classes |

## Differences from the brief's table

- **Sidebar row actions** use a Popover of plain buttons today, not a custom menu; a DropdownMenu is the matching part but it is High risk.
- **AlertDialog** is not a drop-in for the current inline confirms (row 16); it changes how the confirm looks. Needs an owner decision or it stays inline.
- **Date picker** is a hand-built grid already in a shadcn Popover; the Calendar part adds a dependency (row 4).
- **Move to** is an invisible native select over an icon (row 6), which is the only reason it works well on phones.
- Several things the brief lists for replacement are **already shadcn**: dialog, popover shells, command (quick switcher), sonner, button, input.

## Counts (JSX tags in `src/app`, excluding `components/ui`)

Lines with a raw `<button>`: 46. Raw `<input>`: 14. `<select>`: 3 (group-by, Move to, status group). `<textarea>`: 1. `role=listbox`: 3 (cells, slash, date-mention). `role=tab`: 1 set. `createPortal`: 1.
