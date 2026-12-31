// Items of every kind the game can drop, made up from the crafting table: none
// may crash the verdict or the crafting advice, or end up as "NaN" on the page.
import { readFileSync } from "node:fs";
import { beforeAll, expect, it } from "vitest";
import { setupTests } from "@specs/vitest.setup";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import {
  defaultGloam,
  evaluateFit,
  priceFromListings,
  verdict,
} from "@/web/gloam/build";
import {
  adviseCraft,
  basesOf,
  craftToSell,
  setCraftData,
} from "@/web/gloam/craft";
import { ITEM_CLASSES } from "@/web/gloam/pieces";
import { modRows, spots } from "@/web/gloam/sheet";
import { setTiers } from "@/web/gloam/tiers";

const json = (f: string) =>
  JSON.parse(readFileSync(`public/data/gloam/${f}.json`, "utf8"));
type Row = [string, string, number, string, string[], string[]];
interface Table {
  mods: Row[];
  bases: Record<string, number>;
  sets: Array<[string, string[]]>;
}
let data: Table;
beforeAll(async () => {
  setupTests();
  await init("en");
  setTiers(json("tiers"));
  data = json("craft");
  setCraftData(json("craft"));
});

/** the same "random" numbers on every run */
function dice(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}
function make(kind: string, rnd: () => number): string {
  const pick = <T>(a: T[]) => a[Math.floor(rnd() * a.length)];
  const base = pick(basesOf(kind));
  const tags = data.sets[data.bases[base]][1];
  const can = data.mods.filter(([, , , , , on]) => {
    const t = on.find((x) => tags.includes(x.replace("!", "")));
    return t != null && !t.startsWith("!");
  });
  const got: Row[] = [];
  const most = Math.floor(rnd() * 7);
  for (let i = 0; i < 40 && got.length < most; i++) {
    const m = pick(can);
    const room = got.filter((g) => g[0] === m[0]).length < 3;
    if (room && !got.some((g) => g[1] === m[1])) got.push(m);
  }
  const roll = (_: string, lo: string, hi: string) =>
    `${Math.round(+lo + (+hi - +lo) * rnd())}(${lo}-${hi})`;
  return [
    `Item Class: ${ITEM_CLASSES[kind]}`,
    `Rarity: ${got.length ? "Rare\nGloom Thing" : "Normal"}`,
    base,
    "--------",
    `Item Level: ${60 + Math.floor(rnd() * 24)}`,
    ...(got.length ? ["--------"] : []),
    ...got.flatMap(([side, , , name, lines]) => [
      `{ ${side === "p" ? "Prefix" : "Suffix"} Modifier "${name}" (Tier: 1) }`,
      ...lines.map((l) => l.replace(/\((-?[\d.]+)-(-?[\d.]+)\)/g, roll)),
    ]),
    "",
  ].join("\n");
}

it("judges anything that can drop", () => {
  const cfg = defaultGloam();
  cfg.res = { fire: 38, cold: 41, lightning: 2, chaos: 16 };
  cfg.level = 84;
  const price = priceFromListings(
    [3, 4, 5, 6].map((ex, i) => ({ ex, seller: `s${i}` })),
  );
  const rnd = dice(7);
  let judged = 0;
  for (const kind of Object.keys(ITEM_CLASSES))
    for (let i = 0; i < 1; i++) {
      const text = make(kind, rnd);
      const read = parseClipboard(text);
      // the tables know a few bases that can't drop yet
      if (read.isErr()) continue;
      const item = read.value;
      const fit = evaluateFit(item, cfg);
      expect(Number.isFinite(fit.score + fit.market), text).toBe(true);
      const craft = adviseCraft(item, fit, cfg, () => 0.6, 2);
      // two "Evasion" in what to hope for would say nothing
      const hoped = craft?.wanted.map((w) => w.label) ?? [];
      expect(new Set(hoped).size, text).toBe(hoped.length);
      const said = [
        ...[null, price].flatMap((p) =>
          [null, 3].map((ask) => verdict(item, fit, p, ask, 1, true)),
        ),
        craft,
        craftToSell(item, () => 0.6, 2, 20),
        modRows(item, cfg, fit),
        spots(item),
      ];
      expect(JSON.stringify(said), text).not.toMatch(
        /NaN|undefined|Infinity|\[object/,
      );
      judged++;
    }
  expect(judged).toBeGreaterThan(20);
});
