// Reads waystones and tablets the price check already parsed.
import { ItemCategory, ParsedItem } from "@/parser";
import { ELEMENTS, GloamConfig, MapRule, RES_CAP } from "./config";
import type { PlayStyle } from "./style";

export type TabletType =
  | "Abyss"
  | "Breach"
  | "Delirium"
  | "Expedition"
  | "Irradiated"
  | "Overseer"
  | "Ritual"
  | "Temple";

export interface TabletLine {
  type: TabletType | "Any";
  label: string;
  /** the game's own wording, as in stats.ndjson */
  ref: string;
  /** roll range in 1.0, from 9SKY's table or the game's own list */
  range: [number, number] | null;
  /** 2 = sells or is worth keeping, 1 = helps, 0 = weak */
  grade: 0 | 1 | 2;
  /** for the search box */
  re: string;
  /** in the game's list of mods only */
  noGuide?: boolean;
}
const l = (
  type: TabletLine["type"],
  grade: TabletLine["grade"],
  label: string,
  ref: string,
  range: TabletLine["range"],
  re: string,
): TabletLine => ({ type, grade, label, ref, range, re });

export const LINES: TabletLine[] = [
  // prettier-ignore
  ...[
    l("Ritual", 2, "Extra Favour rerolls", "Ritual Altars in Map allow rerolling Favours an additional time", [1, 3], "rerolling favours .*add"),
    l("Ritual", 2, "Omens in Favours", "Ritual Favours in Map have #% increased chance to be Omens", [35, 70], "to be omens"),
    l("Ritual", 2, "More Tribute", "Monsters Sacrificed at Ritual Altars in Map grant #% increased Tribute", [18, 30], "sacrificed at"),
    l("Breach", 2, "Extra rares when stabilised", "Unstable Breaches in Map spawn an additional Rare Monster when Stabilised", [1, 2], "when stab"),
    l("Breach", 2, "Wombgifts", "#% increased Quantity of Wombgifts found in Map", [30, 60], "y of wombg"),
    l("Breach", 1, "Hiveblood", "#% increased Quantity of Hiveblood found in Map", [30, 60], "hivebl"),
    l("Breach", 1, "Breach pack size", "Breaches in Map have #% increased Pack Size", [5, 15], "breaches .*pack"),
    l("Abyss", 2, "Leads to the Depths", "Abysses in Map have #% increased chance to lead to an Abyssal Depths", [10, 20], "abyssal dep"),
    l("Abyss", 2, "Extra rare Abyss monsters", "# additional Rare Monsters are spawned from Abysses in Map", [2, 3], "spawned from ab"),
    l("Abyss", 2, "Pits twice as likely to pay", "Abyss Pits in Map are twice as likely to have Rewards", null, "to have rew"),
    l("Abyss", 1, "Four extra Abysses", "Map has #% chance to contain four additional Abysses", [20, 40], "four add"),
    l("Abyss", 1, "Extra Abyss", "Map contains an additional Abyss", null, "additional abyss"),
    l("Abyss", 1, "Desecrated currency", "#% increased chance for Desecrated Currency from Abysses in Map", [20, 30], "desecrated c"),
    l("Delirium", 2, "Simulacrum Splinters", "#% increased Stack size of Simulacrum Splinters found in Map", [15, 30], "simulacrum sp"),
    l("Delirium", 2, "Fracturing Mirrors", "Delirium Fog in Map spawns #% increased Fracturing Mirrors", [15, 30], "fracturing m"),
    l("Delirium", 2, "Delirium pack size", "Delirium Monsters in Map have #% increased Pack Size", [15, 30], "delirium m.*pack"),
    l("Delirium", 1, "Fog lasts longer", "Delirium Fog in Map lasts # additional seconds before dissipating", [6, 12], "before diss"),
    l("Delirium", 1, "Rares pause the fog", "Slaying Rare Monsters in Map pauses the Delirium Mirror Timer for 1 second", [3, 5], "mirror timer"),
    l("Expedition", 2, "Extra Remnant", "Expeditions have #% Surpassing chance to contain an additional Verisium Remnant", [30, 40], "additional verisium r"),
    l("Expedition", 1, "Runic modifiers on Remnants", "Verisium Remnants have #% chance to add an additional Runic Modifier in Map", [25, 35], "runic modif"),
    l("Expedition", 2, "Boss encased in ice", "Expeditions contain 1 Additional Boss encased in ice in Map", null, "encased"),
    l("Temple", 2, "Extra Crystal", "#% chance to gain an additional Crystal from Vaal Beacons in Map", [5, 10], "additional cry"),
    l("Overseer", 2, "Waystones from the boss", "#% increased Quantity of Waystones dropped by Map Bosses", [18, 30], "waystones d"),
    l("Overseer", 2, "Items from the boss", "#% increased Quantity of Items dropped by Map Bosses", [13, 20], "y of items d"),
    l("Overseer", 1, "Rarity from the boss", "#% increased Rarity of Items dropped by Map Bosses", [35, 60], "rarity of items d"),
    l("Any", 2, "Extra random map modifier", "Map has # additional random Modifier", null, "additional ran"),
    l("Any", 2, "More rare monsters", "Map has #% increased number of Rare Monsters", [25, 35], "number of rare m"),
    l("Any", 2, "Monster rarity", "Map has #% increased Monster Rarity", [15, 20], "d monster rar"),
    l("Any", 1, "Monster effectiveness", "Monsters have #% increased Effectiveness", [10, 15], "d effectiveness"),
    l("Any", 1, "Pack size", "#% increased Pack Size in Map", [5, 7], "pack size in"),
    l("Any", 1, "Item rarity", "#% increased Rarity of Items found in Map", [8, 12], "rarity of items f"),
    l("Any", 1, "Additional Essence", "Map contains an additional Essence", null, "additional ess"),
    l("Any", 1, "Waystone quantity", "#% increased Quantity of Waystones found in Map", [30, 40], "waystones f"),
    l("Any", 1, "Essences more often", "Map has #% increased chance to contain Essences", [70, 100], "contain ess"),
    l("Any", 1, "Rogue Exile", "Map is inhabited by # additional Rogue Exile", null, "additional rogue"),
    l("Any", 1, "Rogue Exiles more often", "Map has #% increased chance to contain Rogue Exiles", [70, 100], "contain rogue"),
    l("Any", 1, "Azmeri Spirit", "Map contains # additional Azmeri Spirit", null, "additional azm"),
    l("Any", 1, "Azmeri Spirits more often", "Map has #% increased chance to contain Azmeri Spirits", [70, 100], "contain azm"),
    l("Any", 1, "More magic monsters", "Map has #% increased Magic Monsters", [30, 40], "increased magic m"),
    l("Any", 1, "Bosses with one more modifier", "Unique Monsters have # additional Rare Modifier", null, "additional rare mod"),
    l("Any", 0, "Shrine", "Map contains an additional Shrine", null, "additional shr"),
    l("Any", 0, "Shrines more often", "Map has #% increased chance to contain Shrines", [70, 100], "contain shr"),
    l("Any", 0, "Strongbox", "Map contains # additional Strongboxes", null, "additional strongb"),
    l("Any", 0, "Strongboxes more often", "Map has #% increased chance to contain Strongboxes", [70, 100], "contain strongb"),
    l("Any", 0, "Summoning Circle", "Map contains an additional Summoning Circle", null, "additional summ"),
    l("Any", 0, "Summoning Circle more often", "Map has #% increased chance to contain a Summoning Circle", [70, 100], "a summoning c"),
    l("Any", 0, "Gold", "#% increased Gold found in Map", [25, 35], "gold f"),
    l("Any", 0, "Experience", "#% increased Experience gain in Map", [12, 18], "experience g"),
    l("Any", 0, "Rare chests", "Map contains an additional Rare Chest", [2, 3], "rare chest"),
  ],
  // they help their own mechanic, and no guide says that anybody pays for them
  // prettier-ignore
  ...[
    l("Ritual", 1, "Cheaper rerolls", "Rerolling Favours at Ritual Altars in Map costs #% increased Tribute", [20, 30], "rerolling favours at"),
    l("Ritual", 1, "Cheaper deferring", "Deferring Favours at Ritual Altars in Map costs #% increased Tribute", [20, 30], "deferring"),
    l("Ritual", 1, "Deferred Favours back sooner", "Favours Deferred at Ritual Altars in Map reappear #% sooner", [25, 40], "sooner"),
    l("Ritual", 1, "Rerolls at no cost", "Favours Rerolled at Ritual Altars in Map have #% chance to cost no Tribute", [3, 6], "cost no trib"),
    l("Ritual", 1, "More magic monsters revived", "Revived Monsters from Ritual Altars in Map have #% increased chance to be Magic", [35, 70], "revived .*magic"),
    l("Ritual", 1, "More rare monsters revived", "Revived Monsters from Ritual Altars in Map have #% increased chance to be Rare", [25, 40], "revived .*rare"),
    l("Breach", 1, "Higher Wombgifts", "Wombgifts have #% chance to drop one Level higher in Map", [10, 30], "wombgifts have"),
    l("Breach", 1, "Vruun more often", "Unstable Breaches in Map have #% increased chance to contain Vruun, Marshal of Xesht", [20, 50], "vruun"),
    l("Breach", 1, "Stronger rare Breach monsters", "#% increased Effectiveness of Rare Breach Monsters in Map", [5, 20], "of rare breach"),
    l("Abyss", 1, "More Abyss monsters", "Abysses in Map spawn #% increased Monsters", [20, 30], "abysses .*spawn"),
    l("Abyss", 1, "Stronger with each closed Pit", "Abyssal Monsters have #% increased Effectiveness for each closed Pit, up to 100%", [8, 12], "closed pit"),
    l("Abyss", 1, "Abyssal modifiers on monsters", "#% increased chance for Abyssal monsters in Map to have Abyssal Modifiers", [20, 30], "abyssal modif"),
    l("Delirium", 1, "Fog fades slower", "Delirium Fog in Map dissipates #% faster", [20, 30], "fog .*dissipates"),
    l("Delirium", 1, "Deeper Delirium", "Delirium Fog in Map applies #% increased Deliriousness to Players", [15, 30], "deliriousness"),
    l("Delirium", 1, "Delirium bosses more often", "Delirium Encounters in Map are #% more likely to spawn Unique Bosses", [15, 30], "delirium enc"),
    l("Delirium", 1, "More mirror shards", "Delirium Fog in Map spawns #% increased Mirror Shards", [12, 26], "mirror sh"),
    l("Expedition", 1, "Wider explosives", "#% increased Expedition Explosive Area of Effect in Map", [5, 10], "explosive area"),
    l("Expedition", 1, "Logbooks", "#% increased Quantity of Expedition Logbooks dropped by Runic Monsters in Map", [15, 25], "logbooks"),
    l("Expedition", 1, "More Runic monsters", "Map contains #% increased number of Runic Monster Markers", [15, 25], "monster mark"),
    l("Expedition", 1, "More Verisium", "Monsters from Verisium Remnants drop #% increased Verisium", [15, 25], "from verisium"),
    l("Expedition", 1, "First Runic monsters are rare", "The first unearthed Runic Monster will be a Rare Monster in Map", [1, 2], "unearthed"),
    l("Expedition", 1, "Verisium Sentries", "Expeditions contain 1 Additional Verisium Sentry in Map", [1, 2], "verisium sent"),
    l("Expedition", 1, "Expedition monster rarity", "#% increased Expedition Monster Rarity in Map", [15, 25], "expedition monster"),
    l("Expedition", 1, "Buried Strongboxes", "Expeditions contain 1 buried Strongbox in Map", [1, 2], "buried strong"),
    l("Expedition", 1, "Vaal Relics", "Expeditions contain 1 Vaal Relic in Map", [1, 2], "vaal relic"),
    l("Expedition", 1, "Runic monsters twice", "Expeditions have #% Surpassing chance to Duplicate Runic Monsters in Map", [30, 40], "duplicate runic"),
    l("Temple", 1, "Larger packs at Beacons", "#% increased Pack Size for Monsters around Vaal Beacons in Map", [10, 30], "pack size for"),
    l("Temple", 1, "Extra pack at Beacons", "# extra pack of Monsters around Vaal Beacons in Map", null, "\\d extra pack"),
    l("Temple", 1, "Maybe an extra pack at Beacons", "#% chance for an extra packs of Monsters around Vaal Beacons in Map", [30, 60], "an extra pack"),
    l("Temple", 1, "Beacons call more monsters", "#% increased chance Vaal Beacons summon additional Monsters in Map", [25, 50], "beacons summon"),
    l("Temple", 1, "Beacon boss", "#% chance to add a Vaal Beacon Unique Monster to the Map", [10, 25], "beacon unique"),
    l("Temple", 1, "Rare Beacon chests", "#% increased chance Vaal Beacon Chests are Rare in Map", [30, 60], "beacon chests"),
    l("Overseer", 0, "Experience from the boss", "Map Bosses grant #% increased Experience", [40, 80], "bosses grant"),
  ].map((x) => ({ ...x, noGuide: true })),
];

