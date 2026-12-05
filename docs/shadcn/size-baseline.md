# Size baseline (First Load JS)

Measured 2026-12-05 on `main` d7494bb: clean `node_modules` from `bun install --frozen-lockfile`,
`bun run build` (Next 15.5.29). Numbers are Next's "First Load JS" column.

| Route | First Load JS | Route's own size |
|---|---|---|
| `/[id]` (signed-in editor) | **357 kB** | 194 B |
| `/demo` | **362 kB** | 5.29 kB |
| `/login` | **115 kB** | 2.21 kB |
| `/trash` | 165 kB | 2.96 kB |
| `/demo/trash` | 171 kB | 6.04 kB |
| `/apps` | 164 kB | 2.62 kB |
| shared by all | 103 kB | |

The brief's old-clone figures were 357 / 362 / 114. `/login` is +1 kB (rounding of 115 vs 114).

Total of all client chunks (gzip, `.next/static/chunks`): 588.8 kB over 59 files. This number
includes lazy chunks, so it shows cost that First Load does not.

## Where programme components will land

The database UI is **lazy** (`database-block.tsx`: `lazy(() => import("./database-view"))`), as are the
icon picker panel, quick switcher, toaster, turn-into menu, date picker and markdown. So steps
2, 3, 4 and 6 mostly add to lazy chunks, not to First Load. Step 5 (sidebar row actions) and step 7
(login, trash) touch First Load code.

## Measured cost of Select + Checkbox (throwaway, then removed)

Rendered both inside `database-view.tsx` (the lazy chunk):

| | First Load `/[id]`, `/demo`, `/login` | Total chunks gzip |
|---|---|---|
| main | 357 / 362 / 115 | 588.8 kB |
| + `bun update "@radix-ui/*"` only | 358 / 363 / 115 | 589.5 kB |
| + Select + Checkbox rendered in the lazy chunk | 358 / 363 / 115 | 601.4 kB (**+11.9 kB lazy**) |

So Select + Checkbox cost about 12 kB gzip of lazy code and nothing in First Load.
Rendering them in the eager `/demo` page instead gave `/demo` 388 kB (+26 kB over main) in a
first, less controlled run (about 5 kB of that was the lockfile drift described in cli-check.md). That shows what happens if a Select reaches eager code: keep Select behind the existing lazy boundaries.

## Budget proposal

- Brief: no PR adds more than 3 kB to any route's First Load; programme total at most 12 kB.
- Measure with **First Load per route** *and* total chunk gzip, because most components land in lazy chunks.
- Select and Checkbox together are about 12 kB gzip of lazy code (not measured separately; Select is
  the larger part). That would break a 3 kB budget if the budget counted lazy code. Suggest the 3 kB
  budget applies to First Load only, plus a separate lazy-chunk budget (proposal: 25 kB for the programme).
- Noise: with identical code, a changed lockfile moved First Load by up to 5 kB (see cli-check.md).
  Re-measure on a clean install, not on a working tree with unrelated dependency changes.

## How to re-measure

```
rm -rf node_modules .next && bun install --frozen-lockfile && bun run build
```
Read the route table. For the total, sum gzip of every `.js` in `.next/static/chunks`.
