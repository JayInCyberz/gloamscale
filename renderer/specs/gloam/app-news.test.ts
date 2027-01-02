import { expect, it } from "vitest";
import {
  inParts,
  loadVersions,
  newSince,
  readVersions,
} from "@/web/gloam/app-news";

const NOTES = `**1.346: Third**

- **Fix:** it \`works\`.
- And this.

**1.345: Second**

- One.

**1.343: First**

- Two.

New here? Unzip it.`;

it("reads the versions out of the notes", () => {
  const all = readVersions(NOTES);
  expect(all.map((v) => v.version)).toEqual(["1.346", "1.345", "1.343"]);
  expect(all[0]).toEqual({
    version: "1.346",
    title: "Third",
    lines: ["**Fix:** it works.", "And this."],
  });
  expect(inParts(all[0].lines[0])).toEqual([
    { text: "Fix:", strong: true },
    { text: " it works.", strong: false },
  ]);
});

it("knows what is new to you", () => {
  const all = readVersions(NOTES);
  const since = (seen: string, now: string) =>
    newSince(all, seen, now).map((v) => v.version);
  expect(since("1.345", "1.346")).toEqual(["1.346"]);
  expect(since("1.346", "1.346")).toEqual([]);
  // one that came before the app kept it
  expect(since("", "1.346")).toEqual(["1.346", "1.345"]);
  // notes can be ahead of the app that is running
  expect(since("1.343", "1.345")).toEqual(["1.345"]);
});

it("finds every version in the real notes", async () => {
  const all = await loadVersions();
  expect(all.length).toBeGreaterThan(40);
  for (const v of all)
    expect([v.version, v.lines.length > 0]).toEqual([v.version, true]);
});