export const TYPES: Array<{ type: TabletType; adds: string; use: string }> = [
  {
    type: "Abyss",
    adds: "Abysses",
    use: "Best first set. Three blanks work for the Depths.",
  },
  {
    type: "Overseer",
    adds: "a powerful boss",
    use: "While climbing, for waystones from the boss.",
  },
  {
    type: "Breach",
    adds: "a Breach",
    use: "Cheap ones pay, if you clear fast.",
  },
  {
    type: "Ritual",
    adds: "Ritual Altars",
    use: "Good rolls sell for divines. Run them once your resistances are capped.",
  },
  {
    type: "Irradiated",
    adds: "+1 monster level",
    use: "For Grand Expeditions. Pays only with an extra random modifier.",
  },
  {
    type: "Expedition",
    adds: "an Expedition",
    use: "Skip it for chest runs. Sell good rolls.",
  },
  {
    type: "Delirium",
    adds: "a Mirror of Delirium",
    use: "Sell until your resistances are capped.",
  },
  {
    type: "Temple",
    adds: "Vaal Beacons",
    use: "Takes hours of building. Sell unless you like it.",
  },
];

export const CHEAP_UNIQUES = [
  ["Wraeclast Besieged", "Breach, up to 5 extra rares when stabilised"],
  ["Freedom of Faith", "Ritual, twice the rerolls"],
] as const;

