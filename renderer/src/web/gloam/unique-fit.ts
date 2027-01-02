// Unique items tried on your build, with middle rolls: which ones your budget buys
// that leave you better off than the piece you wear in that slot.
import { ITEM_BY_REF } from "@/assets/data";
import { type ParsedItem, parseClipboard } from "@/parser";
import { scoreMods, slotsFor } from "./build";
import type { GloamConfig } from "./config";
import { classNow } from "./profiles";
import { compareWeapons, critNow, damageOf } from "./damage";
import { meOf, skillsOf, triedOn } from "./full-damage";
import { withTop } from "./bulk";
import { costOf, forgedUnique, type UniqueForge, uniqueForges } from "./forge";
import { both, type Gain, gainOf, hasCatch, pickOne } from "./gains";
import { settleRolls } from "./pob";
import { textOf, type Unique, uniquesFor } from "./pieces";
import type { PriceOf } from "./runes";
import { whole } from "./words";

export interface UniqueTry {
  slot: string;
  name: string;
  base: string;
  ex: number;
  gain: Gain;
  lines: string[];
  text: string;
  /** remade at the Verisium Anvil, which is in the price */
  forge?: UniqueForge;
}
const SLOTS = [
  "Helmet",
  "Body armour",
  "Gloves",
  "Boots",
  "Belt",
  "Amulet",
  "Left ring",
  "Right ring",
  "Set I main hand",
  "Set I off hand",
];
/** how many a slot has tried on with the whole build, from either end */
const EACH = 7;
/** and of those remade at the Verisium Anvil */
const MADE = 3;

/** as the game would copy it, with the whole range of each roll */
export function textsFor(u: Unique) {
  return textOf({
    rarity: "Unique",
    name: u.name,
    base: u.base,
    implicits: u.implicits,
    explicits: u.explicits.map((line) => ({ line })),
  });
}

const NONE = undefined as UniqueForge | undefined;
/** they stay the same, and this runs again with every change of yours */
const READ = new Map<string, { text: string; item: ParsedItem } | null>();
function readOf(u: Unique, f?: UniqueForge) {
  const key = `${u.name}/${f?.id ?? u.base}`;
  const had = READ.get(key);
  if (had !== undefined) return had;
  const plain = textsFor(u);
  const text = plain && f ? forgedUnique(plain, u.base, f) : plain;
  const item = text ? parseClipboard(text) : null;
  const out = text && item?.isOk() ? { text, item: item.value } : null;
  READ.set(key, out);
  return out;
}

/** What a piece brings by your panel and your weapons, at once */
function guessOf(
  cfg: GloamConfig,
  slot: string,
  item: ParsedItem,
): Gain | null {
  const mine = damageOf(item);
  const row = mine
    ? compareWeapons(
        mine,
        item.category,
        cfg.worn,
        critNow(cfg.character?.stats, cfg.worn),
      ).find((r) => r.slot === slot)
    : undefined;
  if (mine && !row) return null;
  const me = { ...meOf(cfg), full: undefined, guard: undefined };
  const [base] =
    ITEM_BY_REF("ITEM", item.info.unique?.base ?? item.info.refName) ?? [];
  return gainOf(
    me,
    slot,
    scoreMods(item),
    row?.more ?? null,
    withTop(item.rawText, base?.armour),
  );
}

/** the guesses stand until you change: this runs again with every answer */
let guessed = { you: "", all: new Map<string, Gain | null>() };
function guesses(cfg: GloamConfig) {
  const you = JSON.stringify(meOf(cfg));
  if (guessed.you !== you) guessed = { you, all: new Map() };
  return guessed.all;
}

