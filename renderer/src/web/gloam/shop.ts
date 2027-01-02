// Trade searches for a suggested upgrade. Only ever run on a button press.
import {
  pseudoStatByRef,
  resolveFirstStatRef,
  STAT_BY_REF_V2,
} from "@/assets/data";
import { ItemRarity, parseClipboard, type ParsedItem } from "@/parser";
import { magicBasetype } from "@/parser/magic-name";
import { AppConfig } from "@/web/Config";
import {
  CATEGORY_TO_TRADE_ID,
  createTradeRequest,
  PricingResult,
  requestResults,
  requestTradeResultList,
} from "@/web/price-check/trade/pathofexile-trade";
import { getTradeEndpoint } from "@/web/price-check/trade/common";
import type { PriceCheckWidget } from "@/web/overlay/interfaces";
import { attrsOff, evaluateFit, FitResult, scoreMods } from "./build";
import { Gain, gainOf } from "./gains";
import { meOf } from "./full-damage";
import { toClipboard } from "./pob";
import { type Wearer, wearer } from "./char-sheet";
import type { GloamConfig, WornItem } from "./config";
import type { Want, WantedStat } from "./suggest";

type TradeRequest = ReturnType<typeof createTradeRequest>;

export const PSEUDO: Record<string, string> = {
  coldRes: "#% total to Cold Resistance",
  chaosRes: "#% total to Chaos Resistance",
  lightRes: "#% total to Lightning Resistance",
  fireRes: "#% total to Fire Resistance",
  life: "+# total maximum Life",
  es: "+# total maximum Energy Shield",
  str: "+# total to Strength",
  dex: "+# total to Dexterity",
  int: "+# total to Intelligence",
};
export const EXPLICIT: Record<string, string> = {
  moveSpeed: "#% increased Movement Speed",
  physPct: "#% increased Physical Damage",
  critChance: "#% increased Critical Hit Chance",
  critDamage: "#% to Critical Damage Bonus",
  attackSpeed: "#% increased Attack Speed",
  meleeLevel: "# to Level of all Melee Skills",
  rarity: "#% increased Rarity of Items found",
};
/** damage added to attacks, as rings and gloves have it; a search takes the
 * middle of its two numbers */
const ADDED: Record<string, string> = {
  flatPhys: "Adds # to # Physical Damage to Attacks",
  flatCold: "Adds # to # Cold damage to Attacks",
  flatFire: "Adds # to # Fire damage to Attacks",
  flatLight: "Adds # to # Lightning damage to Attacks",
};

/** only asked for by name, in the wish lists of weapons.ts */
const BY_NAME: Record<string, string> = {
  projLevel: "# to Level of all Projectile Skills",
  minionLevel: "# to Level of all Minion Skills",
  spellLevel: "# to Level of all Spell Skills",
  spellMore: "#% more Spell Damage",
  castSpeed: "#% increased Cast Speed",
  spellCrit: "#% increased Critical Hit Chance for Spells",
  spellCritDamage: "#% increased Critical Spell Damage Bonus",
  attackCrit: "#% increased Critical Hit Chance for Attacks",
  attackCritDamage: "#% increased Critical Damage Bonus for Attack Damage",
  bowDamage: "#% increased Damage with Bow Skills",
  alliesDamage: "Allies in your Presence deal #% increased Damage",
  minionLife: "Minions have #% increased maximum Life",
  attackEle: "#% increased Elemental Damage with Attacks",
  spiritPct: "#% increased Spirit",
  manaRegen: "#% increased Mana Regeneration Rate",
  mana: "# to maximum Mana",
  manaLeech: "Leech #% of Physical Attack Damage as Mana",
  lifeLeech: "Leech #% of Physical Attack Damage as Life",
  lifeRegen: "# Life Regeneration per second",
  stunThreshold: "# to Stun Threshold",
  accuracy: "# to Accuracy Rating",
  spirit: "# to Spirit",
};
/** The trade site has one filter for these on a weapon, another on the rest */
const TWO = new Set(["attackSpeed", "critChance", "accuracy", "spirit"]);
export function tradeIdOf(key: string, slot?: string): string {
  const name = EXPLICIT[key] ?? BY_NAME[key] ?? ADDED[key];
  const both =
    TWO.has(key) && slot && !slot.endsWith("hand")
      ? STAT_BY_REF_V2(name)
      : undefined;
  const id = PSEUDO[key]
    ? pseudoStatByRef(PSEUDO[key])?.trade.ids.pseudo?.[0]
    : (both && "stats" in both ? both.stats[1] : resolveFirstStatRef(name))
        .trade.ids.explicit?.[0];
  if (!id) throw new Error(`No trade filter for ${key}`);
  return id;
}

