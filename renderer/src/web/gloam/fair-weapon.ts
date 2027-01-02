// What a fair rare of the kind you hold would do for your whole build: the best
// plain base of your level with three middling mods, and your runes in it.
import { shallowRef } from "vue";
import { roleOf, WEAPON_KINDS } from "./weapons";
import type { GloamConfig } from "./config";
import { triedOn } from "./full-damage";
import { bestBase, loadPieceData, textOf } from "./pieces";
import { classNow } from "./profiles";

/** the same rolls as suggest.ts counts on */
const MODS = [
  "90% increased Physical Damage",
  "30% increased Critical Hit Chance",
  "12% increased Attack Speed",
];
const loaded = shallowRef(false);
let asked = false;

/** 0.1 = 10% more damage; undefined while it isn't known */
export function fairWeapon(cfg: GloamConfig, slot: string): number | undefined {
  if (!asked) {
    asked = true;
    loadPieceData().then(
      () => (loaded.value = true),
      () => (asked = false),
    );
  }
  const kind = cfg.worn.find((w) => w.slot === slot)?.category;
  if (!loaded.value || !kind || roleOf(kind) !== "hit") return undefined;
  const level = Math.max(cfg.character?.level ?? 1, cfg.level);
  const base = bestBase(WEAPON_KINDS[kind]?.[0] ?? kind, classNow(cfg), level);
  const text =
    base &&
    textOf({
      rarity: "Rare",
      name: "Fair Hand",
      base: base.name,
      implicits: base.implicits,
      explicits: MODS.map((line) => ({ line })),
    });
  if (!text) return undefined;
  return triedOn(cfg, [{ slot, text, runes: true }]) ?? undefined;
}