/** How many tablets fit, by the number of waystone modifiers */
export const slotsAt = (mods: number) =>
  mods >= 6 ? 3 : mods >= 3 ? 2 : mods >= 1 ? 1 : 0;

export const isTablet = (item: ParsedItem) =>
  item.category === ItemCategory.Tablet;
export const isWaystone = (item: ParsedItem) =>
  item.category === ItemCategory.Map;

const affixes = (item: ParsedItem) =>
  item.newMods.filter(
    (m) => m.info.generation === "prefix" || m.info.generation === "suffix",
  );
export const statsOf = (item: ParsedItem) =>
  item.newMods.flatMap((m) =>
    m.stats.map((s) => ({
      ref: s.stat.ref,
      value: Math.abs(s.roll?.value ?? 0),
    })),
  );

export interface TabletRead {
  type: TabletType | null;
  uses: number | null;
  lines: Array<{ line: TabletLine; value: number; top: boolean }>;
  title: string;
  why: string;
  tone: "good" | "mid" | "low";
}

export function readTablet(item: ParsedItem): TabletRead {
  const name = `${item.info.refName} ${item.info.unique?.base ?? ""}`;
  const type = TYPES.find((t) => name.includes(t.type))?.type ?? null;
  const stats = statsOf(item);
  const used = stats.find((s) => /use remaining$/.test(s.ref));
  const lines = stats.flatMap(({ ref, value }) => {
    const line = LINES.find(
      (x) => x.ref === ref && (x.type === "Any" || x.type === type),
    );
    if (!line) return [];
    const [lo, hi] = line.range ?? [0, 0];
    return [{ line, value, top: hi > 0 && value >= lo + (hi - lo) * 0.7 }];
  });
  const wanted = lines.filter((x) => x.line.grade === 2);
  const helps = lines.filter((x) => x.line.grade === 1 && !x.line.noGuide);
  const uses = used ? used.value : null;
  const worn = uses != null && uses < 10 && uses > 0;
  const base = { type, uses, lines };
  if (wanted.length) {
    const own = wanted.some((x) => x.line.type !== "Any");
    return {
      ...base,
      tone: "good",
      title: "Price it before you use it",
      why:
        (own
          ? `${type} players look for this.`
          : "Every farm likes this line.") +
        (wanted.length > 1 ? ` ${wanted.length} wanted lines together.` : "") +
        (worn
          ? ` Only ${uses} uses left, so expect less than a fresh one.`
          : ""),
    };
  }
  if (helps.length) {
    return {
      ...base,
      tone: "mid",
      title: "Use it yourself",
      why: "It helps your maps, but it is not a line people pay up for.",
    };
  }
  // most lines are in no guide: that is no reason to call them worthless
  const unrated = stats.some(
    (s) =>
      s.ref !== used?.ref &&
      !/^Adds |^Empowers the Map Boss/.test(s.ref) &&
      !lines.some((x) => x.line.ref === s.ref && !x.line.noGuide),
  );
  if (unrated) {
    return {
      ...base,
      tone: "mid",
      title: "Use it yourself",
      why: "No guide rates all of its lines. If one fits what you farm, look up a price before you use it up.",
    };
  }
  return {
    ...base,
    tone: "low",
    title: "Use it as filler",
    why:
      type === "Abyss"
        ? "The mods don't matter for the Abyssal Depths. Any three do the job."
        : "Nothing here that sells. Fine for a slot that would stay empty.",
  };
}