export function buildRequest(
  want: Want,
  budgetEx: number,
  character: Wearer | null,
  listingType: string,
  /** what you wear: the piece you take off for it doesn't count */
  worn: WornItem[] = [],
): TradeRequest {
  const toFilter = (s: WantedStat) => ({
    id: tradeIdOf(s.key, want.slot),
    value: { min: s.min },
  });
  const req: Record<string, { max: number }> = {};
  if (character) {
    req.lvl = { max: character.level };
    // gear you lack the attributes for is money wasted
    const off = want.slot ? attrsOff(worn, want.slot) : null;
    for (const [stat, key] of [
      ["Str", "str"],
      ["Dex", "dex"],
      ["Int", "int"],
    ] as const) {
      const have = character.stats[stat] - (off?.[key] ?? 0);
      if (character.stats[stat] > 0) {
        req[key] = { max: Math.max(0, Math.floor(have)) };
      }
    }
  }
  return {
    query: {
      ...(want.base ? { type: want.base } : {}),
      status: { option: listingType },
      stats: [
        ...(want.must.length || !want.also
          ? [{ type: "and", filters: want.must.map(toFilter) }]
          : []),
        ...(want.any.length
          ? [
              {
                type: "count",
                value: { min: want.anyMin },
                filters: want.any.map(toFilter),
              },
            ]
          : []),
        ...(want.also
          ? [
              {
                type: "count",
                value: { min: want.also.min },
                filters: want.also.any.map(toFilter),
              },
            ]
          : []),
      ],
      filters: {
        type_filters: {
          filters: {
            category: { option: CATEGORY_TO_TRADE_ID.get(want.category) },
            rarity: { option: "nonunique" },
          },
        },
        // no currency named: the site reads this as exalted or the same worth in others
        trade_filters: { filters: { price: { max: budgetEx } } },
        ...(Object.keys(req).length ? { req_filters: { filters: req } } : {}),
      },
    },
    sort: { price: "asc" },
  } as TradeRequest;
}

export const listingTypeOf = () => {
  const type = AppConfig<PriceCheckWidget>("price-check")?.listingType;
  return !type || type === "onlineleague" ? "securable" : type;
};

export interface Offer {
  id: string;
  name: string;
  priceAmount: number;
  priceCurrency: string;
  seller: string;
  listed: string;
  mods: string[];
  item: ParsedItem;
  fit: FitResult;
  gain: number;
  /** how much more damage and survival it is, about */
  brings: Gain;
}
export interface ShopResult {
  total: number;
  link: string;
  offers: Offer[];
}

/** One search and one page of up to 10 listings per press, through the app's shared rate limiter. */
export async function shop(
  want: Want,
  cfg: GloamConfig,
  league: string,
): Promise<ShopResult> {
  const body = buildRequest(
    want,
    cfg.budgetEx,
    wearer(cfg),
    listingTypeOf(),
    cfg.worn,
  );
  const list = await requestTradeResultList(body, league);
  const results = list.result.length
    ? await requestResults(list.id, list.result.slice(0, 10), {
        accountName: AppConfig().accountName,
      })
    : [];
  return {
    total: list.total,
    link: `https://${getTradeEndpoint()}/trade2/search/poe2/${encodeURIComponent(league)}/${list.id}`,
    offers: results
      .flatMap((r) => offerOf(r, want.slot, cfg) ?? [])
      .sort((a, b) => b.gain - a.gain),
  };
}

/** A listing read through the same parser as an item you price check */
export function readListing(r: PricingResult, withRunes = false) {
  const d = r.displayItem;
  if (!d || r.gone || r.isMine) return null;
  const [name, typeLine] =
    d.title.length > 1 ? d.title : [d.title[0], d.title[0]];
  const lines = (block?: Array<{ text: string }>) =>
    (block ?? []).flatMap((m) => m.text.split("\n"));
  const explicits = [
    ...lines(d.fracturedMods),
    ...lines(d.explicitMods),
    ...lines((d as { craftedMods?: Array<{ text: string }> }).craftedMods),
    ...lines(d.desecratedMods),
    ...lines(d.mutatedMods),
  ];
  // a Vaal Orb put it there, or it is an amulet's passive
  const enchants = lines(d.enchantMods);
  const text = toClipboard({
    rarity: d.rarity ?? "Rare",
    name,
    base:
      d.rarity === ItemRarity.Magic
        ? (magicBasetype(typeLine) ?? typeLine)
        : typeLine,
    itemLevel: Number(r.itemLevel) || undefined,
    sockets: 0,
    defences: [],
    implicits: lines(d.implicitMods),
    runes: withRunes ? lines(d.runeMods) : [],
    enchants,
    explicits: explicits.map((line) => ({ line })),
    corrupted: Boolean(r.corrupted),
  });
  const parsed = text ? parseClipboard(text) : null;
  if (!parsed?.isOk()) return null;
  return {
    name,
    base: parsed.value.info.name,
    item: parsed.value,
    lines: [...enchants, ...lines(d.implicitMods), ...explicits],
  };
}

export function offerOf(
  r: PricingResult,
  slot: string,
  cfg: GloamConfig,
): Offer | null {
  const read = readListing(r);
  if (!read) return null;
  // compare with the slot being replaced, not with the weakest ring
  const fit = evaluateFit(read.item, cfg, slot);
  const mods = scoreMods(read.item);
  return {
    id: r.id,
    name: read.name,
    priceAmount: r.priceAmount,
    priceCurrency: r.priceCurrency,
    seller: r.ign || r.accountName,
    listed: r.relativeDate,
    mods: read.lines,
    item: read.item,
    fit,
    // read again each time, because the damage of the whole build comes in later
    get brings() {
      return gainOf(meOf(cfg), slot, mods, fit.damage, read.item.rawText);
    },
    gain: Math.round((fit.score - (fit.wornScore ?? 0)) * 10) / 10,
  };
}
