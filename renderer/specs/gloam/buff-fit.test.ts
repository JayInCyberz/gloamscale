import { expect, it } from "vitest";
import { type Held, waysToFree } from "@/web/gloam/buff-fit";

const buff = (name: string, spirit: number, damage = 0, on = ""): Held => ({
  name,
  on,
  spirit,
  gain: { damage, survival: 0, whole: true },
  text: "",
});
const said = (ways: Held[][]) =>
  ways.map((w) => w.map((b) => b.name).join("+"));

it("finds what to leave out when the buffs ask for too much Spirit", () => {
  const mine = [
    buff("Ghost Dance", 70),
    buff("Grim Bargain", 60),
    buff("Wind Dancer", 50),
    buff("Herald of Ice", 30),
  ];
  // no buff goes that could stay on, and one beats two
  expect(said(waysToFree(mine, 58))).toEqual([
    "Grim Bargain",
    "Ghost Dance",
    "Wind Dancer+Herald of Ice",
  ]);
  // what does damage stays as long as something else frees enough
  mine[1] = buff("Grim Bargain", 60, -0.2);
  expect(said(waysToFree(mine, 58))[0]).toBe("Ghost Dance");
  expect(waysToFree(mine, 300)).toEqual([]);
  // supports go before whole buffs, and never beside the buff they are on
  const all = [...mine];
  all.push(buff("Direstrike II", 40, 0, "Ghost Dance"));
  all.push(buff("Direstrike I", 20, 0, "Wind Dancer"));
  const ways = said(waysToFree(all, 58));
  expect(ways[0]).toBe("Direstrike II+Direstrike I");
  expect(ways).not.toContain("Wind Dancer+Direstrike I");
});
