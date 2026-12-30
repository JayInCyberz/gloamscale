// "Price is wrong": what the app said about an item, what it went by, and what
// you say it sells for. Kept here until you copy all of them in one text.
import type { PanelState } from "@ipc/panel";
import { scrub } from "@ipc/scrub";

export interface Wrong {
  at: number;
  league: string;
  /** as the game copied it */
  text: string;
  said: { call: string; price: string; range: string; trust: string };
  /** in your words: "30 chaos" */
  yours: string;
  basis: string[];
  wide: string;
  /** "12 ex, 3 h, 81% alike": no sellers */
  asks: string[];
}

const KEEP = 20;

export function makeWrong(
  s: PanelState,
  yours: string,
  league: string,
  now = Date.now(),
): Wrong {
  return {
    at: now,
    league,
    text: s.item!.text.trim(),
    said: {
      call: s.label,
      price: s.price,
      range: s.range,
      trust: s.deal ? s.deal.trust : "",
    },
    yours: yours.trim(),
    basis: s.basis,
    wide: s.versus?.wide ?? "",
    asks: s.rows
      .filter((r) => !r.mine)
      .slice(0, 12)
      .map((r) =>
        [
          r.price,
          r.age,
          r.better
            ? "as good or better"
            : r.like != null && `${Math.round(r.like * 100)}% alike`,
        ]
          .filter(Boolean)
          .join(", "),
      ),
  };
}

/** Said again about the same item: the new word counts */
export const addWrong = (list: Wrong[], w: Wrong): Wrong[] =>
  [w, ...list.filter((x) => x.text !== w.text)].slice(0, KEEP);

export function wrongText(
  list: Wrong[],
  version: string,
  names: string[],
): string {
  const one = (w: Wrong, i: number) =>
    [
      `--- ${i + 1}. ${new Date(w.at).toISOString().slice(0, 16).replace("T", " ")} UTC, ${w.league}`,
      w.text,
      "",
      `App said: ${[w.said.call, w.said.price, w.said.range].filter(Boolean).join(", ") || "no price"}${w.said.trust ? ` (${w.said.trust})` : ""}`,
      `Sells for: ${w.yours || "not said"}`,
      ...(w.basis.length ? [`Compared on: ${w.basis.join(", ")}`] : []),
      ...(w.wide ? [`Wider search: ${w.wide}`] : []),
      `Listings: ${w.asks.join("; ") || "none"}`,
    ].join("\n");
  return scrub(
    [
      `Gloamscale ${version}, wrong prices: ${list.length}`,
      ...list.map(one),
    ].join("\n\n"),
    names,
  );
}
