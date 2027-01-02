// Runes that do something for your build that no damage or survival number shows, so
// ranking them by gain would leave them out for good.
import { isBound, RUNE_SLOTS, runeDoes } from "./rune-swaps";
import type { GloamConfig } from "./config";
import { factsOf, mySkills, type PlayStyle, styleOf } from "./style";

interface Me {
  cfg: GloamConfig;
  style: PlayStyle;
  glory: string | undefined;
  mark: string | undefined;
  /** skills of yours with a cooldown */
  waits: string[];
}
interface Quiet {
  rune: string;
  slot: string;
  /** why it suits you; "" when it doesn't */
  why: (me: Me) => string;
  /** made for a build like yours, so it goes before what suits anybody */
  own?: boolean;
}

const QUIET: Quiet[] = [
  {
    rune: "Quipolatl's Thesis",
    slot: "Helmet",
    own: true,
    why: ({ glory, mark }) =>
      glory && mark
        ? `Each time ${mark} activates, ${glory} gets half of its Glory at once.`
        : "",
  },
  {
    rune: "Rune of Renown",
    slot: "Gloves",
    own: true,
    why: ({ glory }) =>
      glory ? `Glory fills 50% faster, so ${glory} is back sooner.` : "",
  },
  {
    rune: "Rune of Reach",
    slot: "Helmet",
    own: true,
    why: ({ style }) =>
      style.eclipse ? "The Remnants you leave bring more Darkness." : "",
  },
  {
    rune: "Soul Core of Tzamoto",
    slot: "Set I main hand",
    own: true,
    why: ({ style }) =>
      style.way === "attack" && style.hits.includes("Cold")
        ? "Your hits freeze sooner, bosses too."
        : "",
  },
  {
    rune: "Quipolatl's Soul Core of Flow",
    slot: "Helmet",
    own: true,
    why: ({ waits }) =>
      waits.length
        ? `${waits.slice(0, 2).join(" and ")} come back sooner.`
        : "",
  },
  {
    rune: "Farrul's Rune of the Chase",
    slot: "Boots",
    why: () => "Faster maps, and out of the way sooner.",
  },
  {
    rune: "Rune of Liberation",
    slot: "Boots",
    why: () => "Your dodge roll carries you out of more attacks.",
  },
  {
    rune: "Idol of Maxarius",
    slot: "Body armour",
    why: () => "Room for one more charm, such as one against freeze.",
  },
  {
    rune: "Soul Core of Azcapa",
    slot: "Gloves",
    why: () => "More gold, for troops and the Currency Exchange.",
  },
  {
    rune: "Saqawal's Rune of Memory",
    slot: "Helmet",
    why: ({ cfg }) =>
      cfg.level >= 85 && cfg.level < 100 ? "For the long last levels." : "",
  },
];

export interface QuietRune {
  rune: string;
  slot: string;
  does: string;
  why: string;
  ex: number | null;
  /** nothing takes it out again */
  bound: boolean;
}

/** What is worth a socket of yours though no number shows it: made for your build
 * first, then the cheapest */
export function quietRunes(
  cfg: GloamConfig,
  priceOf: (name: string) => number | null | undefined,
): QuietRune[] {
  const skills = mySkills(cfg).map((s) => s.name);
  const withKind = (kind: string) =>
    skills.filter((n) => factsOf(n)?.kinds.has(kind));
  const me: Me = {
    cfg,
    style: styleOf(cfg),
    glory: skills.find((n) => /maximum Glory/.test(factsOf(n)?.text ?? "")),
    mark: withKind("Mark")[0],
    waits: withKind("Cooldown"),
  };
  return QUIET.flatMap((q) => {
    const worn = cfg.worn.find((w) => w.slot === q.slot);
    const why = q.why(me);
    if (!why || !RUNE_SLOTS.includes(q.slot)) return [];
    const category = q.slot === "Body armour" ? "Body Armour" : q.slot;
    const does = runeDoes(q.rune, worn?.category ?? category);
    // a weapon it has no line for, or it is in already
    if (!does || worn?.text?.includes(does.split(", ")[0])) return [];
    const ex = priceOf(q.rune) ?? null;
    const { rune, slot } = q;
    const reads = does
      .replace(/^(?=[\d.]+ metres to)/, "+")
      .replace("1 Charm Slots", "+1 charm slot");
    return [
      {
        own: !!q.own,
        get: { rune, slot, does: reads, why, ex, bound: isBound(rune) },
      },
    ];
  })
    .sort(
      (a, b) =>
        Number(b.own) - Number(a.own) || (a.get.ex ?? 1e9) - (b.get.ex ?? 1e9),
    )
    .map((r) => r.get);
}
