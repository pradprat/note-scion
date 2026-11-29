/**
 * What changed between two versions of a page, and "Keep both" after a conflict
 * (src/lib/block-diff.ts, src/lib/merge.ts):
 *
 *   bun test
 */
import { describe, expect, test } from "bun:test";
import { getSchema } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import { describe as inWords, diffUnits, summarize, unitsOf } from "@/lib/block-diff";
import { fromMarkdown } from "@/lib/markdown";
import { mergeBlocks } from "@/lib/merge";
import { noteExtensions } from "@/lib/schema";

const schema = getSchema(noteExtensions);
const doc = (markdown: string): PMNode => schema.nodeFromJSON(fromMarkdown(markdown));

const changes = (before: string, after: string) => {
  const next = doc(after);
  return diffUnits(unitsOf(doc(before)), unitsOf(next), next.content.size);
};

describe("diffUnits", () => {
  test("the same page has no changes", () => {
    expect(changes("One\n\nTwo", "One\n\nTwo")).toEqual([]);
  });

  test("a to-do added to the end of a list is one added to-do, at the end", () => {
    const found = changes("Intro\n\n- [ ] Book the cabin", "Intro\n\n- [ ] Book the cabin\n- [ ] Deploy my own copy");
    expect(found.map(inWords)).toEqual(["Added a to-do at the end: “Deploy my own copy”"]);
  });

  test("an edited paragraph in the middle reads as changed, with its new words", () => {
    const found = changes("One\n\nTwo\n\nThree", "One\n\nTwo, edited\n\nThree");
    expect(found.map(inWords)).toEqual(["Changed a paragraph: “Two, edited”"]);
  });

  test("removed blocks are counted and placed where they were", () => {
    const next = doc("One\n\nFour");
    const found = diffUnits(unitsOf(doc("One\n\nTwo\n\nThree\n\nFour")), unitsOf(next), next.content.size);
    expect(found.map(inWords)).toEqual(["Removed 2 paragraphs"]);
    // Where "Four" now starts.
    expect(found[0].at).toBe(unitsOf(next)[1].pos);
  });

  test("a heading reads by its name, and long text is cut short", () => {
    const long = "A heading that goes on for quite a lot longer than anyone would want to read";
    const [change] = changes("Text", `## ${long}\n\nText`);
    expect(inWords(change)).toBe("Added a heading: “A heading that goes on for quite a lot longer…”");
  });

  test("the summary for a screen reader counts each change", () => {
    const found = changes("One\n\nTwo", "One, edited\n\nTwo\n\n- [ ] A\n- [ ] B");
    expect(summarize(found)).toBe("changed 1 paragraph, added 2 to-dos");
  });
});

describe("mergeBlocks", () => {
  const merge = (base: string, mine: string, theirs: string) => mergeBlocks(doc(base), doc(mine), doc(theirs));
  const text = (result: ReturnType<typeof merge>) =>
    result.ok ? schema.nodeFromJSON(result.content).textBetween(0, schema.nodeFromJSON(result.content).content.size, "|") : result.reason;

  test("edits to different blocks are both kept", () => {
    const result = merge("One\n\nTwo\n\n- [ ] A", "One, mine\n\nTwo\n\n- [ ] A", "One\n\nTwo\n\n- [ ] A\n- [ ] B");
    expect(result.ok).toBe(true);
    expect(text(result)).toBe("One, mine|Two|A|B");
  });

  test("edits to the same block can't both be kept, and the reason names it", () => {
    const result = merge("One\n\nTwo", "One, mine\n\nTwo", "One, theirs\n\nTwo");
    expect(result).toEqual({ ok: false, reason: "Both versions changed “One”." });
  });

  test("edits to the same list name the list, not its first item", () => {
    const result = merge("- [ ] A\n- [ ] B", "- [ ] A, mine\n- [ ] B", "- [ ] A\n- [ ] B\n- [ ] C");
    expect(result).toEqual({ ok: false, reason: "Both versions changed the same to-do list." });
  });

  test("two additions at the same place conflict", () => {
    const result = merge("One", "One\n\nMine", "One\n\nTheirs");
    expect(result.ok).toBe(false);
  });

  test("the same edit on both sides is applied once", () => {
    const result = merge("One\n\nTwo", "One\n\nTwo, fixed", "One\n\nTwo, fixed");
    expect(text(result)).toBe("One|Two, fixed");
  });
});
