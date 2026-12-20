# Changelog

All notable changes to note-scion are listed here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- Drag board cards on a phone or tablet: hold a card for a moment, then drag it to another lane or to another
  place in its own lane (a quick swipe still scrolls). With a mouse or pen a card picks up as soon as it moves.
  A dashed slot the size of the card shows where it will land, the board scrolls sideways and the page scrolls
  up or down when you hold near an edge, and Esc or dropping far off the board puts the card back.
- Move board cards from the keyboard: with a card focused, Alt+Shift+Up and Down move it within its lane, and
  Alt+Shift+Left and Right move it to the same place in the lane beside it. Focus stays on the card and a screen
  reader hears where it went.
- A menu on each board lane: the ⋯ next to the card count renames the lane, sets where a status lane sits
  (To do, In progress or Done, which picks its icon), moves it left or right, and deletes it. Its cards go to
  the "No ..." lane, and the toast's Undo brings the lane back in its place with its cards.
- An empty board lane says "No cards" and is a taller target to drop a card on.
- Add cards by name: the + on a lane opens a field at the bottom of the lane. Type a name and press Enter to
  add the card, and the field stays open for the next one; Enter on an empty field or Esc closes it, and
  tapping away adds what you typed. Open a card to fill in the rest.
- Reorder board lanes: drag a lane by the grip next to its title (mouse, touch or pen) and drop it before or
  after another lane; the board scrolls sideways when you hold near its edge. With the keyboard, focus the grip,
  press Enter, move with the arrow keys (Home and End jump to the ends), Enter drops and Esc puts it back.
  It reorders the options of the group-by property, so the table's cells, the property menu and Claude's
  `read_page` show the same order. The "No ..." lane stays first and cannot be moved.
- Add a lane to a board: "Add lane" at the end of the board opens a new lane with its name ready to type.
  Enter or tapping away creates it as a new option of the group-by property (a status option starts in
  "todo"); Esc or an empty name leaves nothing behind. A name already in use gets a number.
- Rename a board lane in place: double-tap (or double-click) the lane title, or focus it and press F2.
  Enter or tapping away saves, Esc cancels, and an empty name changes nothing. It renames that option
  of the group-by property, so the cards in the lane, the table's cells and the option list follow in
  one step. A name already used by another option gets a number. The "No ..." lane is not renamable.

- A database can use the full width of the page. The new "Full width" button next to the Table and Board
  tabs (hidden on phones, where the page is already near full width) lets that one database break out of
  the reading column and fill the area beside the sidebar; press it again to go back. Board lanes grow to use
  the room, up to a limit, and a table with few columns stays a sensible width. The choice is kept with the
  page as an optional `wide` flag in the database block, so Claude reads and writes it too. Databases
  without it look as before.

- Rename a table column header in place: double-click it, or focus it and press F2, then type. Enter or
  clicking away saves, Esc cancels, an empty name changes nothing, and a name already used in the
  table gets a number ("Status 2"). The values in the column stay with it. A single click still opens
  the property menu, which has the same name field.

- `bun run check:markdown` runs the Markdown round-trip check in `scripts/check-markdown.mts`,
  which nothing ran before. CI does not run it yet, so run it before you push.
- You can see what Claude changed on a page. Blocks Claude added or changed since you
  last saved the page get a quiet slate rule in the left margin, and the save status
  ("Claude Code edited 4m ago") opens a list of the changes in words: "Added a to-do at
  the end: “Book the cabin”", "Changed 2 paragraphs", "Renamed from “Plan”". Each one
  takes you to its block. "Mark as reviewed" clears the marks, and so does your next edit
  to the page. This works for edits made while the page was closed too: the first MCP
  edit after your last save keeps the page as it was in a new `mcp_base` column (the
  build adds it). A screen reader hears a short summary with the status.
