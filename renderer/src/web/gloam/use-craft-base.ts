// Which base a piece is crafted on, for every slot there are crafting tables for:
// the one that does most with the mods you have, or that has most built in.
import { computed, shallowRef } from "vue";
import { AppConfig } from "../Config";
import { canRebase, rankBases } from "./base-gains";
import { attributesOf } from "./full-damage";
import { both, type Gain } from "./gains";
import { builtInBest, SEEN } from "./line-gains";
import { baseOf, basePicks, byBuiltIn, loadPieceData } from "./pieces";
import { styleOf } from "./style";
import { categoryOf, HANDS, ringFor } from "./suggest";
import { useCraft } from "./use-craft";
import { WEAPON_KINDS } from "./weapons";

export const KINDS: Record<string, [kind: string, itemClass: string]> = {
  "Helmet": ["Helmet", "Helmets"],
  "Body armour": ["Body Armour", "Body Armours"],
  "Gloves": ["Gloves", "Gloves"],
  "Boots": ["Boots", "Boots"],
  "Amulet": ["Amulet", "Amulets"],
  "Left ring": ["Ring", "Rings"],
  "Right ring": ["Ring", "Rings"],
  "Belt": ["Belt", "Belts"],
};

export function useCraftBase() {
  const bench = useCraft();
  const cfg = computed(() => AppConfig().gloam);
  /** what to start with when nothing is worn there */
  const usual = (kind?: string) =>
    kind === "Ring"
      ? ringFor(cfg.value)
      : kind === "Amulet"
        ? "Crimson Amulet"
        : undefined;

  const worn = (at: string) => cfg.value.worn.find((w) => w.slot === at);
  /** a hand holds what you hold there, or what your main skill needs */
  const kinds = computed(() => {
    const hands = HANDS.flatMap((s) => {
      const kind = WEAPON_KINDS[categoryOf(s, cfg.value) ?? ""];
      return kind && (!bench.ready.value || bench.bases(kind[0]).length)
        ? [[s, kind] as const]
        : [];
    });
    return { ...Object.fromEntries(hands), ...KINDS };
  });
  const slots = computed(() =>
    Object.keys(kinds.value).filter((s) => {
      const base = worn(s)?.base;
      const kind = base ? bench.kind(base) : null;
      return !kind || kind === kinds.value[s][0];
    }),
  );
  const pieces = shallowRef(false);
  loadPieceData()
    .then(() => (pieces.value = true))
    .catch((e) => console.warn("No base tables", e));
  const mine = computed(() =>
    Math.max(cfg.value.character?.level ?? 1, cfg.value.level),
  );
  /** weapons and armour: the mods you have, on each base you can use */
  const armedOn = (at: string) =>
    pieces.value &&
    !/^(Ring|Amulet|Belt)$/.test(kinds.value[at]?.[0] ?? "Ring") &&
    canRebase(cfg.value, at);
  /** what the built-in lines of rings, amulets and belts add to your build */
  function addsOn(at: string) {
    const kind = kinds.value[at]?.[0] ?? "";
    const out: Record<string, Gain | undefined> = {};
    if (!pieces.value || !/^(Ring|Amulet|Belt)$/.test(kind)) return out;
    for (const name of bench.bases(kind)) {
      const it = baseOf(name);
      if (!it?.implicits.length || it.level > mine.value) continue;
      const { gain } = builtInBest(cfg.value, it.implicits);
      if (gain && Math.abs(both(gain)) >= SEEN) out[name] = gain;
    }
    return out;
  }
  /** your attributes, or what the piece you wear asks for where that is more */
  function haveNow(on: string): [number, number, number] | undefined {
    const at = attributesOf(cfg.value);
    if (!at) return undefined;
    const needs = baseOf(worn(on)?.base ?? "")?.needs ?? [0, 0, 0];
    return [at.Str.have, at.Dex.have, at.Int.have].map((n, i) =>
      Math.max(n, needs[i]),
    ) as [number, number, number];
  }
  function suitedOn(at: string) {
    const kind = kinds.value[at]?.[0] ?? "";
    const names = bench.bases(kind);
    if (!pieces.value) return { yours: [], others: names };
    return basePicks(
      kind,
      names,
      styleOf(cfg.value).className,
      mine.value,
      haveNow(at),
    );
  }
  /** of jewellery the base is little more than its built-in line; another weapon or
   * armour piece has to do clearly more */
  const leastOn = (at: string) => (armedOn(at) ? 0.05 : 0);
  const startOn = (at: string, from: string[], best?: string) =>
    [best, worn(at)?.base, usual(kinds.value[at]?.[0])].find(
      (b) => b && from.includes(b),
    ) ??
    from[0] ??
    "";
  /** what a piece would be crafted on when you open it here; undefined while the
   * bases are tried */
  function openOn(at: string) {
    const { yours, others } = suitedOn(at);
    const names = yours.map((b) => b.name);
    const gains = armedOn(at) ? rankBases(cfg.value, at, names) : addsOn(at);
    if (gains === undefined) return undefined;
    const top = byBuiltIn(yours, (n) => (gains?.[n] ? both(gains[n]!) : 0))[0]
      ?.name;
    const gain = top && gains?.[top];
    return {
      base: startOn(
        at,
        [...names, ...others],
        gain && both(gain) > leastOn(at) ? top : undefined,
      ),
      itemClass: kinds.value[at][1],
    };
  }

  return {
    kinds,
    slots,
    mine,
    worn,
    pieces,
    armedOn,
    addsOn,
    suitedOn,
    leastOn,
    startOn,
    openOn,
  };
}
