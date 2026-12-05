import { parseISODate } from "./dates";

export const PROPERTY_TYPES = ["title", "text", "select", "status", "date", "checkbox", "number"] as const;
export type PropertyType = (typeof PROPERTY_TYPES)[number];

export const PROPERTY_LABELS: Record<PropertyType, string> = {
  title: "Title",
  text: "Text",
  select: "Select",
  status: "Status",
  date: "Date",
  checkbox: "Checkbox",
  number: "Number",
};

export const STATUS_GROUPS = ["todo", "doing", "done"] as const;
export type StatusGroup = (typeof STATUS_GROUPS)[number];

export interface DbOption {
  name: string;
  group?: StatusGroup;
}

export interface DbProperty {
  name: string;
  type: PropertyType;
  options?: DbOption[];
}

export type CellValue = string | number | boolean;

export interface DbRow {
  id: string;
  cells: Record<string, CellValue>;
}

export interface DbViews {
  active: "table" | "board";
  groupBy?: string;
  boardName?: string;
  wide?: true;
}

export const BOARD_NAME = "Board";
const MAX_BOARD_NAME = 60;
const MAX_TITLE = 200;

export const boardLabel = (db: DatabaseData): string => db.views.boardName || BOARD_NAME;

const UNSAFE_CHARS =
  /[\u0000-\u001f\u007f-\u009f\u061c\u200e\u200f\u2028\u2029\u202a-\u202e\u2066-\u2069\ufeff]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g;

const capPoints = (text: string, max: number): string => {
  if (text.length <= max) return text;
  const letters = Array.from(text.length > max * 2 ? text.slice(0, max * 2) : text);
  return letters.slice(0, max).join("");
};

export const capBoardName = (name: string): string => capPoints(name, MAX_BOARD_NAME);

export function cleanLabel(value: unknown, max: number): string {
  const text = typeof value === "string" ? value : "";
  return capPoints(text.replace(UNSAFE_CHARS, " ").replace(/\s+/g, " ").trim(), max).trim();
}

export const cleanLine = (value: unknown, max: number): string =>
  capPoints(typeof value === "string" ? value.replace(UNSAFE_CHARS, " ") : "", max);

const cleanTitle = (value: unknown): string => cleanLine(value, MAX_TITLE);

export function cleanBoardName(value: unknown): string | undefined {
  const name = cleanLabel(value, MAX_BOARD_NAME);
  return name && name !== BOARD_NAME ? name : undefined;
}

export interface DatabaseData {
  title: string;
  properties: DbProperty[];
  rows: DbRow[];
  views: DbViews;
}

const MAX_NAME = 120;
const MAX_TEXT = 20_000;
const RESERVED = new Set(["__proto__", "constructor", "prototype"]);

export const isOptionType = (type: PropertyType) => type === "select" || type === "status";

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const has = (object: object, key: string) => Object.prototype.hasOwnProperty.call(object, key);

