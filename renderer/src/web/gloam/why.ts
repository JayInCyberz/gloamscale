// The reasons behind what the item sheet says, in plain words and with the
// numbers used. No Vue here, so they can be tested alone.
import type { PanelState } from "@ipc/panel";
import { ParsedItem } from "@/parser";
import {
  FitPart,
  FitResult,
  fitParts,
  GloamConfig,
  scoreMods,
  slotWords,
} from "./build";
import type { WayOut } from "./sheet";
import { wornBy } from "./sheet";

type Deal = NonNullable<PanelState["deal"]>;
type Fmt = (ex: number) => string;

/** How the price came about, step by step */
export function whyPrice(
  deal: Deal,
  state: Pick<PanelState, "basis" | "total24" | "rows">,
  fmt: Fmt,
): string[] {
  if (!deal.listed) {
    return [
      `poe.ninja's average is ${fmt(deal.mid)}. It is good enough for things that are all alike, but it lags behind when prices jump.`,
    ];
  }
  const out: string[] = [];
  if (state.basis.length) {
    out.push(
      `The search asked for what buyers pay for on this item: ${state.basis.join(", ")}. The weak mods are left out, or almost nothing would match.`,
    );
  }
  out.push(
    `The price comes from ${deal.count} seller${deal.count === 1 ? "" : "s"}, nothing older than 24 hours. One seller counts once, and asks far above the rest are left out, because they sit and don't sell.`,
    `Listings most like yours count most. Together they come to ${fmt(deal.mid)}.`,
  );
  // the price is either a bit under the average, or held down by a better one
  out.push(
    deal.list < deal.mid * 0.9
      ? `Something at least as good is up for about ${fmt(deal.list)}. Nobody pays more for yours, so that is the most to ask.`
      : `${fmt(deal.list)} is a little under that, so yours sells before the others.`,
    `Quick sale, ${fmt(deal.quick)}, goes under the cheapest close match. Take it when you need the currency now.`,
  );
  out.push(
    {
      good: "How sure is good: enough close matches, and their prices agree.",
      fair: "How sure is fair: only some close matches, or their prices differ. Try it, and drop the price if nobody writes in a day.",
      thin: "How sure is low: few or poor matches. Start here and lower it by a tenth each day.",
    }[deal.trust],
  );
  return out;
}

/** Why the call is this one and not the next best */
export function whyCall(
  label: string,
  fit: FitResult,
  deal: Deal | null,
  ways: WayOut[],
  minSellEx: number,
  fmt: Fmt,
): string {
  const other = ways
    .filter((w) => w.name !== "List it" && w.worth)
    .sort((a, b) => b.worth! - a.worth!)[0];
  switch (label) {
    case "Keep": {
      const than = fit.slot ? slotWords(fit.slot) : "gear";
      return [
        `It scores ${fit.score} for your build against ${fit.wornScore} for your ${than}. A swap needs at least a tenth more, or it isn't worth the bother.`,
        deal?.listed && deal.list >= minSellEx
          ? `It could also sell for ${fmt(deal.list)}, so sell it if you can buy a better one for that.`
          : "",
      ]
        .filter(Boolean)
        .join(" ");
    }
    case "List it":
      return deal
        ? `${fmt(deal.list)} is over your minimum of ${fmt(minSellEx)}${
            other
              ? `, and more than the ${fmt(other.worth!)} from ${other.name === "Salvage" ? "salvaging" : "disenchanting"} it`
              : ""
          }. ${
            fit.usable && fit.wornScore != null
              ? fit.damage != null && fit.damage <= -0.05
                ? `It isn't for you: your ${slotWords(fit.slot!)} hits harder.`
                : `It isn't for you: ${fit.score} for your build against ${fit.wornScore} for what you wear.`
              : ""
          }`.trim()
        : "Its mods are ones buyers look for, so don't destroy it before you know the price.";
    case "Disenchant":
    case "Salvage":
    case "Vendor":
      return `${
        deal
          ? `Similar ones go for ${fmt(deal.list)}, under your minimum of ${fmt(minSellEx)}. A sale at that price costs you more time than it brings.`
          : "None of its mods is one buyers search for, so it would sit in your stash."
      } ${
        label === "Vendor"
          ? "It has nothing to disenchant or salvage, so gold is all it gives."
          : `${label === "Salvage" ? "Salvaging" : "Disenchanting"} brings the most of what is left.`
      }`;
    case "Craft":
      return "As it is, it is unlikely to sell for much, but a mod that matters can still land on it. A good result, times the chance of getting it, is worth more than the orbs cost.";
    case "Buy":
      return "The price is fair or lower and it beats what you wear.";
    case "Flip":
      return "It is up for well under what similar ones ask, so there is room to sell it on. Check the listings first: those are asks, not sales.";
    case "Pass":
      return "At this price you neither gain by selling it on nor by wearing it.";
    default:
      return "";
  }
}

/** The fit score mod by mod, the biggest first */
export function fitRows(
  item: ParsedItem,
  cfg: GloamConfig,
  fit: FitResult,
): Array<{ text: string; weight: number; points: number; note: string }> {
  const { base } = wornBy(fit, cfg);
  const note = (p: FitPart) =>
    !p.weight
      ? "your build has no use for it"
      : p.wasted
        ? "part of it goes past 75%"
        : p.mod.quality < 0.4 && !p.mod.els.length
          ? "low roll"
          : "";
  return fitParts(scoreMods(item), cfg.weights, base, cfg.useCaps)
    .sort((a, b) => b.points - a.points)
    .map((p) => ({
      text: p.mod.text,
      weight: p.weight,
      points: Math.round(p.points * 10) / 10,
      note: note(p),
    }));
}

/** Words the sheet uses that the game does not explain where you need them */
export const WORDS: Array<[string, string]> = [
  [
    "Tier",
    "How strong a mod can be. T1 is the best. A higher item level opens better tiers.",
  ],
  [
    "Roll",
    "Where the number landed inside its tier. A Divine Orb rolls the numbers again, never the tier.",
  ],
  [
    "Prefix and suffix",
    "A rare item holds three of each. Damage, life and defences are mostly prefixes; resistances, crit and attack speed are suffixes. An open one is room for an orb to add a mod.",
  ],
  [
    "Increased and more",
    "All “increased” of one kind are added up first, so each one adds less than the last. “More” multiplies the result.",
  ],
  [
    "Crit bonus",
    "How much more a critical hit does. Everyone starts at 100%, which is double damage.",
  ],
  [
    "Resistance cap",
    "Resistance stops at 75% unless something raises the maximum. The closer to it, the more each point saves you.",
  ],
  [
    "Fit",
    "Each mod's roll, 0 to 1, times how much your build wants it, 0 to 5, added up. You set those numbers under Priorities.",
  ],
];