- "Keep both" after a save conflict. When your unsaved edits and the newer copy changed
  different blocks (you typed in a paragraph while Claude added a to-do, say), one click
  puts both together and saves. When they changed the same block, the button stays
  greyed and the bar says where they meet ("Both versions changed the same to-do list.").

- The sidebar resizes. Drag its right edge to anywhere from 208 to 480px wide, and
  double-click the edge to go back to 256px. From the keyboard, focus the edge and use
  the arrow keys, Home and End, or Enter to reset. The width is kept in a
  `sidebar_width` cookie, so it renders at that width on load.
- Clicking a block's grip opens "Turn into": the block types from the `/` menu, with a
  check on the current one. Pick one, or type to narrow the list and press Enter, to make
  a line a heading, a list or to-do item, a toggle or toggle heading, a quote or code,
  keeping its text. A list item changes on its own, a toggle's inside follows its line
  out, and Ctrl or ⌘ Z undoes it in one step. Tables, databases, sub-pages and dividers
  are still only selected by the click.
- The browser tab names the open page: "Notes | Standup Today". It follows the title as
  you type it, and the trash and connected apps read "Notes | Trash" and
  "Notes | Connected apps".

- Pictures. Paste an image (a screenshot, or "Copy image" from a browser) or drop an image
  file on a page and it is added as its own block, with an empty line after it when it ends
  the page. PNG, JPEG, WebP and GIF; one over 1600px on its longest side is shrunk to that
  before it is sent, and one that is still over 4 MB is refused. Text on the clipboard
  with the image (a spreadsheet cell, a Word paragraph) pastes as text instead. Pictures
  are kept in a new `notes_images` table (the build adds it) and shown only to a signed-in
  browser. A picture nothing refers to any more is cleared a day after it was added. Over
  MCP a picture is a line `![description](/api/images/<id>)` that Claude reads and writes
  back unchanged. Two new MCP tools, `read_image` (returns the picture itself) and
  `add_image` (base64 data and a page id; the picture is added to the end of the page),
  let Claude see and add pictures; `add_image` takes PNG, JPEG, WebP and GIF up to 3 MB and
  doesn't resize. The demo keeps pictures in the page itself,
  shrunk to 1000px and about 300 KB.
- Claude can add a picture file of any allowed size without corrupting it. `add_image`
  needs the picture written out as base64, and a model retyping hundreds of kilobytes of
  base64 garbles it. The new MCP tool `start_image_upload` (a page id and an optional
  description) replies with a one-time link and the `curl --data-binary @file` command to
  send the file to it, and the picture is added to the end of the page as Claude's edit.
  A link works once, for 10 minutes, for that page only, and takes up to 4 MB; a wrong
  file is refused without using it up. Links are kept, as hashes, in a new
  `notes_image_uploads` table (the build adds it).

### Changed

- Claude's page tools no longer load a whole page just to check that it exists: `create_page` (parent), `move_page`,
  `delete_page` and `start_image_upload` read only its title, and `add_image` loads the page once instead of twice.
  The replies and errors are unchanged. For a 2,000-block page (about 278 KB) that is 0 bytes instead of 278 KB per
  check, and `add_image` goes from 4 database statements and 556 KB to 3 statements and 278 KB.
- Saving a page title or icon no longer makes the server re-read and re-send the whole open page. The save is one
  database statement; the cached page tree is still refreshed, just after the response, and it also expires by
  itself after five minutes in case that refresh is ever lost. No change to what you see.
- Moving a page (sidebar drag, keyboard move, MCP move_page) is now one database statement instead of two when the
  move is allowed. A refused move gives the same messages as before.
- Pages open with about 14 kB (gzip) less JavaScript: the floating tools around the editor (the grip beside a block,
  the bold/italic/link bubble and the table bar) now load in a second file right after the editor is ready, instead
  of before it. They look and behave the same. First Load of a page goes from 359 kB to 345 kB, and on a slow
  connection the editor is ready about 70 to 90 ms sooner.
