import { beforeAll, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { setupTests } from "../vitest.setup";
import { init, ITEM_BY_REF } from "@/assets/data";

const { bases, uniques } = JSON.parse(
  readFileSync("public/data/gloam/pieces.json", "utf8"),
) as {
  bases: Record<string, unknown>;
  uniques: Array<[string, string, number, string[], string[]]>;
};
beforeAll(async () => {
  setupTests();
  await init("en");
});

it("has the uniques whose base a patch changed, on the new base", () => {
  const baseOf = (name: string) => uniques.find((u) => u[0] === name)?.[1];
  expect(baseOf("Beetlebite")).toBe("Threaded Shoes");
  expect(baseOf("Voll's Protector")).toBe("Plated Vestments");
  expect(baseOf("Oaksworn")).toBe("Sigil Crest Shield");
});
it("names no base as a mod, and only bases the item list has for that unique", () => {
  for (const [name, base, , implicits, mods] of uniques) {
    for (const l of [...implicits, ...mods]) expect(l in bases, l).toBe(false);
    const known = ITEM_BY_REF("UNIQUE", name) ?? [];
    expect(
      known.map((u) => u.unique!.base),
      name,
    ).toContain(base);
  }
});
