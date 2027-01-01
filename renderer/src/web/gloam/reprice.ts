// What to do with something you already have on sale
import { PriceInfo, Rates, toListPrice } from "./build";

export interface PriceTag {
  amount: number;
  currency: string;
  ex: number;
}

export function tagFromNote(
  note: string | undefined,
  toEx: (amount: number, currency: string) => number | null,
): PriceTag | null {
  const m = /^~(?:b\/o|price)\s+([\d.]+)(?:\/([\d.]+))?\s+(\S+)/.exec(
    note ?? "",
  );
  if (!m) return null;
  const amount = Number(m[1]) / Number(m[2] ?? 1);
  const ex = toEx(amount, m[3]);
  return ex == null ? null : { amount, currency: m[3], ex };
}

interface Offer {
  priceAmount: number;
  priceCurrency: string;
  isMine: boolean;
  gone?: boolean;
  accountName: string;
}

/**
 * Listings by other people. Your own turns up in the search too. Without an
 * account name in Settings, one with your exact price is taken to be yours.
 */
export function rivals<T extends Offer>(all: T[], tag: PriceTag | null): T[] {
  const others = all.filter((l) => !l.isMine && !l.gone);
  if (!tag || others.length < all.filter((l) => !l.gone).length) return others;
  const own = others.findIndex(
    (l) => l.priceAmount === tag.amount && l.priceCurrency === tag.currency,
  );
  return own === -1 ? others : others.filter((_, i) => i !== own);
}

export interface Advice {
  move: "lower" | "raise" | "leave" | "unknown";
  label: string;
  why: string;
  tone: "good" | "mid" | "low";
}

export function reprice(
  tag: PriceTag,
  price: PriceInfo | null,
  others: Array<{ ex: number; seller: string }>,
  rates: Rates,
): Advice {
  if (!price) {
    return {
      move: "unknown",
      label: "No match",
      why: "Nobody else is selling one like it, so there is nothing to go by.",
      tone: "mid",
    };
  }
  const cheapest = new Map<string, number>();
  for (const { ex, seller } of others) {
    cheapest.set(seller, Math.min(ex, cheapest.get(seller) ?? ex));
  }
  const cheaper = [...cheapest.values()].filter(
    (ex) => ex < tag.ex * 0.995,
  ).length;
  const rank = !cheapest.size
    ? ""
    : cheaper === 0
      ? "Yours is the cheapest."
      : `${cheaper} of ${cheapest.size} sellers ${cheaper === 1 ? "is" : "are"} cheaper.`;
  const to = toListPrice(price.list, rates);
  const target = `${to.amount} ${to.currency}`;
  if (price.span) {
    const [low, high] = price.span;
    const say = (ex: number) => {
      const t = toListPrice(ex, rates);
      return `${t.amount} ${t.currency}`;
    };
    if (tag.ex >= low) {
      const range = `By what weaker ones ask it is worth ${say(low)} to ${say(high)}.`;
      return tag.ex <= high
        ? { move: "leave", label: "Leave the price", why: range, tone: "good" }
        : {
            move: "unknown",
            label: "No fair match",
            why: `${range} Yours asks more, so lower it if nobody bites.`,
            tone: "mid",
          };
    }
  }
  const same = to.amount === tag.amount && to.currency === tag.currency;
  const ratio = tag.ex / price.list;
  // with little to compare, only a wide gap is worth acting on
  const room = price.trust === "thin" ? 1.4 : 1.1;
  if (!same && ratio > room) {
    return {
      move: "lower",
      label: `Lower to ${target}`,
      why: rank,
      tone: "mid",
    };
  }
  if (!same && ratio < 1 / (room + 0.1)) {
    return {
      move: "raise",
      label: `Raise to ${target}`,
      why: rank,
      tone: "good",
    };
  }
  return { move: "leave", label: "Leave the price", why: rank, tone: "good" };
}