- Opening Trash is much faster on a large workspace: the clean-up of images no page uses now makes one pass over
  the pages instead of one pass per image (in a local test with 900 pages and 400 images, half of them unused:
  about 4.9 s to 0.3 s; with 1,520 pages and 80 images, 1.6 s to 0.15 s). The
  rule is unchanged: an image is kept if any page, including one in the trash, names it, or if it is under a day old.
- The + on a board lane no longer opens the full card dialog with an untitled card; it opens the inline
  name field instead.
- The checkbox cells in a database, the Full width toggle and the property menu's Delete and Keep buttons now use
  the shadcn Checkbox, Toggle and Button parts. Behaviour is the same. The one visible change: a checkbox cell is now
  drawn like the to-do boxes in the text (outlined, filled with a tick when checked) instead of the browser's own box. A second small change: the property menu's Delete and Keep buttons now
  show the standard 2px focus ring with an offset (they showed the browser's outline) and ease their colour on hover.
  The Radix packages were updated together.

- Autosave is much cheaper on the server. A save used to make the server render the whole
  page and the page tree again and send them back with the reply, every time you paused
  typing. Page bodies are no longer cached on the server, so a save changes nothing that
  needs refreshing and the reply is just the new version. Only a title or icon change, a
  move or the trash still refreshes the page tree. If you go back to a page and the browser
  still holds an older copy than the one you saved, the newest version is loaded.
- Coming back to the app reloads pages only after you've been away for 15 seconds or more.
  It used to reload on every return to the tab or window, even after a quick glance at
  another app, so it re-rendered the whole app on the server. Leaving to ask Claude for an
  edit still brings the edit in when you come back.
- The sidebar no longer loads every page it shows in advance. Each visible page row,
  plus Trash and Connected apps, used to ask the server for that page as soon as it
  appeared, so one load of the app made a server render for each row. A page now loads
  ahead only when the pointer rests on its row for a moment (120 ms), and passing over
  rows loads nothing.
- Opening a page reads it from the database once. The tab title and the page itself each
  read it, which became two reads once pages stopped being cached on the server.
- Pictures skip the sign-in check that runs in front of every app route. The picture
  route already checks the session itself, so each picture ran the check twice. A
  picture requested without signing in now gets "Sign in first." (401) instead of a
  redirect to the sign-in page.
- When the MCP endpoint rejects a request as malformed (a 400 from the MCP SDK), the
  reason is written to the function log, as in `mcp POST rejected: Parse error`. The log
  has no request body and no token.
- The MCP endpoint speaks the 2026-07-28 MCP protocol (MCP TypeScript SDK v2,
  `@modelcontextprotocol/server`). Claude Code opens with a `server/discover` probe in
  that protocol. The v1 SDK refused it with a 400, so Claude Code fell back to the older
  handshake: five requests per connection, one of them an error. It now connects in
  three requests with no error. Older clients still use the handshake and behave as before.
- The MCP tools now tell Claude that page bodies can hold Markdown tables and dates
  written as `@YYYY-MM-DD`, which the app shows as date chips. Both already worked, but
  Claude wasn't told about them.
- The source no longer has code comments. CONTRIBUTING now asks for the reasoning in the
  commit message and the pull request instead, and the pull request checklist includes
  `bun run test`.
- The quick switcher offers the five pages you opened last first, before the rest of the
  tree. The list is kept in this browser only.
- To-do checkboxes are drawn from the slate colors instead of left to the browser: an
  outlined box that fills with the text color when checked. In dark mode they no longer
  look like grey, disabled squares.
- In the demo, the browser tab reads "note-scion demo | <page>", as the demo's other
  tabs and its sidebar do. Your own copy keeps "Notes | <page>".
- "Your workspace is empty" and the demo's "This page isn't here" use the same large
  heading as the trash and connected apps. The deleted-page bar's button reads "Back to
  your pages".
- The `/` menu is grouped (Basic, Lists, Inserts) and shorter: 14 items instead of 17.
  "Toggle list" is now "Toggle", and the three toggle headings come up when you type
  "toggle" or "h1" to "h3", as they always could in Turn into. Table reads "A simple grid
  of cells" and Database "Rows with properties, Table and Board views", so the two are
  easier to tell apart.
- The demo's Claude edit is easier to see. When the simulated edit lands, the page scrolls
  to the new to-do, and the line beside the button says what happened and where to look
  (or, if you were typing, to choose what to keep). On a phone the button sits under the
  page title, so it's on screen without scrolling.
- A save conflict shows what changed before you choose. "See what changed" (it was "Show
  the newer version") lists both sides in words, "Only in the newer version" and "Only in
  yours", measured against the copy you both started from. The whole newer page as
  Markdown is one click further. The panel is shorter on touch screens, where the
  keyboard takes room too.
- The page icon picker offers about 350 emoji instead of 48, in groups (notes and work,
  ideas and status, tech, home, travel, nature, food, activities, people and symbols),
  with a search field at the top. Typing shows the matches as one grid, best first
  ("heart" leads with ❤️; "blue heart" and "food" work too), Enter picks the first, and
  the arrow keys move from the field into the grid.
  On a touchscreen the field waits for a tap, so the keyboard doesn't cover the grid.
- Toggles fold open and closed instead of snapping: the blocks inside grow out of the
  summary and fold back into it, with the same timing as sub-pages in the sidebar. The
  `/`, `@` and Turn into menus fade in with a slight drift away from their line. With
  reduced motion turned on, toggles only fade in and menus only fade.
- The date picker, the Turn into menu, the icon picker's emoji grid and the toast library
  load the first time they are used instead of with the page. About 17 kB less JavaScript
  on a page (the editor page 367 to 350 kB); nothing looks or behaves differently.
- A board can be renamed. In a database's board view, tap the pencil next to the tab (or press F2 on the tab),
  type a name and press Enter; Esc cancels, and an empty name goes back to "Board". The name is kept in the
  database block (`views.boardName`), so Claude reads and writes it with the page and old boards are unchanged.

### Fixed

- The site now serves a real `/robots.txt` that asks every crawler to stay out. Before, the path fell through
  to the page route, ran a function and redirected to the sign-in page, which crawlers read as "allow
  everything"; an AI crawler was fetching the demo and its scripts about 3,000 times an hour. MCP clients and
  OAuth discovery do not read robots.txt and work as before.
- Breadcrumb links no longer prefetch their pages each time a page opens, which ran a server render per
  ancestor. They load on click, like the sidebar's links.
- Lanes with cards no longer get pushed off the side of a board by empty lanes. An empty lane folds into a slim
  strip with its name, count and +, and opens again while a card is held over it, while a card is added to it and
  while it is renamed. A full-width board with seven lanes now shows them all on a laptop screen.
- The margin rule that marks Claude's changes now sits beside a full-width database, not across its second lane.
- Claude's `update_page` drops copies of `read_page`'s Title, Icon, Path, Sub-pages, Updated and URL lines from
  the start of a new body, and its description says to leave them out. Agents that wrote a page back as they read
  it piled one more copy of those lines on top of the page with each save.
- A page can no longer be moved into itself by writing its id in capital letters (Claude's `move_page` accepted
  that). Page ids are now compared without regard to case when moving, a page is never its own parent, and the
  queries that walk a page's sub-pages stop on a loop instead of running forever.
- Closing the search dialog or a database row dialog with Esc now puts keyboard focus back on the control that
  opened it, instead of dropping it to the top of the page.
- Screen readers now read the database table and the search results correctly: the "New row" button no longer sits inside
  the table, the search list no longer holds a separator between its groups, the block drag handle no longer claims a
  menu it cannot open from the keyboard, and the demo note in the sidebar footer is no longer inside the menu list.
- Voice control and screen readers get better names: a board card is now named by what you see on it ("Open" followed by
  the title and chips), board lane titles are real headings, the sidebar is a labelled landmark, and each to-do's text
  is no longer spoken a third time.
- A screen reader no longer reads "Editing", "Saving…" and "Saved" on every pause while you type: it hears "Saved" once
  per save, and "Couldn't save this page" when saving fails. The board's spoken updates ("moved to Done…") are cleared after
  a few seconds instead of lingering.
- To-do checkboxes and the sidebar logo link are now at least 24 px to hit (WCAG 2.5.8), so a mouse or finger lands on
  them more easily. The checkbox looks exactly as before; only the area that reacts to a click grew.
- The ring around a selected block (paragraph, table, database, board, image and the title) is now easy to see: it uses the focus-ring colour (about 5.2:1 on the light page and 3.8:1 on the dark page, where the old ring was 1.4:1 and 1.5:1) instead of the faint border colour, which meets the 3:1 contrast WCAG 1.4.11 asks for. Ordinary borders are unchanged.
- Clicking or tapping a board card opens it again. The board's screen reader announcements sat inside the
  editor, so opening the card's dialog changed the editor's markup and the board was redrawn, closing the
  dialog at once. The announcements now live outside the editor.
- A selected full-width database no longer leaves an empty outlined frame at the old text-column position: the selection ring now follows the database block itself.
- One cleaner at the write boundary (`updatePage`) now covers every writer, the editor's autosave and Claude over MCP alike. Before, the property and option names were cleaned but a few things slipped past it and could stop a page from saving, because Postgres rejects NUL and lone surrogates: the text in database cells and in the page body, row ids from MCP, and page titles and icons that arrived through MCP. Cell text keeps tabs, new lines and right-to-left marks and loses only control characters; row ids, titles and icons are capped by code points, so an emoji is never split. Every database block in a write goes through the same `normalizeDatabase` as when it loads.
- A cell stored under both an old raw property name (for example with a hidden direction mark) and its cleaned name now keeps the value under the cleaned name instead of the old one. Cells stored only under the old name still load.

- A page with a long list of sub-pages no longer pushes the pages below it out of reach in the sidebar.
  Once it has more than 12 sub-pages, they scroll inside a box about 40% of the window tall, so the pages
  below it stay in view. The page you have open is also scrolled into view when the sidebar shows it.
- Names of properties, options and databases are cleaned the same way the board name is. They are
  capped by characters, not UTF-16 units, so an emoji at the limit is no longer cut in half, and control,
  bidirectional-override and line-separator characters and broken surrogates become spaces. A cut emoji or a
  NUL character made the database refuse to save the page, and the same names could arrive through Claude.
- Screen readers now hear the `/`, `@` and Turn into menus. Focus stays in the text, so
  the text now points at the open list and at the highlighted item, and "No matching
  blocks" is read out.
- Each page has a level-1 heading with its title for screen readers, so jumping by
  heading lands on it.
- On a touchscreen, a page's ⋯ menu in the sidebar can move it: up, down, into the page
  above or out a level, the same moves as Alt Shift and an arrow key. Dragging needs a
  mouse, so before this a page couldn't change place on a phone.
- Text fields have a darker outline (Slate Pencil, in both themes), so their edge reads
  at 3:1 or more. "Untitled", "Empty", the title placeholder and a picture's caption
  prompt are no longer faded below 4.5:1, and the sidebar's "New page" and its other
  secondary text are a little darker.
- A dialog's close cross has a 32px hit area (40px on touch) instead of 16px.
- With reduced motion turned on, dialogs, popovers, tooltips and the phone sidebar only
  fade, without the zoom or slide.
- Pictures further down a page load as you scroll to them instead of all at once.
- The dialog backdrop is Night Ink instead of pure black, and the sidebar's Ctrl K hint
  uses the 10px uppercase kbd style like the other key hints.

- Pictures hold their room while they load (a soft placeholder at their saved size), say
  "This image couldn't be loaded" when the file is gone, and take a caption: click a
  picture and type under it. The caption is its description, so Claude reads it too.
- A board wider than the page fades out at its right edge while more columns lie beyond
  it, and the fade goes when you reach the last one.
- The demo's footer note and the Ctrl K hint in the sidebar are a little darker and larger.
- The login page names the app and says what it is, with its form sitting a little above centre.
- On a narrow screen the breadcrumb keeps room for the open page's name and gives the
  ancestor page less, instead of squeezing both.
- A database's long names and text now end in an ellipsis where they don't fit, instead of
  being cut off in the middle of a letter. Click a cell to read all of it, or open the row.
- Moving the cursor up a long page (arrow keys, or typing at its end) no longer leaves the
  line you're on hidden under the top bar. The page now scrolls to keep it clear of the
  bar, and off the bottom edge.
- Clicking into a page that was written in Markdown (by Claude over MCP, or the demo's
  sample pages) no longer counts as an edit. The save status said "Editing" and the
  page was saved again unchanged, which could also turn a later edit from Claude into a
  conflict. The check now compares the page as the editor holds it, with its default
  attributes and key order.
- Clicking a sub-page link inside a page no longer throws an error in the editor ("Selection
  passed to setSelection must point at the current document") as the page opens.
- Scrolling the icon picker no longer lags. Over a transparent background at 1x zoom,
  Chrome scrolled the grid by repainting it, so all ~350 colour emoji were drawn again
  on every wheel tick. The grid now has the popover's own opaque background, so it is
  drawn once when the picker opens and then scrolls on the compositor.
- On a touchscreen, to-do checkboxes, the toggle arrow, the date "Clear" button and sub-page
  link rows are now at least 40px to tap (the checkbox is 20px with an invisible area around
  it, so lines don't get taller). They were 16px, 24px, 24px and 29px.
- The login page has a show/hide button on the password field, and no longer focuses the
  field on a phone, where that raised the keyboard before you'd seen the page.
- Placeholder text is easier to read: a table's empty cells at full muted colour, and the
  "Untitled" page title at 75% instead of 60% opacity.
- A page loads about 48 kB less JavaScript (420 to 372 kB first load on a page, 425 to 377
  on the demo). The block grip's library pulled in Yjs, which note-scion doesn't use, and
  the Mod+K switcher and its command-palette library now load the first time you open it.
- The database views (table, board, row dialog and menus) load the first time a page with
  a database opens, so pages without one carry about 8 kB less (372 to 364 kB).
- The database views' hover transitions run at their intended 120ms; Tailwind had been
  dropping `duration-[120ms]` as ambiguous.
- A hung `/api/mcp` call now fails after 30 seconds instead of the platform's 300, so one
  stuck request can't hold a function open for five minutes.

## [1.1.0] - 2026-11-09

### Added

- Databases. Type `/database` for a block of rows with typed properties (title, text, select,
  status, date, checkbox and number), shown as a Table or a Board with tabs on the block. The
  table edits cells in place; the board groups the rows by a select or status property, and a
  card moves by dragging or by its "Move to" menu. Open a row for all of it, and add,
  rename or delete properties and their options from a column's header. A database lives
  in the page itself, so it needs no new tables, and saves and undoes like the rest of the
  page. Over MCP it is a fenced `note-database` block of JSON that reads and writes back
  unchanged, and appending to a page never touches it.
- Toggles. Type `/toggle` for a toggle list or a toggle heading 1 to 3, or `>` and a space
  at the start of a line (`#`, `##` or `###` and then `>` for a heading). "Turn into" in
  the `/` menu makes a line you've already written into one. The arrow, or Ctrl or ⌘
  Enter, opens and closes a toggle, and whether it is open is saved with the page. Any
  block can go inside, including more toggles. Over MCP a toggle is HTML,
  `<details open><summary>Title</summary>`, with the blocks inside it as Markdown.
- After an MCP client edits a page, its save status says which app made the change and
  how long ago ("Claude Code edited 4m ago"), until you edit the page again. Stored in
  two new columns, `notes_pages.mcp_editor` and `mcp_edited_at`, which the build adds.
- The demo's "Working with Claude" page can simulate an edit from Claude: after a short
  countdown, a to-do lands on the page as an MCP edit would, with the save status naming
  Claude, or the conflict bar if you're still typing. The welcome page points to it and
  now ends on deploying your own copy.
- The demo has a "Deploy your own" link in its top bar, on phones too. It and the "Your
  own copy" sample page both go to the README's Deploy section.
- Tables. Type `/table` for a 3×3 table with a header row; a toolbar above it adds and
  removes rows and columns, and the whole table moves by its grip. Tables read and write
  as GitHub-flavoured Markdown tables over MCP.
- In a conflict, "Show the newer version" opens the stored copy as Markdown, so you can
  see what you'd keep or replace before choosing.
- Pages move in the sidebar from the keyboard: with a page focused, Alt+Shift+Up and Down
  move it past its neighbours, Alt+Shift+Right nests it inside the page above, and
  Alt+Shift+Left moves it out of its parent.
- After a restore, the trash shows "Restored "…". Open it", with a link to the page.
- Click an `@` date, in a page or its title, to change it from a calendar. Enter on a
  selected date opens it too; arrow keys move by day and week, Page Up and Page Down by
  month. The new day is stored, so Claude reads it over MCP.

### Changed

- `>` and a space now starts a toggle instead of a quote. A quote is `"` and a space, and
  stays in the `/` menu. A straight double quote at the start of a line followed by a space
  now turns the line into a quote block as you type; Ctrl+Z puts the characters back.
- The sidebar moves with more care. Hiding and showing it slides and settles (260ms in,
  180ms out) instead of a linear 200ms, and its contents fade as it goes. Opening a page
  in the tree grows its sub-pages out of the row, and closing it folds them back. Rows
  change color on hover over 120ms, and the sidebar on phones opens in 300ms rather than
  500ms. With reduced motion, nothing slides or grows; the phone sidebar and sub-pages
  fade instead.
- The demo is called note-scion in its sidebar and browser tab, and its Demo badge is
  larger. The footer's "Deploy your own" and the Copy link button are gone from the demo.
- The demo's copy only says what's true there: its trash doesn't mention Claude, and
  says Reset demo clears it. On phones and tablets, the sample pages say tap, Search and +
  instead of Ctrl K, hover and drag.
- The conflict bar says the page changed "in another tab or by Claude" rather than
  "probably by Claude".
- The page tree is one stop in the tab order, with arrow keys to move, open and close
  pages, and each page link says whether it's expanded. A "Skip to page" link goes
  straight to the page title.
- In the trash, Restore buttons name their page, focus moves to the next page after a
  restore or delete, and a screen reader hears what happened. Cancelling a confirm
  returns focus to the button that opened it.
- The red of destructive buttons and error text is darker in light mode (#DC2626), and
  red buttons in dark mode use dark text, so both read at 4.5:1 or more.
- Sidebar titles use the whole row. With a mouse, a page's trash and + appear over the
  end of its title on hover; on touch screens they're one 40px "⋯" menu.
- On phones, the top bar keeps room for the page's name; a long save status shortens
  first.
- The quick switcher stays in place as you type instead of re-centring, and a match in
  a page's text shows the words around it.
- The demo's empty state can bring back the sample pages.
- `@` dates work in page titles as they do in the body: "@today" in a title reads
  Today, then Yesterday, then its full date, in the title, the sidebar, breadcrumbs, the
  quick switcher and sub-page links. Titles store the date as `@YYYY-MM-DD`, which
  Claude can read and write over MCP.
- Screen readers read an `@` date as "Tomorrow", not "at Tomorrow".
- An `@` date more than a day away shows its full date, "November 8, 2026", instead of
  "Nov 8". Yesterday, today and tomorrow still read as words.
- The conflict bar's choices are "Keep my version" and "Keep the newer version", neither
  styled as the default, and it says the version you keep replaces the other.
- The demo's welcome page leads with what note-scion does and links straight to Working
  with Claude. The Claude page is shorter, so its simulate button is in view on a laptop,
  and the sample deploy page is called "Your own copy".
- Links in a page's text are underlined in the secondary ink instead of the hairline
  color, so they can be seen.
- Below 640px the save status reads "Claude edited" without the time, so the page name
  keeps its room.
- The page column keeps its scrollbar's room on short pages, so it no longer shifts
  sideways between pages, and toasts centre on the page column, not the window.
- The empty state reads "Your workspace is empty". To-do checkboxes are named by their
  text for screen readers.

### Fixed

- A date in a database can be cleared on a phone or tablet: the clear button, which only
  showed on hover, is now always visible on screens without hover.
- An authenticated `GET /api/mcp` now gets `405 Method Not Allowed` at once. Before, it
  opened a notification stream that nothing ever wrote to, and held the function open
  until Vercel's 300-second timeout. `POST` and `DELETE` work as before, and a request
  without a token still gets `401`.
- The `/` and `@` menus no longer cover the line being typed or run off the bottom of the
  screen. They open above the line when there's more room there, including above a
  phone's keyboard.
- A long save status no longer overlaps the breadcrumb of a top-level page on phones.
- A page restored in the trash and deleted again while the trash was open now shows up
  there again.
- Resetting the demo from its empty state no longer leaves a blank page.
- The "Type '/' for commands" hint no longer shows on a new page while you're typing its
  title.
- The MCP tools now say that a page created inside another isn't linked from the parent's
  body, and that an `@` date never links to a page, so Claude adds a real sub-page link
  instead of a date.
- When Claude's edit lands on a page you have open, your cursor stays where it was.
  Before, it jumped to the end of the new text, so what you typed next went into
  Claude's words.
- Opening a page that ends in a list no longer counts as an edit. It cost a needless
  save, and if Claude's edit arrived then it showed as a conflict nobody caused.
- In the demo, typing anything during the simulated edit's countdown makes a conflict;
  before, only typing in its last moment did. Repeated simulated edits add different
  to-dos.
- Enter in the quick switcher opens a page found by its text instead of making a new
  page named after the search.
- Claude adding to the end of a page (`update_page` in append mode) no longer overwrites a
  save you make at that moment. It reads the page again and adds to what you saved, and
  after three tries in a row it stops with an error and writes nothing, telling Claude to
  read the page and retry.

## [1.0.0] - 2026-11-06

The first public release.

### Added

- Block editor with headings, lists, to-dos, quotes, code blocks and dividers, a `/` menu,
  Markdown shortcuts and drag handles.
- Nested pages with a drag-and-drop page tree and sub-page blocks.
- `@` dates that read as relative dates (Today, Tomorrow, Nov 12).
- Quick switcher (`Ctrl K` / `⌘ K`) with title and full-text search.
- Autosave with conflict detection, so edits from the app and from MCP never silently
  overwrite each other.
- Trash with 30-day retention and undo.
- A public demo at `/demo` that runs the whole workspace in the browser, with pages kept
  in localStorage and no login. All its routes are static files.
- Guards that keep strangers from using up free-tier limits: token and client id shape
  checks before any database query, and a capped, self-cleaning client registration.
- Remote MCP server with seven tools, and an OAuth 2.1 authorization server with dynamic
  client registration, PKCE and refresh-token rotation.
- Server-side page caching and prefetch on hover.
- Light and dark themes.
- One-click deploy to Vercel with Neon; the build creates the tables.

[Unreleased]: https://github.com/pradprat/note-scion/compare/v1.1.0...HEAD
[1.1.0]: https://github.com/pradprat/note-scion/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/pradprat/note-scion/releases/tag/v1.0.0
