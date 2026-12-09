---
name: note-scion
description: A calm, shared writing desk for you and Claude, drawn in one cool slate scale.
colors:
  night-ink: "#0B0D10"
  deep-slate: "#171C22"
  graphite: "#2A333D"
  slate-pencil: "#5D6F82"
  frost-paper: "#E7EEF5"
  paper-white: "#FFFFFF"
  pale-rule: "#D5DEE7"
  lifted-pencil: "#8E9EAF"
  signal-red: "#DC2626"
typography:
  display:
    fontFamily: "Instrument Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "2.25rem"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "Instrument Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 650
    lineHeight: 1.3
    letterSpacing: "-0.01em"
  title:
    fontFamily: "Instrument Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.45rem"
    fontWeight: 650
    lineHeight: 1.3
    letterSpacing: "-0.01em"
  subtitle:
    fontFamily: "Instrument Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.2rem"
    fontWeight: 650
    lineHeight: 1.3
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Instrument Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.65
  ui:
    fontFamily: "Instrument Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.25
  ui-strong:
    fontFamily: "Instrument Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 500
    lineHeight: 1.25
  label:
    fontFamily: "Instrument Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.5
  code:
    fontFamily: "DM Mono, ui-monospace, monospace"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.55
  kbd:
    fontFamily: "DM Mono, ui-monospace, monospace"
    fontSize: "0.625rem"
    fontWeight: 500
    lineHeight: 1rem
    letterSpacing: "0.025em"
rounded:
  xs: "3px"
  sm: "4px"
  md: "6px"
  lg: "8px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "40px"
  2xl: "64px"
components:
  button-primary:
    backgroundColor: "{colors.deep-slate}"
    textColor: "{colors.frost-paper}"
    typography: "{typography.ui-strong}"
    rounded: "{rounded.md}"
    padding: "8px 16px"
    height: "40px"
  button-outline:
    backgroundColor: "{colors.paper-white}"
    textColor: "{colors.night-ink}"
    typography: "{typography.ui-strong}"
    rounded: "{rounded.md}"
    padding: "8px 16px"
    height: "40px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.night-ink}"
    typography: "{typography.ui-strong}"
    rounded: "{rounded.md}"
    padding: "8px 16px"
    height: "40px"
  button-ghost-hover:
    backgroundColor: "{colors.frost-paper}"
    textColor: "{colors.deep-slate}"
  button-icon:
    backgroundColor: "transparent"
    textColor: "{colors.night-ink}"
    rounded: "{rounded.md}"
    size: "28px"
  input:
    backgroundColor: "{colors.paper-white}"
    textColor: "{colors.night-ink}"
    typography: "{typography.ui}"
    rounded: "{rounded.md}"
    padding: "8px 12px"
    height: "40px"
  sidebar:
    backgroundColor: "{colors.frost-paper}"
    textColor: "{colors.graphite}"
    width: "256px"
  sidebar-row:
    backgroundColor: "transparent"
    textColor: "{colors.graphite}"
    typography: "{typography.ui}"
    rounded: "{rounded.md}"
    padding: "8px"
    height: "32px"
  sidebar-row-active:
    backgroundColor: "{colors.pale-rule}"
    textColor: "{colors.night-ink}"
    typography: "{typography.ui-strong}"
  top-bar:
    backgroundColor: "{colors.paper-white}"
    textColor: "{colors.night-ink}"
    typography: "{typography.ui}"
    padding: "0 12px"
    height: "48px"
  menu:
    backgroundColor: "{colors.paper-white}"
    textColor: "{colors.night-ink}"
    rounded: "{rounded.md}"
    padding: "4px"
    width: "256px"
  menu-item-selected:
    backgroundColor: "{colors.frost-paper}"
    textColor: "{colors.deep-slate}"
    rounded: "{rounded.sm}"
    padding: "6px 8px"
  kbd-hint:
    backgroundColor: "{colors.paper-white}"
    textColor: "{colors.slate-pencil}"
    typography: "{typography.kbd}"
    rounded: "{rounded.sm}"
    padding: "0 6px"
  code-block:
    backgroundColor: "{colors.frost-paper}"
    textColor: "{colors.night-ink}"
    typography: "{typography.code}"
    rounded: "{rounded.md}"
    padding: "0.9em 1em"
---

# Design System: note-scion

## Overview

**Creative North Star: "The Shared Desk"**