let counter = 0;
export function newId(prefix = "r"): string {
  counter = (counter + 1) % 1_679_616;
  return `${prefix}${Date.now().toString(36).slice(-4)}${counter.toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
}

export function cleanName(value: unknown, fallback: string): string {
  const name = cleanLabel(value, MAX_NAME);
  if (!name) return fallback;
  return RESERVED.has(name) ? `${name}_` : name;
}

export function uniqueName(taken: Iterable<string>, name: string): string {
  const used = new Set(taken);
  if (!used.has(name)) return name;
  for (let n = 2; ; n++) {
    const candidate = `${name} ${n}`;
    if (!used.has(candidate)) return candidate;
  }
}

export const defaultOptions = (type: PropertyType): DbOption[] | undefined => {
  if (type === "status") {
    return [
      { name: "Not started", group: "todo" },
      { name: "In progress", group: "doing" },
      { name: "Done", group: "done" },
    ];
  }
  return type === "select" ? [] : undefined;
};

export function newDatabase(): DatabaseData {
  return {
    title: "",
    properties: [
      { name: "Name", type: "title" },
      { name: "Status", type: "status", options: defaultOptions("status") },
      { name: "Date", type: "date" },
    ],
    rows: [0, 1, 2].map(() => ({ id: newId(), cells: {} })),
    views: { active: "table", groupBy: "Status" },
  };
}

function coerce(type: PropertyType, value: unknown): CellValue | null {
  switch (type) {
    case "title":
    case "text": {
      const text = typeof value === "string" ? value : typeof value === "number" ? String(value) : "";
      return text ? text.slice(0, MAX_TEXT) : null;
    }
    case "number": {
      const number = typeof value === "string" && value.trim() ? Number(value) : value;
      return typeof number === "number" && Number.isFinite(number) ? number : null;
    }
    case "checkbox":
      return value === true || value === "true" ? true : null;
    case "date":
      return typeof value === "string" && parseISODate(value) ? value : null;
    case "select":
    case "status": {
      const name = cleanLabel(value, MAX_NAME);
      return name || null;
    }
  }
}

function normalizeOptions(type: PropertyType, input: unknown): DbOption[] {
  const seen = new Set<string>();
  const options: DbOption[] = [];
  for (const entry of Array.isArray(input) ? input : []) {
    const raw: Record<string, unknown> = isObject(entry) ? entry : { name: entry };
    const name = coerce("select", raw.name);
    if (typeof name !== "string" || seen.has(name)) continue;
    seen.add(name);
    const group = (STATUS_GROUPS as readonly unknown[]).includes(raw.group) ? (raw.group as StatusGroup) : "todo";
    options.push(type === "status" ? { name, group } : { name });
  }
  return options;
}

export function normalizeDatabase(input: unknown): DatabaseData {
  const source = isObject(input) ? input : {};
  const title = cleanTitle(source.title);

  const names = new Set<string>();
  const claimed = new Set<string>();
  const stored = new Map<DbProperty, string>();
  let properties: DbProperty[] = [];
  let hasTitle = false;
  for (const entry of Array.isArray(source.properties) ? source.properties : []) {
    if (!isObject(entry)) continue;
    let type = (PROPERTY_TYPES as readonly unknown[]).includes(entry.type) ? (entry.type as PropertyType) : "text";
    if (type === "title") {
      if (hasTitle) type = "text";
      hasTitle = true;
    }
    const name = uniqueName(names, cleanName(entry.name, PROPERTY_LABELS[type]));
    names.add(name);
    const property: DbProperty = isOptionType(type) ? { name, type, options: normalizeOptions(type, entry.options) } : { name, type };
    if (typeof entry.name === "string" && !claimed.has(entry.name)) {
      claimed.add(entry.name);
      stored.set(property, entry.name);
    }
    properties.push(property);
  }
  if (!hasTitle) properties.unshift({ name: uniqueName(names, "Name"), type: "title" });
  properties = [...properties.filter((p) => p.type === "title"), ...properties.filter((p) => p.type !== "title")];

  const rows: DbRow[] = [];
  const ids = new Set<string>();
  for (const entry of Array.isArray(source.rows) ? source.rows : []) {
    const raw = isObject(entry) ? entry : {};
    const cells: Record<string, CellValue> = {};
    const given = isObject(raw.cells) ? raw.cells : {};
    for (const property of properties) {
      const raw = stored.get(property);
      const key = raw !== undefined && has(given, raw) ? raw : (raw === property.name || !claimed.has(property.name)) && has(given, property.name) ? property.name : null;
      if (key === null) continue;
      const value = coerce(property.type, given[key]);
      if (value === null) continue;
      if (isOptionType(property.type) && !property.options!.some((o) => o.name === value)) {
        property.options!.push(property.type === "status" ? { name: value as string, group: "todo" } : { name: value as string });
      }
      cells[property.name] = value;
    }
    let id = typeof raw.id === "string" && raw.id.trim() ? raw.id.trim().slice(0, 60) : newId();
    while (ids.has(id)) id = newId();
    ids.add(id);
    rows.push({ id, cells });
  }

  const views = isObject(source.views) ? source.views : {};
  const groupable = properties.filter((p) => isOptionType(p.type));
  const groupBy =
    groupable.find((p) => typeof views.groupBy === "string" && stored.get(p) === views.groupBy) ??
    groupable.find((p) => p.name === views.groupBy) ??
    groupable[0];
  const active = views.active === "board" ? "board" : "table";
  const boardName = cleanBoardName(views.boardName);
  const wide = views.wide === true;
  return {
    title,
    properties,
    rows,
    views: { active, ...(groupBy && { groupBy: groupBy.name }), ...(boardName && { boardName }), ...(wide && { wide: true as const }) },
  };
}

export type NumberInput = { kind: "empty" } | { kind: "valid"; value: number } | { kind: "invalid" };

export function parseNumberInput(text: string): NumberInput {
  const trimmed = text.trim();
  if (!trimmed) return { kind: "empty" };
  if (!/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(trimmed)) return { kind: "invalid" };
  const value = Number(trimmed);
  return Number.isFinite(value) ? { kind: "valid", value } : { kind: "invalid" };
}

export const cellOf = (row: DbRow, name: string): CellValue | undefined =>
  has(row.cells, name) ? row.cells[name] : undefined;

export const titleProperty = (db: DatabaseData): DbProperty => db.properties[0];

export const groupableProperties = (db: DatabaseData) => db.properties.filter((p) => isOptionType(p.type));

export const groupProperty = (db: DatabaseData): DbProperty | undefined =>
  groupableProperties(db).find((p) => p.name === db.views.groupBy) ?? groupableProperties(db)[0];

export interface BoardColumn {
  key: string | null;
  group?: StatusGroup;
  rows: DbRow[];
}

export function boardColumns(db: DatabaseData, property: DbProperty): BoardColumn[] {
  const columns: BoardColumn[] = (property.options ?? []).map((o) => ({ key: o.name, group: o.group, rows: [] }));
  const none: BoardColumn = { key: null, rows: [] };
  for (const row of db.rows) {
    const value = cellOf(row, property.name);
    (columns.find((c) => c.key === value) ?? none).rows.push(row);
  }
  return [none, ...columns];
}

const withProperty = (db: DatabaseData, name: string, change: (p: DbProperty) => DbProperty): DatabaseData => ({
  ...db,
  properties: db.properties.map((p) => (p.name === name ? change(p) : p)),
});

export const setTitle = (db: DatabaseData, title: string): DatabaseData => ({ ...db, title: cleanTitle(title) });

export function addRow(db: DatabaseData, cells: Record<string, CellValue> = {}): { db: DatabaseData; id: string } {
  const row: DbRow = { id: newId(), cells };
  return { db: { ...db, rows: [...db.rows, row] }, id: row.id };
}

export const deleteRow = (db: DatabaseData, id: string): DatabaseData => ({
  ...db,
  rows: db.rows.filter((r) => r.id !== id),
});

export function setCell(db: DatabaseData, rowId: string, name: string, value: CellValue | null): DatabaseData {
  const property = db.properties.find((p) => p.name === name);
  if (!property) return db;
  const clean = value === null ? null : coerce(property.type, value);
  const next = withOption(db, property, clean);
  return {
    ...next,
    rows: next.rows.map((row) => {
      if (row.id !== rowId) return row;
      const cells = { ...row.cells };
      if (clean === null) delete cells[name];
      else cells[name] = clean;
      return { ...row, cells };
    }),
  };
}

function withOption(db: DatabaseData, property: DbProperty, value: CellValue | null): DatabaseData {
  if (!isOptionType(property.type) || typeof value !== "string" || property.options!.some((o) => o.name === value)) {
    return db;
  }
  return addOption(db, property.name, value);
}

export function addProperty(db: DatabaseData, type: PropertyType, name?: string): { db: DatabaseData; name: string } {
  const unique = uniqueName(
    db.properties.map((p) => p.name),
    cleanName(name, PROPERTY_LABELS[type])
  );
  const kind = type === "title" ? "text" : type;
  const options = defaultOptions(kind);
  const property: DbProperty = options ? { name: unique, type: kind, options } : { name: unique, type: kind };
  let next: DatabaseData = { ...db, properties: [...db.properties, property] };
  if (isOptionType(kind) && !groupProperty(db)) next = { ...next, views: { ...next.views, groupBy: unique } };
  return { db: next, name: unique };
}

export function renameProperty(db: DatabaseData, from: string, to: string): DatabaseData {
  const target = uniqueName(
    db.properties.filter((p) => p.name !== from).map((p) => p.name),
    cleanName(to, from)
  );
  if (target === from || !db.properties.some((p) => p.name === from)) return db;
  const renamed = withProperty(db, from, (p) => ({ ...p, name: target }));
  return {
    ...renamed,
    rows: renamed.rows.map((row) => {
      if (!has(row.cells, from)) return row;
      const cells: Record<string, CellValue> = {};
      for (const [key, value] of Object.entries(row.cells)) cells[key === from ? target : key] = value;
      return { ...row, cells };
    }),
    views: { ...renamed.views, ...(renamed.views.groupBy === from && { groupBy: target }) },
  };
}

export function deleteProperty(db: DatabaseData, name: string): DatabaseData {
  const property = db.properties.find((p) => p.name === name);
  if (!property || property.type === "title") return db;
  const next: DatabaseData = {
    ...db,
    properties: db.properties.filter((p) => p.name !== name),
    rows: db.rows.map((row) => {
      if (!has(row.cells, name)) return row;
      const cells = { ...row.cells };
      delete cells[name];
      return { ...row, cells };
    }),
  };
  return normalizeDatabase({ ...next, views: { ...next.views, groupBy: db.views.groupBy === name ? undefined : db.views.groupBy } });
}

export function addOption(db: DatabaseData, propertyName: string, name: string, group?: StatusGroup): DatabaseData {
  const clean = cleanName(name, "");
  return withProperty(db, propertyName, (p) => {
    if (!isOptionType(p.type) || !clean || p.options!.some((o) => o.name === clean)) return p;
    const option: DbOption = p.type === "status" ? { name: clean, group: group ?? "todo" } : { name: clean };
    return { ...p, options: [...p.options!, option] };
  });
}

export const NEW_LANE = "New lane";

/** The name a new option would get: `name` cleaned, numbered if another option already has it. */
export function freeOptionName(db: DatabaseData, propertyName: string, name: string = NEW_LANE): string {
  const taken = db.properties.find((p) => p.name === propertyName)?.options?.map((o) => o.name) ?? [];
  return uniqueName(taken, cleanName(name, NEW_LANE));
}

/** Appends one option (a board lane) with a free name; a status option starts in `group` (default "todo"). */
export function addLane(
  db: DatabaseData,
  propertyName: string,
  name: string = NEW_LANE,
  group: StatusGroup = "todo"
): { db: DatabaseData; name: string } {
  const property = db.properties.find((p) => p.name === propertyName);
  if (!property || !isOptionType(property.type)) return { db, name: "" };
  const unique = freeOptionName(db, propertyName, name);
  const option: DbOption = property.type === "status" ? { name: unique, group } : { name: unique };
  return {
    db: withProperty(db, propertyName, (p) => ({ ...p, options: [...(p.options ?? []), option] })),
    name: unique,
  };
}

export function renameOption(db: DatabaseData, propertyName: string, from: string, to: string): DatabaseData {
  const property = db.properties.find((p) => p.name === propertyName);
  if (!property?.options) return db;
  const target = uniqueName(
    property.options.filter((o) => o.name !== from).map((o) => o.name),
    cleanName(to, from)
  );
  if (target === from) return db;
  const renamed = withProperty(db, propertyName, (p) => ({
    ...p,
    options: p.options!.map((o) => (o.name === from ? { ...o, name: target } : o)),
  }));
  return {
    ...renamed,
    rows: renamed.rows.map((row) =>
      cellOf(row, propertyName) === from ? { ...row, cells: { ...row.cells, [propertyName]: target } } : row
    ),
  };
}

export function setOptionGroup(db: DatabaseData, propertyName: string, name: string, group: StatusGroup): DatabaseData {
  return withProperty(db, propertyName, (p) =>
    p.type === "status" ? { ...p, options: p.options!.map((o) => (o.name === name ? { ...o, group } : o)) } : p
  );
}

export function deleteOption(db: DatabaseData, propertyName: string, name: string): DatabaseData {
  const removed = withProperty(db, propertyName, (p) => ({ ...p, options: p.options?.filter((o) => o.name !== name) }));
  return {
    ...removed,
    rows: removed.rows.map((row) => {
      if (cellOf(row, propertyName) !== name) return row;
      const cells = { ...row.cells };
      delete cells[propertyName];
      return { ...row, cells };
    }),
  };
}

/**
 * Undoes deleteOption: puts `option` back at `index` (clamped) unless an option of that name exists again,
 * and gives it back to the rows in `rowIds` that still exist and have no value for the property.
 */
export function restoreOption(db: DatabaseData, propertyName: string, option: DbOption, index: number, rowIds: string[]): DatabaseData {
  const property = db.properties.find((p) => p.name === propertyName);
  if (!property || !isOptionType(property.type)) return db;
  const options = property.options ?? [];
  const back: DbOption = property.type === "status" ? { name: option.name, group: option.group ?? "todo" } : { name: option.name };
  const next = options.some((o) => o.name === option.name)
    ? db
    : withProperty(db, propertyName, (p) => {
        const list = [...options];
        list.splice(Math.max(0, Math.min(list.length, index)), 0, back);
        return { ...p, options: list };
      });
  const ids = new Set(rowIds);
  return {
    ...next,
    rows: next.rows.map((row) =>
      ids.has(row.id) && cellOf(row, propertyName) === undefined ? { ...row, cells: { ...row.cells, [propertyName]: option.name } } : row
    ),
  };
}

export function moveOption(db: DatabaseData, propertyName: string, name: string, by: -1 | 1): DatabaseData {
  return withProperty(db, propertyName, (p) => {
    const options = [...(p.options ?? [])];
    const from = options.findIndex((o) => o.name === name);
    const to = from + by;
    if (from < 0 || to < 0 || to >= options.length) return p;
    [options[from], options[to]] = [options[to], options[from]];
    return { ...p, options };
  });
}

/** Put the option `name` at index `to` (clamped) of the property's options. The one order for the board, table and menus. */
export function moveOptionTo(db: DatabaseData, propertyName: string, name: string, to: number): DatabaseData {
  const property = db.properties.find((p) => p.name === propertyName);
  const options = property?.options;
  const from = options?.findIndex((o) => o.name === name) ?? -1;
  if (!options || from < 0) return db;
  const at = Math.max(0, Math.min(options.length - 1, Math.trunc(to) || 0));
  if (at === from) return db;
  const next = [...options];
  next.splice(at, 0, next.splice(from, 1)[0]);
  return withProperty(db, propertyName, (p) => ({ ...p, options: next }));
}

export function moveRow(
  db: DatabaseData,
  rowId: string,
  propertyName: string,
  value: string | null,
  beforeId: string | null = null
): DatabaseData {
  const moving = db.rows.find((r) => r.id === rowId);
  if (!moving || rowId === beforeId) return db;
  const moved = setCell(db, rowId, propertyName, value);
  const row = moved.rows.find((r) => r.id === rowId)!;
  const rest = moved.rows.filter((r) => r.id !== rowId);
  let at = rest.findIndex((r) => r.id === beforeId);
  if (at < 0) {
    const last = rest.map((r) => cellOf(r, propertyName) ?? null).lastIndexOf(value);
    at = last < 0 ? rest.length : last + 1;
  }
  return { ...moved, rows: [...rest.slice(0, at), row, ...rest.slice(at)] };
}

export type CardStep = "up" | "down" | "left" | "right";

/**
 * Moves a card one place up or down in its lane, or to the same place in the lane beside it (its end when
 * that lane is shorter). `lanes` are the board's shown lanes in order, null for the "No ..." lane. Returns
 * null when the card cannot go that way.
 */
export function stepCard(
  db: DatabaseData,
  propertyName: string,
  rowId: string,
  step: CardStep,
  lanes: (string | null)[]
): { db: DatabaseData; column: string | null; index: number; count: number } | null {
  const property = db.properties.find((p) => p.name === propertyName);
  if (!property || !isOptionType(property.type)) return null;
  const columns = boardColumns(db, property).filter((c) => lanes.includes(c.key));
  columns.sort((a, b) => lanes.indexOf(a.key) - lanes.indexOf(b.key));
  const from = columns.findIndex((c) => c.rows.some((r) => r.id === rowId));
  if (from < 0) return null;
  const rows = columns[from].rows;
  const index = rows.findIndex((r) => r.id === rowId);
  if (step === "up" || step === "down") {
    const to = step === "up" ? index - 1 : index + 1;
    if (to < 0 || to >= rows.length) return null;
    const before = step === "up" ? rows[to].id : rows[to + 1]?.id ?? null;
    return { db: moveRow(db, rowId, propertyName, columns[from].key, before), column: columns[from].key, index: to, count: rows.length };
  }
  const lane = columns[from + (step === "left" ? -1 : 1)];
  if (!lane) return null;
  const at = Math.min(index, lane.rows.length);
  return {
    db: moveRow(db, rowId, propertyName, lane.key, lane.rows[at]?.id ?? null),
    column: lane.key,
    index: at,
    count: lane.rows.length + 1,
  };
}

export function setBoardName(db: DatabaseData, name: string): DatabaseData {
  const { boardName: _previous, ...views } = db.views;
  const boardName = cleanBoardName(name);
  return { ...db, views: boardName ? { ...views, boardName } : views };
}

export function setWide(db: DatabaseData, wide: boolean): DatabaseData {
  const { wide: _previous, ...views } = db.views;
  return { ...db, views: wide ? { ...views, wide: true } : views };
}

export function setView(db: DatabaseData, views: Partial<DbViews>): DatabaseData {
  return { ...db, views: { ...db.views, ...views } };
}
