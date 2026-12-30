// Trade whispers from the game's log, and the one line you can send back.
// The log marks direction as "@From" and "@To" since patch 0.1.0e. English game
// words; the trade site writes the rest in the language of the seller's page.

export interface Whisper {
  id: number;
  from: string;
  /** when the game logged it */
  at: number;
  /** what they want, "" for a plain message */
  item: string;
  /** "" when the listing had no price */
  price: string;
  league: string;
  tab: string;
  left: number | null;
  top: number | null;
  /** what they wrote after the offer, or the whole plain message */
  more: string;
  /** made up by the check-up: nothing is sent to anyone */
  sample?: true;
}

const FROM =
  /^@(?:From|От кого|Von|De|จาก|수신|來自|来自) (?:<[^>]+> ?)?(\S+): (.+)$/;
const OFFER =
  /^(?:Hi|Hello), I(?:'d| would) like to buy your (.+?)(?: listed for ([\d.,/]+ [^()]+?)| for my ([\d.,]+ .+?))? in ([^(]+?)(?: \(stash tab "(.*)"; position: left (\d+), top (\d+)\))?(?:\. ?(.*)|$)/;

/** The part of a log line after "[INFO Client 123] ", or null when it's no whisper to you */
export function readWhisper(
  text: string,
  at: number,
): Omit<Whisper, "id"> | null {
  const m = FROM.exec(text);
  if (!m) return null;
  const [, from, said] = m;
  const o = OFFER.exec(said);
  if (!o) {
    return {
      from,
      at,
      item: "",
      price: "",
      league: "",
      tab: "",
      left: null,
      top: null,
      more: said,
    };
  }
  return {
    from,
    at,
    item: o[1],
    price: (o[2] ?? o[3] ?? "").trim(),
    league: o[4].trim(),
    tab: o[5] ?? "",
    left: o[6] ? Number(o[6]) : null,
    top: o[7] ? Number(o[7]) : null,
    more: (o[8] ?? "").trim(),
  };
}

/** A buyer that does not exist */
export const sampleWhisper = (at: number, league: string): Whisper => ({
  id: -at,
  from: "SampleBuyer",
  at,
  item: "Gloom Loop Sapphire Ring",
  price: "12 exalted",
  league,
  tab: "~price",
  left: 3,
  top: 5,
  more: "This is a test. The buttons send nothing.",
  sample: true,
});
export const SAMPLE_FOR = 20_000;

/** Longest a whisper waits for you */
export const WAITS = 10 * 60_000;
/** An old log that is read again is no news */
export const NEWS = 2 * 60_000;

/** One buyer asks for one thing once; a plain message goes to their open offer */
export function queue(
  list: Whisper[],
  next: Whisper,
  opts: { others: boolean },
): Whisper[] {
  const kept = list.filter((w) => next.at - w.at < WAITS);
  if (next.item) {
    const again = kept.findIndex(
      (w) => w.from === next.from && w.item === next.item,
    );
    if (again < 0) return [...kept, next].slice(-8);
    return kept.map((w, i) => (i === again ? { ...next, id: w.id } : w));
  }
  const open = kept.findLastIndex((w) => w.from === next.from);
  if (open >= 0) {
    return kept.map((w, i) => (i === open ? { ...w, more: next.more } : w));
  }
  return opts.others ? [...kept, next].slice(-8) : kept;
}

export type Act = "invite" | "trade" | "wait" | "thanks" | "kick" | "hideout";

/** Exactly one chat line per press */
export function chatLine(
  act: Act,
  to: string | undefined,
  words: { wait: string; thanks: string },
): string | null {
  if (act === "hideout") return "/hideout";
  if (!to) return null;
  switch (act) {
    case "invite":
      return `/invite ${to}`;
    case "trade":
      return `/tradewith ${to}`;
    case "kick":
      return `/kick ${to}`;
    case "wait":
      return words.wait.trim() ? `@${to} ${words.wait.trim()}` : null;
    case "thanks":
      return words.thanks.trim() ? `@${to} ${words.thanks.trim()}` : null;
  }
}

/** Offered price against the tag you put on it. Null when they agree. */
export function lowball(
  offered: string,
  tag: { amount: number; currency: string } | undefined,
  toEx: (amount: number, currency: string) => number | null,
): string | null {
  if (!tag) return null;
  const m = /^([\d.,]+) (.+)$/.exec(offered);
  if (!m) return null;
  const name = m[2].toLowerCase();
  const currency =
    ["exalted", "divine", "chaos", "annul", "mirror"].find((c) =>
      name.startsWith(c),
    ) ?? name;
  const mine = `${tag.amount} ${tag.currency}`;
  const ex = toEx(Number(m[1].replace(/,/g, "")), currency);
  const own = toEx(tag.amount, tag.currency);
  if (ex == null || own == null) return null;
  return ex < own * 0.98 ? `You ask ${mine}` : null;
}