note-scion is one calm desk that two authors work at: the owner, and Claude over MCP.
Everything on it stays where it was left. When the other author changes something,
nothing flashes, sparkles or pops up. The page simply shows the newer text, the save
status says in a few plain words who made the edit and when, and if both of you edited
it, you're asked which version to keep. The visual system serves that trust. It's
quiet, predictable, and the same for both authors.

The desk is drawn in one cool slate scale of five steps, from Night Ink to Frost Paper,
on white paper in light mode and on the scale's darkest step in dark mode. There's no
brand accent color today. Hierarchy comes from the slate steps, from type weight, and
from space. The only color that arrives on its own is the emoji the owner picks as each
page's icon, and Signal Red when something is destructive or has gone wrong. The density
is that of a writing tool: a 256px page tree on the left, a 48px top bar, and a single
768px column of prose with generous air above it.

The components are precise and plain. They're the shadcn/ui and Notion patterns people
already know, at exact sizes, with nothing custom unless it earns its place. The custom
work all sits in the editor's details: a drag grip that lines up with the first line of
any block, `@` dates set as quiet grey words, and sub-page links one text line tall.

**Key Characteristics:**
- One cool slate scale (hue 210–217), inverted between light and dark modes, following
  the system setting.
- Instrument Sans for everything, with DM Mono only for code and key hints.
- Flat resting surfaces. Only things that float get a shadow.
- Gently rounded corners (4–8px). Nothing is pill-shaped except the spinner.
- Claude's edits look exactly like the owner's. The save status says who made the last
  edit, in words, and a quiet rule in the margin marks the blocks it changed until the
  owner has looked them over.
- Keyboard hints are shown wherever there's a pointer to read them, and hidden on touch.

## Colors

A single cool slate scale with near-neutral greys, used as tones of one ink rather than as
separate hues. The light-mode values are in the frontmatter. Dark mode runs the same scale
the other way (see the Dark-Mode Inversion Rule below).

