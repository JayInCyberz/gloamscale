import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";
import { looksLikeCode } from "../../../ipc/build-code";
import { ninjaPage } from "@/web/gloam/pob";
import { copiedSays, judge } from "@/web/gloam/use-copied";

it("passes on a build code and nothing else from the clipboard", () => {
  const code = readFileSync(path.join(__dirname, "pob-import.txt"), "utf8");
  expect(looksLikeCode(code)).toBe(true);
  for (const other of [
    "",
    "hunter2",
    "https://poe.ninja/poe2/profile/a-1/b/character/c",
    "eNrt",
    `Item Class: Rings\n${"x".repeat(400)}`,
    `eN${"a b".repeat(200)}`,
  ])
    expect(looksLikeCode(other), other.slice(0, 20)).toBe(false);
});

it("takes only a code copied since you went to the page", () => {
  expect(judge("B", "A", "A")).toBe("new");
  expect(judge("B", null, undefined)).toBe("new");
  expect(judge(null, null, "A")).toBe("none");
  expect(judge("A", "A", "A")).toBe("same");
  // maybe the guide's
  expect(judge("G", "G", "A")).toBe("before");
  expect(copiedSays("new")).toBe("");
  expect(copiedSays("none")).toContain("Copy the Path of Building code");
});
it("takes a page of yours on poe.ninja, with or without its character", () => {
  const at = "poe.ninja/poe2/profile/a-1/b/character/c";
  expect(ninjaPage(at)).toBe(`https://${at}`);
  expect(ninjaPage(` https://www.${at} `)).toBe(`https://${at}`);
  expect(ninjaPage("https://poe.ninja/poe2/profile/a-1")).toBe(
    "https://poe.ninja/poe2/profile/a-1",
  );
  expect(ninjaPage("poe.ninja")).toBe("https://poe.ninja/account");
  for (const no of [
    "https://poe.ninja/poe2/pob/abc1",
    "https://poe.ninja.example.com/account",
    "https://example.com/poe.ninja/account",
    "eNrtVl poe.ninja/x",
  ])
    expect(ninjaPage(no)).toBeNull();
});
