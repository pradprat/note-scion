# shadcn CLI check

Checked 2026-12-05 against `main` at d7494bb, Windows 11, Node 24, bun 1.x.

## Result: the CLI works with this setup, with one precaution

- `bunx shadcn@latest --version` gives 4.24.1. (`npx` does not work in this repo: npm stops with
  `EOVERRIDE` because `postcss` is both an override and a direct dependency. Use `bunx`.)
- `bunx shadcn@latest info` reads the existing `components.json` and reports:
  Next.js 15.5.29, `srcDirectory` yes, `tailwindVersion v3`, `tailwindConfig tailwind.config.ts`,
  `tailwindCss src/app/globals.css`, style `default`, base `radix`, icon library `lucide`, RSC yes.
- `bunx shadcn@latest add checkbox --dry-run` plans one file (`src/components/ui/checkbox.tsx`)
  and one dependency (`@radix-ui/react-checkbox`).
- `bunx shadcn@latest add checkbox select --yes` (throwaway) created `checkbox.tsx` and `select.tsx`.
  Output is Tailwind 3 syntax, `React.forwardRef`, `import * as XPrimitive from "@radix-ui/react-x"`,
  `cn()` from `@/lib/utils`, lucide icons, `"use client"`. It matches the 12 components already in
  `src/components/ui/`. It did not touch `tailwind.config.ts` or `globals.css`.
- `typecheck` passed with both generated files and a probe rendering them.
- Throwaway removed. Nothing from the CLI run is kept in this PR.

## Precaution: the CLI refreshes shared Radix packages (found by measuring)

Adding `checkbox` + `select` moved `bun.lock` by 148 lines. Besides the two new packages it
bumped shared Radix internals (`primitive`, `compose-refs`, `context`, `presence`, `primitive`,
`use-controllable-state`, `visually-hidden`, ...) and left the *existing* Dialog, Popover,
DismissableLayer and Tooltip pinned to the *old* nested copies. Result: two copies of the same
Radix internals in the build, and **First Load JS grew on every route with no code change**:

| Route | main | after `add checkbox select` (nothing imported) | after `bun update "@radix-ui/*"` |
|---|---|---|---|
| `/[id]` | 357 kB | 362 kB (+5) | 358 kB (+1) |
| `/demo` | 362 kB | 367 kB (+5) | 363 kB (+1) |
| `/login` | 115 kB | 114 kB | 115 kB |

Rule for every PR that runs `shadcn add`: run `bun update "@radix-ui/*"` in the same PR, then
check `bun.lock` has one version of each `@radix-ui/react-primitive|slot|presence|context`.
Better: do the bump once, as the first PR of step 2, so later PRs add only their own package.

## Other notes

- `next build` prints a pre-existing warning: `duration-[120ms]` is ambiguous. Harmless, unrelated.
- `components.json` is already correct; no change needed for Tailwind 3.
- Generated components use stock sizes (`h-10` select trigger, `h-4 w-4` checkbox). Each needs a
  re-theme pass (see theme-tokens.md) and a touch-target pass (see behaviour-checklist.md).
