# Behaviour checklist (every shadcn PR)

A tester who is not the author runs this on each PR, in light and dark, with a mouse and with the
keyboard only, and with touch emulation (`pointer: coarse`). The author lists any item not run.
"Before / after" means compare against `main`; the PR must not change any answer.

## A. Touch and type
- [ ] **Touch target size: OWNER DECISION PENDING (DESIGN.md says 40 px on coarse pointers; the brief says 44 px).**
      Not decided in this spike. Until decided: no control touched by the PR gets smaller than it is on `main`,
      new parts use the larger figure (44 px), and the PR states which figure it used. Replace this item with the
      decided rule once the owner picks.
- [ ] Every text input, textarea, and select text is **16 px** under `pointer: coarse` (iOS must not zoom).
- [ ] Hover-only affordances still have a touch route (`[@media(hover:none)]` variants kept).
- [ ] Native `<select>` replaced by Radix Select: on a phone it still opens something usable;
      list not clipped by the keyboard or viewport. (Native picker is lost, call this out in the PR.)

## B. Focus
- [ ] Focus returns to the trigger **only after Enter or Esc**, never after a blur caused by clicking elsewhere.
- [ ] A dialog returns focus to the element that opened it.
- [ ] Opening a menu or popover does not steal focus from the editor when it shouldn't
      (check the `onCloseAutoFocus` / `useReturnFocus` handling in the file being replaced).
- [ ] Tab order is the same as `main`; roving tabindex (tabs, lists) keeps arrow-key navigation.
- [ ] Escape closes the innermost layer only (menu inside dialog inside page).
- [ ] No on-screen keyboard pops up on coarse pointers where `main` avoids it (icon picker focuses the current icon).

## C. Rename and edit shortcuts (unchanged)
- [ ] Page title, board name, lane title, property name: double-click, double-tap, **F2**, Enter, Space start rename as on `main`.
- [ ] Enter commits, Esc cancels, blur commits (or cancels) exactly as on `main`; a second Enter does not reopen
      (known NIT on `main`; do not make it worse).
- [ ] Add lane: Enter adds, Esc cancels; accepted limits listed in the PR record are unchanged.

## D. Undo and data
- [ ] **Ctrl+Z / Ctrl+Y** work after each change the PR touches (cell edit, group-by change, move-to, option rename, property delete), one undo step per action.
- [ ] No schema change; saved JSON for a database is byte-identical before and after for the same actions.
- [ ] Demo store (`/demo`) and signed-in route behave the same.

## E. Rendering and identity
- [ ] **Lanes and rows do not remount** when a control in the toolbar changes (React DevTools highlight or a mounted-counter check).
- [ ] Lane drag, edge auto-scroll, keyboard reorder and the aria-live message are unchanged.
- [ ] Full width toggle, selection ring on the database block, and horizontal scroll fade are unchanged.
- [ ] Tabs: role/aria-selected/aria-controls remain valid; the board tab still swaps to the rename field in place.
- [ ] No layout shift on open; popovers stay inside the viewport at 320 px width.
- [ ] Looks like note-scion: compare against `docs/screenshot-light.png` / `screenshot-dark.png` and a before/after of the touched control; nothing looks like stock shadcn.

## F. React and console
- [ ] **No strict-mode warnings**: run `next dev` (strict mode on), open the page, exercise the control, console has no new warning
      (no "Missing Description or aria-describedby" from Radix Dialog, no ref/key warnings, no hydration mismatch).
- [ ] No unhandled promise or `act` warnings in the console.

## G. Size (budget rules in size-baseline.md)
- [ ] First Load JS on `/[id]`, `/demo`, `/login`: at most **+3 kB per PR** over the previous merged state **and**
      at most **+12 kB in total** over the d7494bb baseline (357 / 362 / 115 kB). Both on a clean install.
- [ ] Lazy code: total gzip of `.next/static/chunks` at most **+12 kB per PR** and **+25 kB in total** over the
      d7494bb baseline (588.8 kB), measured with the script in size-baseline.md. (Lazy caps are a proposal until the owner agrees.)
- [ ] `bun.lock` has one version of each shared Radix internal.

## H. Gates
- [ ] `bun run typecheck`, `bun run lint`, `bun test`, `bun run build` pass.
- [ ] CHANGELOG entry only if there is a user-visible change (there should be none in steps 2 to 7 unless stated).
- [ ] Not verified (list): real phone, iOS Safari, Firefox, screen reader, real hover, dark mode, signed-in server autosave.

## I. Radix hazards (check whenever a PR adds a Radix popup: Select, Dropdown, Popover, Dialog, AlertDialog)

- [ ] **Body scroll lock.** An open Radix modal layer (Select, Dialog, AlertDialog, modal Dropdown) applies
      `react-remove-scroll`: it sets `overflow: hidden` and adds padding to `body` for the scrollbar. With the
      full-width board (`wide`), check the board and its right-edge fade do **not** shift or resize when the layer
      opens and closes, at 1280 and 1920 px, with the sidebar open and closed. If it shifts, use `modal={false}`
      or reserve the scrollbar gutter; do not accept the shift.
- [ ] **Pointer events beside the lane drag grip.** Radix layers set `pointer-events: none` on `body` while open
      and use pointer capture / outside-pointer dismissal. Check: a lane drag cannot start while a layer is open;
      closing a layer by pressing outside does not start a drag or a click on a card or grip under the pointer;
      after close, `body` has no leftover `pointer-events: none` and the grip and drag still work (also after Esc).
- [ ] **Typeahead vs the focus-return rule.** Select and Dropdown consume typed letters (typeahead) and return focus
      to the trigger on close. Check: typing in an open list selects by letter and never triggers a page shortcut
      (F2, Enter, Space rename); focus returns to the trigger only after Enter or Esc, and **not** after an outside
      click (use `onCloseAutoFocus` with `preventDefault` for the outside-click case, as `page-view.tsx` does).
- [ ] **Nested layers (Select inside a Popover, for example the property menu).** Esc closes the **inner** layer
      first and leaves the Popover open; a second Esc closes the Popover. Choosing a value in the inner Select
      is **one undo step**: a single Ctrl+Z reverts it, and a second Ctrl+Z does not undo anything unrelated.
      Opening and closing the layers alone adds no undo step.
- [ ] **Portals and the editor.** A layer opened from the editor surface does not blur the ProseMirror selection
      unless intended, and focus goes back to the editor or the trigger as on `main`.
