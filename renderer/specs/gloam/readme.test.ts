import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The README goes into every download, so it names the version it came with.
// It stood at 1.41 from 1.42 to 1.156 because nothing checked it.
const root = (f: string) => readFileSync(`../${f}`, "utf8");
const version = (JSON.parse(root("main/package.json")).version as string)
  .split(".")
  .slice(0, 2)
  .join(".");

describe("the README and the notes", () => {
  it("name the version the app has", () => {
    const title = root("README.md").split("\n")[0];
    // When you raise the version in main/package.json, change this line too.
    expect(title).toBe(`# Gloamscale ${version}`);
  });

  it("start with what this version changed", () => {
    const first = root("NOTES.md").split("\n")[0];
    expect(first.startsWith(`**${version}:`)).toBe(true);
  });

  // The notes are the text of every release, and GitHub refuses one of more
  // than 125,000 characters: publishing 1.243 failed on that.
  // Too long? Move the oldest versions to the top of docs/older-notes.md.
  it("are short enough to publish", () => {
    expect(root("NOTES.md").length).toBeLessThan(100_000);
  });
});
