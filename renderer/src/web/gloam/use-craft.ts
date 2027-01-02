import { shallowRef } from "vue";
import type { ParsedItem } from "@/parser";
import { AppConfig } from "@/web/Config";
import { usePoeninja } from "@/web/background/Prices";
import { type AimMod, craftToward, halfDone, type Rung } from "./aim";
import type { FitResult } from "./build";
import {
  adviseCraft,
  basesOf,
  craftToSell,
  kindOf,
  loadCraftData,
  type Scratch,
  scratchSteps,
} from "./craft";
import { bitByBit } from "./in-steps";
import { useMoney } from "./useMoney";

type FromWhite = [
  base: string,
  itemClass: string,
  itemLevel: number,
  slot: string,
  basePrice: number,
];

const ready = shallowRef(false);

// The tag, the card and the sheet ask the same thing. Playing it all out takes
// a moment, so it is done once.
const done = new Map<string, unknown>();
function keep(key: string, answer: unknown) {
  if (done.size >= 12) done.delete(done.keys().next().value!);
  done.set(key, answer);
}
function once<T>(key: string, work: () => T): T {
  if (!done.has(key)) keep(key, work());
  return done.get(key) as T;
}

export function useCraft() {
  const { itemEx } = useMoney();
  const { dbVersion } = usePoeninja();
  loadCraftData()
    .then(() => {
      ready.value = true;
    })
    .catch((e) => console.warn("No crafting data", e));

  /** everything the answer rests on; reading it also makes a computed follow it */
  const about = (...more: unknown[]) => {
    const { weights, useCaps, res, worn, budgetEx } = AppConfig().gloam;
    return JSON.stringify([
      dbVersion.value,
      itemEx("Greater Exalted Orb"),
      weights,
      useCaps,
      res,
      worn,
      budgetEx,
      ...more,
    ]);
  };

  /** call these inside a computed: they follow prices and settings */
  function craftFor(item: ParsedItem, fit: FitResult, worth: number | null) {
    if (!ready.value) return null;
    // the fit changes once the whole build has been worked out
    const { slot, upgrade, wornScore } = fit;
    const key = about("me", item.rawText, worth, slot, upgrade, wornScore);
    return once(key, () =>
      adviseCraft(item, fit, AppConfig().gloam, itemEx, worth),
    );
  }
  function saleFor(item: ParsedItem, worth: number | null, slope?: number) {
    if (!ready.value) return null;
    return once(about("sell", item.rawText, worth, slope), () =>
      craftToSell(item, itemEx, worth, AppConfig().gloam.budgetEx, slope),
    );
  }
  const scratchKey = (...[base, , itemLevel, slot, basePrice]: FromWhite) =>
    about("new", base, itemLevel, slot, basePrice);
  /** From a white base, a bit at a time, so the page doesn't freeze; null when
   * `stop` says it is no longer wanted */
  async function scratchLater(
    from: FromWhite,
    stop: () => boolean,
  ): Promise<Scratch | null> {
    if (!ready.value) return null;
    const [base, itemClass, itemLevel, slot, basePrice] = from;
    const ask = () => scratchKey(...from);
    for (;;) {
      const key = ask();
      if (done.has(key)) return done.get(key) as Scratch | null;
      const { gloam } = AppConfig();
      const out = await bitByBit(
        scratchSteps(
          base,
          itemClass,
          itemLevel,
          slot,
          gloam,
          itemEx,
          basePrice,
        ),
        () => stop() || ask() !== key,
      );
      if (stop()) return null;
      // a price or a setting changed underneath it: once more
      if (ask() !== key) continue;
      if (!done.has(key)) keep(key, out);
      return out;
    }
  }
  /** the mods you are after, on a white base or by finishing an item */
  function towardFor(
    at: { base: string; itemClass: string; itemLevel: number; mods: AimMod[] },
    rung: Rung,
    basePrice: number,
  ) {
    if (!ready.value) return null;
    const { base, itemClass, itemLevel, mods } = at;
    const ids = mods.map((m) => [m.id, m.level]);
    return once(about("aim", base, itemLevel, ids, rung, basePrice), () => ({
      craft: craftToward(
        base,
        itemClass,
        itemLevel,
        mods,
        rung,
        itemEx,
        basePrice,
      ),
      half: halfDone(base, itemClass, itemLevel, mods, rung, itemEx),
    }));
  }
  return {
    ready,
    towardFor,
    craftFor,
    saleFor,
    scratchKey,
    scratchLater,
    bases: (kind: string) => (ready.value ? basesOf(kind) : []),
    kind: (base: string) => (ready.value ? kindOf(base) : null),
  };
}
