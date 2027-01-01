// The reasons behind what the item sheet says, in plain words and with the
// numbers used. No Vue here, so they can be tested alone.
import type { PanelState } from "@ipc/panel";
import { ParsedItem } from "@/parser";
import {
  FitPart,
  FitResult,
  fitParts,
  forYou,
  GloamConfig,
  scoreMods,
  slotWords,
} from "./build";
import { wornBy } from "./sheet";
import { styleOf, uselessFor } from "./style";

type Deal = NonNullable<PanelState["deal"]>;
type Fmt = (ex: number) => string;

/** How the price came about, step by step */
export function whyPrice(
  deal: Deal,
  state: Pick<PanelState, "basis" | "total24" | "rows"> &
    Partial<Pick<PanelState, "versus">>,
  fmt: Fmt,
): string[] {
  if (deal.own) {
    return [
      "You set this price yourself. It wins over the looked-up one, on the sheet and in the loot filter, until you clear it.",
      "Prices move fast, so look at it again every few days.",
    ];
  }
  if (!deal.listed) {
    return [
      `poe.ninja's average is ${fmt(deal.mid)}. It is good enough for things that are all alike, but it lags behind when prices jump.`,
    ];
  }
  if (!deal.count) {
    return [
      "The trade site can't be asked right now, so this is the price from your own last check, less than a day old. It is looked up again after the break.",
    ];
  }
  const out: string[] = [];
  if (state.versus?.wide) {
    out.push(
      "Nothing close to yours was put up in the past 24 hours. So the search was made wider, down to about half of what yours has, and yours is priced by how much better or worse it is than each of those.",
    );
  }
  if (state.basis.length) {
    out.push(
      `What buyers pay for on this item: ${state.basis.join(", ")}. The trade site only takes short searches, so each one asked for a few of these, and every listing was then compared on all of them.`,
    );
  }
  out.push(
    `The price comes from ${deal.count} seller${deal.count === 1 ? "" : "s"}, nothing older than 24 hours. One seller counts once, and asks far above the rest are left out, because they sit and don't sell.`,
    `Listings most like yours count most. Together they come to ${fmt(deal.mid)}.`,
  );
  if (deal.span) {
    out.push(
      `None of those is as good as yours. What sits at the bottom of the market asks next to nothing whatever is on it, so the range goes by how much more yours has: ${fmt(deal.span[0])} to ${fmt(deal.span[1])}. What a buyer really pays for it only shows once it is up.`,
    );
    if (deal.lesson) out.push(deal.lesson);
    return out;
  }
  const before = deal.raw ?? deal.list;
  // the price is either a bit under the average, or held down by a better one
  out.push(
    before < deal.mid * 0.9
      ? `Something at least as good is up for about ${fmt(before)}. Nobody pays more for yours, so that is the most to ask.`
      : `${fmt(before)} is a little under that, so yours sells before the others.`,
    `Quick sale, ${fmt(deal.quick)}, goes under the cheapest close match. Take it when you need the currency now.`,
  );
  if (deal.lesson) {
    out.push(
      `${deal.lesson} That makes it ${fmt(deal.list)}. The aim is a price that sells within about a day, and each sale you mark makes this surer.`,
    );
  }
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
  minSellEx: number,
  fmt: Fmt,
): string {
  switch (label) {
    case "Keep": {
      if (fit.upgrade && fit.wornScore == null && fit.blind === false)
        return `You wear nothing there, so all of it is a gain. It scores ${fit.score} for your build.`;
      if (!fit.upgrade || fit.wornScore == null)
        return "As it is, it is unlikely to sell for much, but a mod that matters can still land on it. A good result, times the chance of getting it, is worth more than the orbs cost.";
      const than = fit.slot ? slotWords(fit.slot) : "gear";
      return [
        fit.byNumbers
          ? `Its mods score ${fit.score} against ${fit.wornScore} for your ${than}, but it does clearly more for your damage or survival, and that decides.`
          : `It scores ${fit.score} for your build against ${fit.wornScore} for your ${than}. A swap needs at least a tenth more, or it isn't worth the bother.`,
        deal?.listed && deal.list >= minSellEx
          ? `It could also sell for ${fmt(deal.list)}, so sell it if you can buy a better one for that.`
          : "",
      ]
        .filter(Boolean)
        .join(" ");
    }
    case "List it":
      return deal
        ? `${
            deal.list >= minSellEx
              ? `${fmt(deal.list)} is over your minimum of ${fmt(minSellEx)}.`
              : `The few like it ask about ${fmt(deal.list)}, but none is close, and yours has mods buyers pay for.`
          } ${
            fit.usable && fit.wornScore != null
              ? fit.damage != null && fit.damage <= -0.05
                ? `It isn't for you: your ${slotWords(fit.slot!)} ${fit.whole ? "gives you more damage" : "hits harder"}.`
                : `It isn't for you: ${fit.score} for your build against ${fit.wornScore} for what you wear.`
              : ""
          }`.trim()
        : "Its mods are ones buyers look for, so it is worth a spot in your stash tab for sale.";
    case "Skip":
      return deal
        ? `Similar ones go for ${fmt(deal.list)}, under your minimum of ${fmt(minSellEx)}. At that price it takes a stash spot from something better. You can change the minimum under Character, Priorities.`
        : `None of its mods is one buyers search for, ${fit.blind ? "it does little for your build" : "it doesn't beat what you wear"}, and orbs are unlikely to save it.`;
    case "Buy":
      return "The price is fair or lower and it beats what you wear.";
    case "Flip":
      return "It is up for well under what similar ones ask, and a quick sale still leaves a profit. Check the listings first: those are asks, not sales. Keep it to a quarter of your money at most.";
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
  const style = styleOf(cfg);
  const note = (p: FitPart) =>
    !p.weight
      ? "your build has no use for it"
      : p.wasted
        ? "part of it goes past 75%"
        : p.mod.quality < 0.4 && !p.mod.els.length
          ? "low roll"
          : "";
  const all = scoreMods(item);
  return [
    ...fitParts(forYou(all, style), cfg.weights, base, cfg.useCaps)
      .sort((a, b) => b.points - a.points)
      .map((p) => ({
        text: p.mod.text,
        weight: p.weight,
        points: Math.round(p.points * 10) / 10,
        note: note(p),
      })),
    ...all.flatMap((m) => {
      const note = uselessFor(m.text, style);
      return note ? [{ text: m.text, weight: 0, points: 0, note }] : [];
    }),
  ];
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
    "Each mod's roll, 0 to 1, times how much your build wants it, 0 to 5, added up. You set those numbers under Character, Priorities.",
  ],
];
