import { expect, it } from "vitest";
import { ownName, sayForeign, sayLack, shortLack } from "@/web/gloam/lacks";
import { rankBids } from "@/web/gloam/gains";
import { wearLine } from "@/web/gloam/wear";

const lack = {
  attr: "Dex" as const,
  have: 59,
  need: 98,
  before: 26,
  off: ["Rift Stride, Sleek Boots", "Eclipse"],
};
it("says what a piece leaves you short of", () => {
  expect(sayLack(lack, "Far Step")).toBe(
    "It leaves you 39 Dexterity short, which switches off Rift Stride and Eclipse.",
  );
  expect(
    sayLack({ ...lack, off: ["Far Step, Vaal Greaves"] }, "Far Step"),
  ).toBe("You can't use it yet: you would have 59 Dexterity, 39 too few.");
  expect(sayLack({ ...lack, off: [] }, "Far Step")).toBe(
    "You are short of Dexterity already, and it takes 13 more: 39 short in all.",
  );
  expect(sayLack(lack, ["Rift Stride", "Dread Bite"])).toBe(
    "You can't use Rift Stride yet: you would have 59 Dexterity, 39 too few.",
  );
  expect(ownName("Item Class: Boots\r\nRarity: Rare\r\nFar Step\r\nX")).toBe(
    "Far Step",
  );
});
it("puts it on the tag, only beside a gain", () => {
  const says = (damage: number) =>
    wearLine({ damage, survival: null }, "Boots", shortLack([lack]));
  expect(says(0.1)!.parts).toEqual([
    { text: "+10% damage", up: true },
    { text: "39 Dexterity short", up: false },
  ]);
  expect(says(-0.1)).toBeNull();
});
it("puts an offer that switches something off behind the others", () => {
  const bid = (id: string, survival: number, lack = "") => ({
    id,
    slot: "Boots",
    name: id,
    price: "",
    ex: 1,
    about: "",
    gain: { damage: null, survival },
    lack,
  });
  const list = rankBids([bid("best", 0.3, "x"), bid("sound", 0.1)]);
  expect(list.map((b) => b.id)).toEqual(["sound"]);
});
it("goes by the class while the attributes aren't known", () => {
  expect(sayForeign({ str: 101 }, "Shadow")).toBe(
    "It asks for 101 Strength, and a Shadow gets little of that. Look at your own number first.",
  );
  expect(sayForeign({ dex: 90, int: 60 }, "Shadow")).toBe("");
  expect(sayForeign({ str: 20 }, "Shadow")).toBe("");
  expect(sayForeign({ str: 101 }, "Warrior")).toBe("");
});
