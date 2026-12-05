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

## Budget rules

Baseline = main at d7494bb, clean install: First Load **357 / 362 / 115 kB** (`/[id]` / `/demo` / `/login`),
all client chunks gzip **588.8 kB**. Every figure below is measured against these, on a clean install
(`rm -rf node_modules .next && bun install --frozen-lockfile && bun run build`), never on a tree with unrelated dependency changes.

| Budget | Per PR | Whole programme (steps 2 to 9, cumulative) |
|---|---|---|
| First Load JS, each of `/[id]`, `/demo`, `/login` | at most **+3 kB** over the previous merged state | at most **+12 kB** over the d7494bb baseline, checked in **every** PR, so per-PR increments cannot compound past 12 kB |
| Lazy code: total gzip of `.next/static/chunks` | at most **+12 kB** | at most **+25 kB**, i.e. no more than **613.8 kB** |

Rules:
- A PR fails if it breaks either First Load figure, on any of the three routes. The PR description lists the three
  numbers, the cumulative increase over d7494bb, and the lazy total.
- The lazy cap counts everything in `.next/static/chunks` (it includes First Load code), so it also catches code that
  moved out of a lazy chunk. The 3 kB and 12 kB First Load rules come from the brief. **The lazy caps (12 kB per PR,
  25 kB total) are this spike's proposal and need the owner's OK.**
- The cumulative check uses the baseline, not the last PR, so a budget used up early leaves later PRs less room.
- Select and Checkbox together cost about 12 kB lazy (measured). Step 3 (Selects) will therefore use about half of the
  programme lazy cap; plan the rest of the programme around that.
- Re-baseline only by an owner decision, in a PR that changes only this file.

### Measuring lazy total

```
node -e "const fs=require('fs'),z=require('zlib'),p=require('path');let t=0;(function w(d){for(const f of fs.readdirSync(d,{withFileTypes:true})){const q=p.join(d,f.name);f.isDirectory()?w(q):q.endsWith('.js')&&(t+=z.gzipSync(fs.readFileSync(q)).length)}})('.next/static/chunks');console.log((t/1024).toFixed(1)+' kB gzip')"
```

Noise: with identical code, a changed lockfile moved First Load by up to 5 kB (see cli-check.md), so a measurement
taken before `bun update "@radix-ui/*"` is not comparable.

## How to re-measure

```
rm -rf node_modules .next && bun install --frozen-lockfile && bun run build
```
Read the route table. For the total, sum gzip of every `.js` in `.next/static/chunks`.
