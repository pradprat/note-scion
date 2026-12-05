# Behaviour checklist (every shadcn PR)

A tester who is not the author runs this on each PR, in light and dark, with a mouse and with the
keyboard only, and with touch emulation (`pointer: coarse`). The author lists any item not run.
"Before / after" means compare against `main`; the PR must not change any answer.

## A. Touch and type
- [ ] Every control touched by the PR is at least **44 x 44 px** under `pointer: coarse`
      (existing controls at 40 px stay at 40 px; no new part is smaller than 44).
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

## G. Size
- [ ] First Load JS on `/[id]`, `/demo`, `/login` within +3 kB of the previous PR (clean install, see size-baseline.md).
- [ ] Lazy chunk growth stated in the PR (total gzip of `.next/static/chunks`).
- [ ] `bun.lock` has one version of each shared Radix internal.

## H. Gates
- [ ] `bun run typecheck`, `bun run lint`, `bun test`, `bun run build` pass.
- [ ] CHANGELOG entry only if there is a user-visible change (there should be none in steps 2 to 7 unless stated).
- [ ] Not verified (list): real phone, iOS Safari, Firefox, screen reader, real hover, dark mode, signed-in server autosave.