export function rankUniques(
  cfg: GloamConfig,
  priceOf: (name: string, base: string) => number | null,
  budget: number,
  /** of a Crest and the Verisium; without it nothing is remade */
  partOf: PriceOf = () => null,
): {
  rows: UniqueTry[];
  left: number;
  /** slots it can't compare with, since what you wear there isn't known */
  unseen: string[];
} {
  let left = 0;
  const known = guesses(cfg);
  const guess = (slot: string, at: string, item: ParsedItem): Gain | null => {
    const key = `${slot}/${at}`;
    if (!known.has(key)) known.set(key, guessOf(cfg, slot, item));
    return known.get(key) ?? null;
  };
  const unseen: string[] = [];
  const code = Boolean(cfg.character?.code);
  const names = new Set(cfg.worn.map((w) => w.name));
  const rows = SLOTS.flatMap((slot): UniqueTry[] => {
    if (!cfg.worn.some((w) => w.slot === slot)) {
      // an empty hand can be empty on purpose
      if (/hand$/.test(slot)) return [];
      // your sums have that piece in them already, so nothing adds to them
      if (!code) {
        unseen.push(slot);
        return [];
      }
    }
    // yours does something no number knows, and is worth more than these
    const yours = cfg.worn.find((w) => w.slot === slot);
    if (yours?.rarity === "Unique" && skillsOf(cfg)?.silent?.[slot]) {
      const ex = priceOf(yours.name, yours.base ?? "");
      if (ex == null || ex > budget) return [];
    }
    const all = uniquesFor(slot, classNow(cfg) ?? "", cfg.level).flatMap(
      (u) => {
        const ex = priceOf(u.name, u.base);
        if (!ex || ex > budget || u.varies || names.has(u.name)) return [];
        if (!code && hasCatch(u.explicits)) return [];
        const read = readOf(u);
        if (!read || !slotsFor(read.item, cfg).includes(slot)) return [];
        const g = guess(slot, `${u.name}/${u.base}`, read.item);
        return [{ u, ex, text: read.text, guess: g, forge: NONE }];
      },
    );
    // only the whole build tells what another base is worth
    const made = !code
      ? []
      : all.flatMap(({ u, ex }) =>
          uniqueForges(u.name, u.base).flatMap((forge) => {
            const more = costOf(forge, partOf);
            const read = more && ex + more <= budget && readOf(u, forge);
            if (!read) return [];
            const g = guess(slot, `${u.name}/${forge.id}`, read.item);
            const { text } = read;
            return [{ u, ex: ex + more, text, guess: g, forge }];
          }),
        );
    // trying them all on would take minutes: the likeliest by their plain mods,
    // and the dearest, which are wanted for what a plain sum can't see
    const likely = (rows: Array<(typeof all)[number]>, n: number) => {
      const byGuess = [...rows].sort(
        (a, b) => worth(b.guess) - worth(a.guess) || b.ex - a.ex,
      );
      const byPrice = [...rows].sort((a, b) => b.ex - a.ex);
      return [...byGuess.slice(0, n), ...byPrice.slice(0, n)];
    };
    const picked = code
      ? [...new Set([...likely(all, EACH), ...likely(made, MADE)])]
      : all;
    return picked.flatMap(({ u, ex, text, guess, forge }): UniqueTry[] => {
      let gain = guess;
      if (code) {
        // it gets the runes of the piece it replaces
        const what = [{ slot, text, runes: true }];
        const damage = triedOn(cfg, what);
        const survival = triedOn(cfg, what, "guard");
        if (damage === undefined || survival === undefined) left++;
        gain =
          damage == null || survival == null
            ? null
            : { damage, survival, whole: true };
      }
      if (!gain || both(gain) <= 0.01) return [];
      const lines = whole(u.explicits).map(settleRolls);
      return [
        { slot, name: u.name, base: u.base, ex, gain, lines, text, forge },
      ];
    });
  });
  return left
    ? { rows: [], left, unseen }
    : { rows: rows.sort((a, b) => both(b.gain) - both(a.gain)), left, unseen };
}
/** The one to name beside "look for a piece" in a slot: clearly better than
 * yours, worse on no side, and the most for its price */
export const uniqueIn = (rows: UniqueTry[], slot: string) =>
  pickOne(
    rows.filter(
      (r) =>
        r.slot === slot &&
        both(r.gain) >= 0.05 &&
        (r.gain.damage ?? 0) > -0.05 &&
        (r.gain.survival ?? 0) > -0.05,
    ),
  );
const worth = (g: Gain | null) => (g ? both(g) : 0);
