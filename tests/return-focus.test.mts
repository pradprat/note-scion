import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test";
import { rememberFocus, returnFocus } from "../src/app/_components/return-focus";

class FakeElement {
  connected = true;
  focused = 0;
  get isConnected() {
    return this.connected;
  }
  focus() {
    this.focused += 1;
    doc.activeElement = this;
  }
}

const body = new FakeElement();
const doc: { body: FakeElement; activeElement: FakeElement | null } = { body, activeElement: body };
const g = globalThis as unknown as { document: unknown; HTMLElement: unknown };
const saved = { document: g.document, HTMLElement: g.HTMLElement };
beforeAll(() => {
  g.document = doc;
  g.HTMLElement = FakeElement;
});
afterAll(() => {
  g.document = saved.document;
  g.HTMLElement = saved.HTMLElement;
});

const event = () => {
  const e = { prevented: false, preventDefault() { this.prevented = true; } };
  return e as unknown as Event & { prevented: boolean };
};

afterEach(() => {
  doc.activeElement = body;
});

describe("focus return", () => {
  test("remembers the focused element and gives focus back when the dialog closes", () => {
    const opener = new FakeElement();
    const memory = { current: null as HTMLElement | null };
    doc.activeElement = opener;
    rememberFocus(memory);
    doc.activeElement = body;
    const e = event();
    returnFocus(memory, e);
    expect(e.prevented).toBe(true);
    expect(opener.focused).toBe(1);
    expect(memory.current).toBeNull();
  });

  test("remembers nothing when focus is on the page body", () => {
    const memory = { current: new FakeElement() as unknown as HTMLElement | null };
    rememberFocus(memory);
    expect(memory.current).toBeNull();
  });

  test("leaves focus alone when something else already took it", () => {
    const opener = new FakeElement();
    const other = new FakeElement();
    const memory = { current: opener as unknown as HTMLElement | null };
    doc.activeElement = other;
    returnFocus(memory, event());
    expect(opener.focused).toBe(0);
  });

  test("does not focus an opener that has left the page", () => {
    const opener = new FakeElement();
    opener.connected = false;
    const memory = { current: opener as unknown as HTMLElement | null };
    returnFocus(memory, event());
    expect(opener.focused).toBe(0);
  });
});