export interface Danger {
  text: string;
  why: string;
  /** 0 = no problem, 3 = a reason to skip on its own */
  weight: number;
  /** the stat it comes from, to mark it as yours; none when no mod brings it */
  ref?: string;
  mark?: MapRule;
}
export interface WaystoneRead {
  tier: number | null;
  slots: number;
  mods: number;
  revives: number | null;
  dangers: Danger[];
  /** the mods nothing was said about */
  others: Array<{ text: string; ref: string }>;
  /** what its damage mods make of a hit when they come together, 0.8 = 80% more */
  together?: number;
  title: string;
  tone: "good" | "mid" | "low";
  why: string;
}

/** over every limit on its own */
const NEVER = 9;
/** what your own deaths to a mod add to it */
const TOLL = 1.5;

const words = (hits: string[]) =>
  hits.map((h) => h.toLowerCase()).join(" and ");

/** What a waystone pays, off its own summary and the mods that bring something */
export function paysOf(item: ParsedItem): string[] {
  const sure: Array<[number | undefined, string]> = [
    [item.mapItemRarity, "item rarity"],
    [item.mapPackSize, "pack size"],
    [item.mapRareMonsters, "rare monsters"],
    [item.mapMagicMonsters, "magic monsters"],
    [item.mapMonsterRarity, "monster rarity"],
    [item.mapEffectiveness, "monster effectiveness"],
    [item.mapDropChance, "waystones"],
    [item.mapGold, "gold"],
  ];
  const refs = statsOf(item);
  const has = (re: RegExp) => refs.find((s) => re.test(s.ref));
  const abysses = has(/^Map contains (an|#) additional Abyss(es)?$/);
  return [
    ...sure.flatMap(([n, what]) => (n ? [`+${n}% ${what}`] : [])),
    ...(abysses
      ? [
          abysses.value > 1
            ? `${abysses.value} extra Abysses`
            : "an extra Abyss",
        ]
      : []),
    ...(has(/lead to an Abyssal Depths/) ? ["an Abyssal Depths"] : []),
    ...(has(/lead to an Abyssal Boss/) ? ["an Abyssal boss"] : []),
    ...(has(/^Abyss Pits in (Map|Area) (are twice|always)/)
      ? ["better rewards from Abyss Pits"]
      : []),
  ];
}

/**
 * How much harder a physical hit lands with every damage mod on it, and how much of
 * that is there only because they multiply each other. null with fewer than two such
 * mods, or when a resistance isn't known.
 */
export function hitsTogether(
  stats: Array<{ ref: string; value: number }>,
  res: GloamConfig["res"],
  ci = false,
): { more: number; over: number } | null {
  const sum = (ref: string) =>
    stats.reduce((n, s) => n + (s.ref === ref ? s.value : 0), 0);
  const all = sum("#% increased Monster Damage") / 100;
  const pen = sum("Monster Damage Penetrates #% Elemental Resistances");
  const cap = RES_CAP - sum("#% maximum Player Resistances");
  const extras = stats.flatMap(({ ref, value }) => {
    const el = /^Monsters deal #% of Damage as Extra (\w+)$/
      .exec(ref)?.[1]
      .toLowerCase() as (typeof ELEMENTS)[number] | undefined;
    return !el || (ci && el === "chaos") ? [] : [{ el, value: value / 100 }];
  });
  if (!extras.length || extras.some((x) => res[x.el] == null)) return null;
  const through = (el: (typeof ELEMENTS)[number], top: number, p: number) =>
    1 - (Math.min(top, res[el]!) - (el === "chaos" ? 0 : p)) / 100;
  const added = (top: number, p: number) =>
    extras.reduce((n, x) => n + x.value * through(x.el, top, p), 0);
  const parts =
    extras.length + Number(all > 0) + Number(pen > 0) + Number(cap < RES_CAP);
  if (parts < 2) return null;
  const more = (1 + all) * (1 + added(cap, pen)) - 1;
  return { more, over: more - all - added(RES_CAP, 0) };
}

export function readWaystone(
  item: ParsedItem,
  res: GloamConfig["res"],
  /** how you play: some mods hurt one build and mean nothing to another */
  style?: PlayStyle,
  /** you wear a charm against freeze */
  thaws = false,
  /** what you said about a mod goes before what the app thinks of it */
  rules: GloamConfig["mapRules"] = {},
  /** the mods you died to more than chance explains, in words */
  tolls: Map<string, string> = new Map(),
): WaystoneRead {
  const dangers: Danger[] = [];
  const s = style;
  const attack = !s || s.way === "attack";
  const elemental = s?.hits.some((h) => h !== "Physical" && h !== "Chaos");
  let from: string | undefined;
  const add = (text: string, why: string, weight: number) => {
    const mark = from ? rules[from] : undefined;
    const toll = from && !mark ? tolls.get(from) : undefined;
    dangers.push({
      text,
      why: mark === "fine" ? "No bother, you said." : (toll ?? why),
      weight:
        mark === "never"
          ? NEVER
          : mark === "fine"
            ? 0
            : weight + (toll ? TOLL : 0),
      ...(from && { ref: from }),
      ...(mark && { mark }),
    });
  };
  let toughness = 0;
  const others: WaystoneRead["others"] = [];
  for (const { ref, value } of statsOf(item)) {
    from = ref;
    const said = dangers.length;
    judge(ref, value);
    if (dangers.length > said) continue;
    const text = ref.replace("#", String(value));
    if (rules[ref] === "never") add(text, "You never run this one.", NEVER);
    else if (tolls.has(ref) && !rules[ref]) add(text, "", 0);
    else others.push({ text, ref });
  }
  from = undefined;
  function judge(ref: string, value: number) {
    const extra = /^Monsters deal #% of Damage as Extra (\w+)$/.exec(ref);
    if (extra && !(s?.ci && extra[1] === "Chaos")) {
      const el = extra[1].toLowerCase() as (typeof ELEMENTS)[number];
      const have = res[el];
      const hurt = (r: number) =>
        Math.round(value * (1 - Math.min(75, r) / 100));
      add(
        `${value}% extra ${el} damage`,
        have == null
          ? `Set your ${el} resistance to judge this one.`
          : `Hits land about ${hurt(have)}% harder at your ${have}% ${el} res. With ${RES_CAP}% it would be ${hurt(75)}%.`,
        have == null ? 1 : hurt(have) / 6,
      );
    } else if (ref === "Monster Damage Penetrates #% Elemental Resistances") {
      add(
        `Penetrates ${value}% elemental res`,
        "Works even on capped resistances.",
        1,
      );
    } else if (ref === "#% maximum Player Resistances") {
      const capped = ELEMENTS.filter(
        (e) =>
          res[e] != null &&
          res[e]! > RES_CAP - value &&
          !(s?.ci && e === "chaos"),
      );
      if (capped.length) {
        add(
          `-${value}% maximum resistances`,
          `Costs you ${capped.join(", ")} resistance.`,
          1.5,
        );
      }
    } else if (/Players are .*Cursed with Elemental Weakness/.test(ref)) {
      add("Elemental Weakness", "Lowers resistances you are short of.", 1.5);
    } else if (/Players are .*Cursed with Temporal Chains/.test(ref)) {
      add("Temporal Chains", "Slows you, so escapes come late.", 1);
    } else if (ref === "#% increased Monster Damage") {
      add(`${value}% more monster damage`, "All hits, all types.", value / 15);
    } else if (/^Monsters have #% increased Attack, Cast and Move/.test(ref)) {
      add(
        `${value}% faster monsters`,
        !s || s.eclipse
          ? "Dangerous up close with daggers."
          : s.melee
            ? "Dangerous up close, where you fight."
            : "They reach you sooner, so keep your distance.",
        1,
      );
    } else if (ref === "Monsters have #% increased Critical Hit Chance") {
      add(
        "More monster crits",
        s?.hard
          ? "Sudden big hits. This is what ends hardcore characters."
          : "Sudden big hits on a light build.",
        s?.hard ? 2 : 1.5,
      );
    } else if (/^Players have #% less Recovery Rate of Life/.test(ref)) {
      add(`${value}% less recovery`, "Flasks and leech heal less.", 1);
    } else if (ref === "Players gain #% reduced Flask Charges") {
      add(`${value}% fewer flask charges`, "Fine if you kill fast.", 0.5);
    } else if (
      /^Monsters have #% chance to (Poison|inflict Bleeding)/.test(ref)
    ) {
      // Chaos Inoculation is immune to both
      if (s?.ci) return;
      add(
        ref.includes("Poison") ? "Monsters poison" : "Monsters cause bleeding",
        "Goes straight past energy shield.",
        ref.includes("Poison") && (res.chaos ?? 0) < 0 ? 1.5 : 1,
      );
    } else if (/^#% Monster Elemental Res/.test(ref) && elemental) {
      add(
        `${value}% more monster resistance`,
        `${s!.main} does ${words(s!.hits)} damage, so kills take longer.`,
        1,
      );
    } else if (ref === "Area has patches of Shocked Ground") {
      add(
        "Shocked ground",
        "On it you take 20% more from every hit. Watch where you fight.",
        1.5,
      );
    } else if (ref === "Area has patches of Ignited Ground") {
      const have = res.fire;
      const low = have != null && have < 50;
      add(
        "Ignited ground",
        low
          ? `It burns you while you stand on it, and your fire resistance is ${have}%.`
          : "It burns you while you stand on it.",
        low ? 1.5 : 0.5,
      );
    } else if (ref === "Area has patches of Chilled Ground") {
      add(
        "Chilled ground",
        !s || s.melee
          ? "It slows your attacks and your steps right where you fight."
          : "It slows your skills and your steps.",
        1,
      );
    } else if (/increased Elemental Ailment Application$/.test(ref)) {
      const short = ELEMENTS.filter(
        (e) => e !== "chaos" && res[e] != null && res[e]! < 50,
      );
      add(
        "They freeze, shock and ignite you more easily",
        thaws
          ? "Freezing is covered by what you wear. Shock and ignite are left."
          : short.includes("cold")
            ? `With ${res.cold}% cold resistance you will be frozen often. Wear a charm against freeze.`
            : "A charm against freeze helps.",
        short.length ? 2 : 1,
      );
    } else if (ref === "Monsters have #% increased Accuracy Rating") {
      if (s?.evades)
        add(
          `${value}% more monster accuracy`,
          "You live on evasion, and more of their hits land.",
          1,
        );
    } else if (ref === "Monsters have #% increased Stun Buildup") {
      add(
        "They stun you more easily",
        s?.hard
          ? "Stunned in a pack is how hardcore characters die."
          : "Don't stand in the middle of a pack.",
        s?.hard ? 1.5 : 1,
      );
    } else if (/^Monsters Break Armour/.test(ref)) {
      if (s?.armoured)
        add("They break your armour", "Armour is what you live on.", 1);
    } else if (/Cooldown Recovery Rate$/.test(ref)) {
      if (s?.kinds.has("Cooldown"))
        add(
          `${value}% slower cooldowns`,
          "Some of your skills have one, so they come back later.",
          0.5,
        );
    } else if (/less effect of Curses on Monsters/.test(ref)) {
      if (s?.kinds.has("AppliesCurse"))
        add("Your curses do less", `They have ${value}% less effect.`, 0.5);
    } else if (
      /^Monsters (have #% increased Stun Threshold|gain #% of maximum Life as Extra)/.test(
        ref,
      )
    ) {
      toughness++;
    } else if (/^#% (more Monster Life|Monster Elemental Res)/.test(ref)) {
      toughness++;
    } else if (/reduced Extra Damage from Critical Hits/.test(ref)) {
      if (s?.crit && s.way !== "minion")
        add(
          `Your crits do ${value}% less extra`,
          "You count on them, so kills take longer.",
          1,
        );
    } else if (/Players are .*Cursed with Enfeeble/.test(ref)) {
      if (s?.way !== "minion")
        add("Enfeeble", "You deal less, so kills take longer.", 1);
    } else if (/^Monsters are Armoured/.test(ref)) {
      if (attack && !elemental)
        add("Armoured monsters", "They take less from physical hits.", 0.5);
    } else if (/^Monsters are Evasive/.test(ref)) {
      if (attack) add("Evasive monsters", "Some of your attacks miss.", 0.5);
    } else if (/steal Power, Frenzy and Endurance/.test(ref)) {
      if (s?.kinds.has("GeneratesCharges"))
        add("They steal your charges", "One of your skills makes them.", 1);
    } else if (/^Players are Marked for Death/.test(ref)) {
      add(
        "Marked for Death",
        "Step back after each rare you kill.",
        s?.hard ? 1.5 : 1,
      );
    } else if (/no damage for 3 out of every 10 seconds/.test(ref)) {
      add(
        "No damage for 3 of every 10 seconds",
        "You can't kill your way out of trouble then.",
        2,
      );
    } else if (/Mana Siphoning Ground/.test(ref)) {
      add(
        "Mana siphoning ground",
        "It drains your mana while you stand on it.",
        0.5,
      );
    } else if (/Grasping Vine on Hit/.test(ref)) {
      add("Grasping vines", "Every hit you take slows you down more.", 1);
    } else if (/Skill Speed for each time they've used a Skill/.test(ref)) {
      add(
        "Slower with every skill",
        `Each skill you use takes ${value}% off your movement and skill speed for a while.`,
        1.5,
      );
    } else if (/^Natural Rare Monsters in Area Eat the Souls/.test(ref)) {
      add(
        "Rares eat souls",
        "They grow stronger with everything that dies near them, so kill the rare first.",
        1,
      );
    } else if (/^Natural Rare Monsters in Area have #/.test(ref)) {
      add("An Abyssal modifier on every rare", "Each of them hits harder.", 1);
    } else if (/overrun by the Abyssal/.test(ref)) {
      add(
        "Overrun by Abysses",
        "Packs come out of the ground all over the map.",
        1.5,
      );
    } else if (/lead to an Abyssal Boss/.test(ref)) {
      add("An Abyssal boss", "It waits at the end of an Abyss.", 1);
    }
  }
  const mods = affixes(item).length;
  const revives = item.mapRevives ?? null;
  const slots = slotsAt(mods);
  if (mods >= 6 && !revives) {
    // in hardcore one death ends more than the map
    if (!s?.hard) add("No revives", "One death ends the map.", 1.5);
  }
  dangers.sort((a, b) => b.weight - a.weight);
  const hits = hitsTogether(
    statsOf(item).filter((x) => rules[x.ref] !== "fine"),
    res,
    s?.ci,
  );
  const total =
    dangers.reduce((a, d) => a + d.weight, 0) + (hits ? hits.over * 10 : 0);
  const base = {
    tier: item.mapTier ?? null,
    slots,
    mods,
    revives,
    dangers,
    others,
    ...(hits && { together: hits.more }),
  };
  if (item.isUnidentified) {
    return {
      ...base,
      together: undefined,
      dangers: [],
      others: [],
      tone: "mid",
      title: "Identify it first",
      why: "The mods are hidden, so the risk is unknown.",
    };
  }
  const sell = s?.ssf ? "Keep it for later" : "Sell it";
  const never = dangers.filter((d) => d.mark === "never");
  if (never.length) {
    return {
      ...base,
      tone: "low",
      title: "Skip this one",
      why: `You never run ${never.length > 1 ? "these mods" : "this mod"}. ${item.isCorrupted ? (s?.ssf ? "Keep it for later." : "Sell it.") : `${sell}, or change a mod with a Chaos Orb.`}`,
    };
  }
  if (total >= (s?.hard ? 3.5 : 5)) {
    return {
      ...base,
      tone: "low",
      title: "Skip this one",
      why: item.isCorrupted
        ? `Too much against you, and corrupted waystones can't be changed. ${s?.ssf ? "Keep it for later." : "Sell it or keep it for later."}`
        : `Too much against you. ${sell}, or change a mod with a Chaos Orb.`,
    };
  }
  if (total >= (s?.hard ? 1.5 : 2.5)) {
    return {
      ...base,
      tone: "mid",
      title: "Risky for you",
      why: s?.hard
        ? "In hardcore this isn't worth it. Take a safer one."
        : "Playable if you go slowly. Don't put good tablets on it.",
    };
  }
  return {
    ...base,
    tone: "good",
    title: "Safe to run",
    why: toughness
      ? "Nothing aimed at your weak spots. Monsters take a bit longer to kill."
      : "Nothing aimed at your weak spots.",
  };
}