### Primary
- **Deep Slate** (#171C22): the ink of a primary button in light mode, and the surface of
  the sidebar and of popovers in dark mode, one step up from the page.

### Neutral
- **Night Ink** (#0B0D10): body text, titles and the focus outline in light mode. In dark
  mode it's the page. At 80% it is also the scrim behind dialogs, in both modes
  (`--scrim`).
- **Graphite** (#2A333D): sidebar text in light mode. In dark mode it's hover and
  selected rows and borders, because it shows on both the page and Deep Slate.
- **Slate Pencil** (#5D6F82): secondary text in light mode (5.2:1 on white, 4.4:1 on the
  sidebar), the focus ring in both modes, and the stroke of text fields in both modes
  (`--input`: 5.2:1 on white, about 3.8:1 on the dark page), since a field's edge is
  what shows where to type and needs 3:1. Sidebar text that is secondary uses Graphite
  at 80% instead, which holds 5.5:1 on a hovered row.
- **Lifted Pencil** (#8E9EAF): secondary text in dark mode, where Slate Pencil would fall
  to about 3.8:1. Same hue, lighter tint.
- **Frost Paper** (#E7EEF5): the sidebar, muted fills, hover rows, code backgrounds and
  ghost-button hover in light mode. In dark mode it's the text.
- **Paper White** (#FFFFFF): the light-mode page, cards, popovers and inputs.
- **Pale Rule** (#D5DEE7): light-mode borders, outline-button strokes, dividers and the
  selected sidebar row.
  It sits between Frost Paper and Slate Pencil, so lines still show on the sidebar.

### Status
- **Signal Red** (#DC2626 in light mode, #EF4444 in dark mode): destructive buttons, the
  trash-delete hover, error text, and the save status when there's a conflict or a page
  is missing. In light mode it reads at 4.8:1 as text on white and carries white text as
  a fill. In dark mode the lighter red reads at about 5:1 as text on Night Ink, and as a
  fill it carries Night Ink text (5.2:1), the same inversion as the primary button.

### Named Rules
**The Dark-Mode Inversion Rule.** Dark mode is not a separate palette. It's the same five
steps the other way round. Night Ink becomes the page, Deep Slate the sidebar and
popovers, Graphite the borders and hover rows, and Frost Paper the text. A new color
needs a role in both directions before it ships.

**The Tinted-Selection Rule.** Text selection, the drag outline and the drop cursor are
the foreground color at low alpha (16%, 5% and 40%), never a hue. Selection is a state of
the ink, not a new color.

## Typography

**Display Font:** Instrument Sans (with ui-sans-serif, system-ui)
**Body Font:** Instrument Sans
**Label/Mono Font:** DM Mono (with ui-monospace), for code and keyboard hints only

**Character:** A quiet grotesque with a variable weight axis does all the work. Hierarchy
comes from size and from in-between weights (650 for headings and bold text, rather than
700), so headings feel firm without shouting. DM Mono appears only where the text really
is code or a key.

### Hierarchy
- **Display** (700, 2.25rem, line-height 1.25, -0.025em, balanced wrap): the page title,
  and the headings of Trash, Connected apps and the empty workspace. One per screen.
- **Headline** (650, 1.875rem, 1.3): Heading 1 in the editor.
- **Title** (650, 1.45rem, 1.3): Heading 2 in the editor.
- **Subtitle** (650, 1.2rem, 1.3): Heading 3 in the editor.
- **Body** (400, 1rem, 1.65): editor prose, in a column no wider than 768px (about 75
  characters).
- **UI** (400, or 500 for emphasis, 0.875rem): sidebar rows, buttons, menus, breadcrumbs
  and the save status.
- **Label** (400–500, 0.75rem): menu group headings, item descriptions, timestamps and
  help text, in muted color.
- **Kbd** (DM Mono 500, 0.625rem, 1rem line, uppercase, slight tracking): the `Ctrl K`
  hint and the shortcut hints in the `/` menu rows.

### Named Rules
**The 650 Rule.** Headings and bold text in the editor use weight 650, not 700. Only the
page title uses 700. Bold inside prose should feel like emphasis, not a shout.

**The Mono-Means-Literal Rule.** DM Mono is for text the reader would type or a machine
would read: code, key names, ids. Never use it as decoration or as a label style.

## Layout

The app is a sidebar and a page. The sidebar is a 256px rail by default (288px as a sheet
on mobile, collapsible). On desktop its right edge drags it anywhere from 208 to 480px,
and that width is kept in a cookie so the first paint matches. The top bar is a 48px strip that sticks to the top of the page. The
page is one centred column, `max-width` 768px, with 24px side padding that widens to 64px
from 640px up. The page starts 40px below the top bar on phones and 64px on wider
screens, and there's a click-to-write area below the last block that's at least 35% of
the viewport tall.

Spacing follows Tailwind's 4px grid. Rows in the sidebar are 32px (icon buttons are 28px
in the sidebar header and 24px on page rows). Blocks in the editor are 0.35em apart, with more space above headings (1.4em,
1.2em, 1em). Lists indent 1.6em.

Below 768px the sidebar becomes a sheet. Input type matters as much as width:
- `pointer: coarse` raises sidebar rows and icon buttons to 40px.
- `hover: none` hides the drag grip and the keyboard hints, because a phone has no hover
  to reveal the grip and no keyboard to use the hints.
- On wide pointer screens the editor reaches 48px into the left margin, so the pointer
  finds a block's grip before it reaches the text, and the text itself doesn't move.

### Named Rules
**The One Column Rule.** Content lives in a single 768px column. No side panels, no
multi-column page layouts.

## Elevation & Depth

The system is flat by default. The page, sidebar and top bar are separated by tone (Paper
White against Frost Paper, or Night Ink against Deep Slate) and by hairline borders, not
by shadows. Shadows mark things that float above the page and will go away: the slash
menu, popovers, the quick switcher, dialogs and toasts. In dark mode, popovers also step
up one tone (to Deep Slate) so they separate from the page even where a shadow barely
shows. This is a default, not a ban: a later surface may add subtle depth if it needs it.

### Shadow Vocabulary
- **Float** (`box-shadow: 0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)`):
  menus that open from the text, such as the slash menu, the date picker and popovers.
- **Overlay** (`box-shadow: 0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)`):
  modal layers such as the quick switcher, dialogs and toasts.
- **Block halo** (`box-shadow: 0 0 0 4px hsl(var(--foreground) / 0.05)` over a 5% tinted
  fill): shows which block the drag grip under the pointer will move.

## Shapes

The base radius is 8px (`--radius`), with 6px and 4px steps below it. Buttons, inputs,
menus, sidebar rows and code blocks use 6px. Menu items, kbd hints and inline code use
4px. Inline `@` dates use 3px. Dialogs and the dashed empty box in Trash use 8px. Only the
spinner is fully round. Borders are 1px hairlines in Pale Rule or Graphite. The thickest
line in the system is the 3px Night Ink rule on the left of a quote block. Corners stay
soft enough to feel friendly and small enough that a column of rows still reads as a list
rather than a stack of cards.

## Components

### Buttons
Precise and plain: shadcn's button at exact sizes, with no custom shapes.
- **Shape:** gently rounded (6px).
- **Primary:** Deep Slate fill, Frost Paper text, 14px weight 500, 40px tall, 16px side
  padding. Hover lowers the fill to 90%. In dark mode the colors invert (Frost Paper fill,
  Night Ink text).
- **Outline:** a 1px Pale Rule stroke on the page color. Hover fills it with Frost Paper.
- **Ghost:** no fill until hover, then Frost Paper (Graphite in dark mode). This is the
  workhorse for toolbar and row actions.
- **Icon:** 28px square in the sidebar header (24px with a 14px icon on page rows) and
  36px in lists, 40px on coarse pointers, with a 16px Lucide icon in muted color. In the trash, the delete action turns Signal Red on
  hover.
- **Focus:** a 2px Slate Pencil ring with a 2px offset. Elements that aren't shadcn
  components fall back to a 2px foreground outline with a 2px offset.

### Inputs / Fields
- **Style:** a 1px Slate Pencil stroke on the page color, 6px radius, 40px tall, 12px side
  padding. Text is 16px on mobile, so iOS doesn't zoom, and 14px from 768px up.
- **Focus:** the same 2px Slate Pencil ring with an offset as buttons.
- **Disabled:** 50% opacity with a not-allowed cursor.
- **Title field:** the page title is a borderless one-line editor in the Display style,
  with the same `@` menu as the body. A date in it is stored as `@YYYY-MM-DD` and reads
  "@Today", then "@Yesterday", then in full. It takes the title's ink, with only the
  "@" muted, because there the date is the title. Everywhere else a title shows (sidebar,
  breadcrumb, switcher, sub-page links, trash) the date reads as a word without the
  "@": "Standup Today". Its placeholder ("Untitled") is muted text at full
  strength.

### Navigation
- **Sidebar:** Frost Paper (Deep Slate in dark mode). The workspace name sits in a 48px
  header in 14px weight 600. Rows are 32px, 14px, with a 16px-wide emoji or icon column
  and a chevron to expand nested pages. Hover and selection fill with Pale Rule (Graphite
  in dark mode), and the selected row also turns weight 500. Trash, Connected apps and
  Log out sit at the bottom, above a hairline.
- **Resize handle:** an 8px hit area over the sidebar's right border, with a
  `col-resize` cursor. At rest it's invisible. On hover a 2px Pale Rule line shows over
  the border, and it turns to the ring colour on focus and while dragging. While
  dragging, the width follows the pointer with no easing. Double-click or Enter resets it
  to 256px, and the arrow keys move it in 16px steps.
- **Row actions:** with a mouse, a row's trash and + lie over the end of its title on
  the hover fill, only while the row is hovered or one of them has keyboard focus, so a
  title at rest has the whole row. On touch they fold into one 40px "⋯" that opens a
  menu with 40px items: Add a page inside, the moves that apply (Move up, Move down, Move
  into the page above, Move out a level), and Move to trash.
- **Page tree from the keyboard:** one stop in the tab order, like a file tree. Up and
  Down move between visible pages, Right opens a page or steps into it, Left closes it or
  steps out to its parent, Home and End jump to the ends. Each row's link says whether
  it's expanded, and its list item carries its level. Only the focused row's trash and +
  buttons take Tab.
- **Skip link:** "Skip to page" is the first stop on every screen, shown on focus at the
  top left, and lands in the page title.
- **Top bar:** 48px, on the page color, with no border. On the left is a breadcrumb of
  emoji and title per page, where ancestors shrink before the current page does. On
  the right are the save status and the page's actions. The breadcrumb keeps at least
  96px; past that, a long save status gives way first.
- **Save status:** 12px muted text: "Saved", "Saving…", "Editing", turning Signal Red for
  a conflict. When an MCP client made the last edit it reads "Claude Code edited 4m ago"
  (the client's own registered name, or "Edited over MCP" for the static token), with
  the exact time on hover, until the owner edits again. A long client name truncates
  before the time does. Below 640px the time is left out ("Claude Code edited"), so the
  page name keeps its room. Only the words are in the live region, so a screen reader
  hears them once when the edit arrives, not every minute as the time counts up, with a
  short summary of the changes ("Claude Code edited: added 1 to-do").
- **Claude's changes:** while the page holds changes an MCP client made since the owner
  last saved it, the save status is a quiet button (dotted underline, Frost Paper fill on
  hover). It opens a Float popover, right-aligned: "Claude Code edited this page 4m ago"
  in 14px, a 12px muted line, then the changes in words ("Added a to-do at the end:
  “Book the cabin”", "Changed 2 paragraphs", "Renamed from “Plan”"). Each change is a row
  that closes the popover, puts the cursor in that block and scrolls it to the middle of
  the screen. "Mark as reviewed" at the foot clears the marks and sends focus back to the
  page. The owner's own next save clears them too.
- **Conflict bar:** when a save meets a newer copy, a Frost Paper band (Deep Slate in dark
  mode) sticks under the top bar, in the page's column. One plain sentence says what
  happened and what the choices do; its first words are weight 500 and the rest muted.
  The choices are outline buttons of equal weight: Keep both (only when the two sets of
  edits touch different blocks; otherwise it stays focusable at half opacity and the
  sentence says where they meet), Keep my version, Keep the newer version. "See what
  changed" opens a panel on the page color: two short lists in words, "Only in the newer
  version" and "Only in yours", side by side from 640px, with the whole newer page as
  Markdown one click further. The panel stops at 40% of the screen height, 30% on touch.
- **Change marks:** a 2px Slate Pencil rule (Lifted Pencil in dark mode) in the left
  margin beside each block Claude added or changed, 32px from the text where there's a
  grip to clear and 14px on phones. Blocks that touch share one rule. It fades in over
  240ms (none with reduced motion), holds no fill or color, and isn't clickable. List
  items are marked one by one; removed blocks are only listed in words.
- **Mobile:** the sidebar becomes a 288px sheet opened from the top bar.

### Named Rules
**The Authorship in Words Rule.** Who changed a page is said in plain words where the
save status lives: never as a badge, color, avatar, icon or AI styling, and never as a
notification. The one mark on the page itself is the change rule in the margin, a single
slate line beside the changed blocks, there only until the owner has reviewed them.

### Menus (slash menu, quick switcher)
- **Slash menu:** a 256px Float panel with 4px padding and a 320px maximum height. Each
  item has a 32px icon tile (a bordered square on the page color), a 14px name and a
  12px muted description. The highlighted item fills with Frost Paper. Items sit under
  three 12px muted group headings, Basic, Lists and Inserts, with a hairline above each
  group after the first. One "Toggle" stands for the toggle kinds; the toggle headings
  come up when you type ("toggle", "h2").
- **Placement (slash and `@` date menus):** 6px below the line being typed, or above it
  when the list doesn't fit below and there is more room above. Never over the line.
  The menu keeps its side while it still fits, and its height is capped at the room on
  that side, measured in the visual viewport so a phone keyboard counts. The list
  scrolls and keeps the highlighted item in view.
- **Entrance (slash, `@` date and Turn into menus):** they come out of their line in
  140ms: a fade, and a 4px drift and 98% scale away from the line (down when below it, up
  when above), on the same curve as the folds. Quicker and smaller than the click
  popovers' entrance, so a menu that opens while typing doesn't pull the eye. They close
  at once. With reduced motion they only fade.
- **Screen readers (slash, `@` date and Turn into menus):** focus stays in the text, so
  while a menu is open the text points at the list (`aria-controls`) and at the
  highlighted item (`aria-activedescendant`), and the arrow keys are heard. "No matching
  blocks" is a status message.
- **Quick switcher:** an Overlay dialog with its top edge pinned 15vh down (12vh on
  phones), so the search field stays put as results come and go. A 48px search field,
  then rows of emoji and title, with the page's path after the title in 12px muted
  text. A match found in a page's text adds a second 12px muted line with the words
  around it, the match itself in the ink color at weight 500. Selected rows fill with
  Frost Paper on a 4px radius. On coarse pointers its text is 16px.
- **Icon picker:** a 304px popover under the page icon: an "Icon" label with Remove, a
  32px search field, then about 350 emoji in named groups (12px muted group headings)
  on an 8-column grid of 32px ghost buttons, scrolling within 288px over the popover's
  opaque background (a transparent one makes Chrome repaint every emoji on each scroll
  step instead of scrolling on the compositor). A search shows one
  "Results" group instead, best match first. It opens scrolled to the current icon, which
  keeps a Frost Paper fill. With a keyboard the search field has
  focus (Enter picks the first match, ↓ enters the grid, ↑ from the top row returns);
  on coarse pointers the current icon takes focus instead, so no on-screen keyboard
  covers the grid.

### Toasts
Sonner, on the page color with a hairline border and the Overlay shadow. The undo toast
after a delete names the page in weight 500 and puts Undo as the only action.

### Kbd Hint
A 4px-radius chip with a 1px border in DM Mono at 10px, uppercase and muted, for example
`Ctrl K` next to Search. It's hidden on devices without hover.

### Editor Page (signature)
The page is the product, and its details are the system's distinctive work.
- **Drag grip:** a 20px-wide six-dot handle in the left margin, at the height of the
  block's first line (each heading level has its own height). It fills with Frost Paper
  and the text color on hover, and the Block halo appears under the block it will move.
  A click opens "Turn into", the same list as the `/` menu with a check on the current
  kind, hung below the grip; the grip stays put while it is open.
- **`@` date:** a quiet word in muted text with a 70%-opacity `@`, not a pill, so the
  prose around it still reads. Within a day of now it says "@Yesterday", "@Today" or
  "@Tomorrow"; any other day reads in full, "@November 10, 2026".
- **Date picker:** clicking a date where the page can be edited (it takes the pointer and
  the Frost Paper hover fill), or Enter on a selected one, opens a month below it in a
  Float popover with 12px padding: 32px days (40px for a finger), the date's day filled
  like a primary button, today outlined in a hairline, other months' days muted, and a
  Today button under a hairline. Arrows move by day and week, Page Up and Page Down by
  month. A pick rewrites the stored `@YYYY-MM-DD` and puts the cursor after the date;
  Escape leaves the date selected.
- **Sub-page link:** one text line tall, with the page's emoji in a 20px column and the
  title in weight 500, underlined in Pale Rule with a 3px offset. Hover fills the row
  with Frost Paper. A missing page goes muted and loses its underline.
- **Link in the text:** the text's own ink, underlined in the secondary ink (Slate Pencil,
  Lifted Pencil in dark mode) with a 3px offset, since the underline is all that marks it.
  A plain click puts the cursor in it to edit; Ctrl or ⌘ and a click opens it.
- **To-dos:** a drawn 16px box (20px on touch) with a 3px radius: a 1.5px Slate Pencil
  outline on the page color (Lifted Pencil in dark mode), turning to the text color on
  hover, and filled with the text color with the tick in the page color when checked. A
  checked item turns muted and is struck through.
- **Quote:** a 3px Night Ink rule on the left with 16px padding.
- **Toggle:** a 16px chevron in a 24px gutter that turns down while the toggle is open, and
  a summary that reads as text or as Heading 1 to 3. The blocks inside align with the
  summary's text. Closed, only the summary shows. The blocks fold out of the summary and
  back into it the way the sidebar's sub-pages do: the height moves on
  `cubic-bezier(0.16, 1, 0.3, 1)` in 240ms opening and 180ms closing while the blocks
  fade, and a fold turned round halfway carries on from where it is. With reduced motion,
  opening only fades the blocks in and closing is immediate.
- **Database:** a block with a title, then Table and Board tabs on a hairline. Rows are
  hairlines, headers are 12px muted type with a property icon, and a column's options are
  quiet Frost Paper chips: a status leads with an outline, half-dot or check instead of a
  color. The board's columns are Frost Paper at half strength with white cards. Row
  actions appear on hover and are always shown on touch screens, where a card's "Move to"
  is a native menu. A card is dragged with pointer events, so touch works too: a finger
  holds for 250ms first, so a swipe still scrolls. While it's up, the card floats under
  the pointer with a medium shadow and a dashed slot of its own height, at 25% ink on a
  3% tint, marks where it will land. Nothing moves under the pointer, so the slot never
  flickers. From the keyboard, Alt+Shift with the arrow keys moves a focused card, the
  same chord that moves a page in the sidebar. Each lane has a ⋯ menu that shows on hover
  like the grip: Rename, then "Shows as" with the three status icons (status lanes only),
  Move left and Move right, and Delete lane in Signal Red, the sections split by
  hairlines. On touch screens the ⋯ and + are 32px wide and 40px tall so a phone-width
  lane keeps room for its name. Deleting says how many cards moved and offers Undo in a toast. An empty lane
  holds a 64px space with "No cards" in 12px muted text, which the drop slot replaces
  while a card is over it. An empty lane rests folded as a 44px strip, 256px tall, with its icon,
  name (set vertically), count and + stacked, so the lanes with cards stay in view; it opens to full
  width while a card is over it, while a card is being added and while its name is edited. The lane's + opens a name field at the bottom of the lane,
  shaped like a card with a 2px focus ring and "Type a name…" in muted text.
- **Picture:** its own block in a 6px-radius frame, never wider than the column. While it
  loads, the frame is Frost Paper with a slow 1.4s pulse (none with reduced motion). A
  picture that can't be loaded becomes a dashed hairline box with "This image couldn't be
  loaded" in muted text. The caption under it is 14px muted text that can be edited in
  place. Selected, the frame takes a 2px ring with a 2px offset.
- **Table:** hairline cells with a 6em minimum width, a header row in weight 600 on Frost
  Paper, and selected cells tinted with the text color at 8%. A wide table scrolls
  sideways inside the column.
- **Text and table toolbars:** a small Float-styled bar over a text selection (bold,
  italic, underline, strikethrough, inline code, link) and another while the cursor is in
  a table. They're the only floating toolbars on the page.
- **Code:** DM Mono on Frost Paper with a hairline border, 6px radius for blocks and 4px
  for inline code.
- **Placeholder:** shown only in the empty block holding the cursor, in muted text.

## Do's and Don'ts

### Do:
- **Do** take every color from the five slate steps plus Paper White, Pale Rule, Lifted
  Pencil and Signal Red, through the shadcn CSS variables in `src/app/globals.css`.
- **Do** give every new color a role in both light and dark mode before shipping it (the
  Dark-Mode Inversion Rule).
- **Do** use Lifted Pencil (#8E9EAF), not Slate Pencil, for secondary text in dark mode.
- **Do** set placeholders and stand-ins ("Untitled", "Empty", a caption prompt) in the
  secondary ink at full strength. Fading it with opacity drops it below 4.5:1.
- **Do** show hover state with a Frost Paper fill (Graphite in dark mode) and a short
  color transition (120ms ease-out on sidebar rows, Tailwind's default 150ms on buttons).
- **Do** let what opens grow out of what you touched (a page's row, a toggle's summary, the
  line a menu belongs to) on `cubic-bezier(0.16, 1, 0.3, 1)`, closing quicker than
  opening, with a fade-only path under `prefers-reduced-motion`. Nothing moves that you
  didn't move, so an edit from Claude still arrives without motion.
- **Do** raise touch targets to 40px under `pointer: coarse`, and hide hover-only
  affordances (drag grip, kbd hints) under `hover: none`.
- **Do** keep the page in its single 768px column with 24px padding on phones and 64px
  from 640px up.
- **Do** use the standard shadcn and Radix patterns for dialogs, popovers, menus and
  toasts. Build something custom only when the editor needs it. Under reduced motion
  their zoom and slide are dropped and only the fade is kept, and a dialog's close cross
  sits in a 32px hit area (40px on touch).

### Don't:
- **Don't** style anything Claude does with sparkles, gradients, glows, "magic" purples
  or AI badges. Claude's edits and pages look exactly like the owner's. Who made the last
  edit is said in words in the save status, and what changed is a slate rule in the
  margin until reviewed (the Authorship in Words Rule).
- **Don't** add heavy chrome around the page: no cards inside cards, banners or thick
  borders. The only floating toolbars are the small Float-styled ones that appear over a
  text selection and inside a table. Chrome stays in the sidebar and the 48px top bar, and the
  page stays bare.
- **Don't** put shadows on resting surfaces (page, sidebar, top bar, list rows) without a
  reason. Shadows mean "this floats".
- **Don't** set `@` dates, page links or tags as colored pills. Inline references stay
  words in the line.
- **Don't** use DM Mono for headings, labels or decoration.
- **Don't** use weight 700 inside the editor. Headings and bold text use 650.
