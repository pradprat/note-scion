# Recommendations

Based on the measurements in this folder. Each item says what is measured and what is judgement.

## 1. Tailwind 3 or 4: stay on 3 for the programme

- The CLI detects v3 and generates v3 components (cli-check.md). Nothing blocks the programme.
- Moving to 4 changes the CSS entry (`@tailwind` directives), moves config into CSS, replaces
  `tailwindcss-animate` with `tw-animate-css`, changes default border colour and ring width, and
  touches the 58 lines using `[@media(pointer:coarse)]` arbitrary variants and `hsl(var(--x))` colour wrappers.
  That is a visible-risk change on its own and would sit under every control PR.
- Recommend: finish the programme on 3; do a separate Tailwind 4 PR afterwards with the screenshot
  comparison (item 5) in place. Judgement, not measured.

## 2. Radix: individual packages, and bump them together once

- `components.json` already generates `@radix-ui/react-*` per component (about 12 kB lazy for Select + Checkbox
  measured). A single `radix-ui` package would need rewriting every import for no size gain under
  tree-shaking; not tested.
- The measured problem is version drift, not packaging: `shadcn add` moved shared Radix internals and left
  duplicates, +5 kB First Load per route with no code change (cli-check.md).
- Recommend: keep individual packages, keep style `default` re-themed (tokens already match DESIGN.md,
  theme-tokens.md; `new-york` would change sizes and radii). First PR of step 2 runs
  `bun update "@radix-ui/*"` and checks `bun.lock` for single copies.

## 3. Property menu: keep as a Popover form

It is a form (name, type, option editor, delete) rather than a list of actions: text input, nested
Select, inline confirm and tested option rename. A DropdownMenu gives menu typeahead and roving focus
that fight the text inputs. Replace only the inner controls (Select for type and status group, Input,
confirm). Judgement from reading `property-menu.tsx`.

## 4. Slash menu: keep for now, decide after steps 5 and 6

It is 329 lines inside ProseMirror's suggestion plugin and also powers the turn-into menu and the `@`
date menu (inventory rows 17 to 19). A Command swap changes filtering, selection and IME behaviour
for three menus at once, with the editor focus rules the tests do not cover. Gain would be consistency
only. Revisit after the Command lists in cells (step 6) show whether cmdk behaves well here.
Judgement.

## 5. Screenshot comparison: add it, small, before step 3

There is none today. The riskiest drift (stock look, 40 vs 44 px, radii) is visual. Proposal: a script
that opens `/demo` in light and dark at 1280 and 390 px and saves PNGs for the database toolbar, a cell
picker, the property menu and the sidebar row menu, compared by eye in the PR (no CI gate yet). Playwright
or the existing OpenBot browser is enough. Not built in this spike (no new tooling).

## 6. Things to settle before step 2

1. **OWNER DECISION PENDING: 40 px or 44 px touch targets.** DESIGN.md says 40; the brief says 44. Not decided here (theme-tokens.md, behaviour-checklist.md section A).
2. **AlertDialog**: it changes the inline confirms into a modal. Keep inline, or accept a visible change (inventory row 16).
3. **Native selects on phones** (rows 5, 6, 7): Radix Select replaces the OS picker. Keep native for "Move to" on touch?
4. **Budget**: see size-baseline.md, section "Budget rules". First Load per PR and in total against the d7494bb baseline, plus lazy caps. The lazy caps are proposals for the owner to accept.
5. **Step order**: step 3 (Selects) costs the most kB and loses the phone picker. Consider doing step 4 (Tabs) logic review first.

## What was not verified

- Nothing was run in a browser; no behaviour checked on a real phone, iOS Safari, Firefox or with a screen reader.
- The stock-slate token column is from memory.
- Select cost was measured only together with Checkbox.
- Radix single-package size claim and Tailwind 4 effort are judgement.
