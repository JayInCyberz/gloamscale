import { usePoeninja } from "@/web/background/Prices";
import { getCurrencyDetailsId } from "@/web/price-check/trends/getDetailsId";
import { Rates, readIn, toListPrice } from "./build";

const SHORT = { exalted: "ex", chaos: "chaos", divine: "div" };

const REF: Record<string, string> = {
  exalted: "Exalted Orb",
  chaos: "Chaos Orb",
  regal: "Regal Orb",
  vaal: "Vaal Orb",
  annul: "Orb of Annulment",
  alch: "Orb of Alchemy",
  aug: "Orb of Augmentation",
  transmute: "Orb of Transmutation",
  mirror: "Mirror of Kalandra",
};

/** The trade code writes "G. chaos" for a Greater Chaos Orb */
function ranked(currency: string): string | undefined {
  const m = /^([GP])\. (\w+)$/.exec(currency);
  return m && REF[m[2]]
    ? `${m[1] === "G" ? "Greater" : "Perfect"} ${REF[m[2]]}`
    : undefined;
}
/** any other currency the trade site takes, so no cheap listing is overlooked */
function byTag(currency: string): string | undefined {
  const { ns, name } = getCurrencyDetailsId(currency);
  return ns === "ITEM" ? name : undefined;
}

export function useMoney() {
  const { findPriceByQuery, dbVersion } = usePoeninja();

  /** price of one unit in divines, from poe.ninja */
  function inDiv(currency: string): number | null {
    if (currency === "divine" || currency === "div") return 1;
    const name = REF[currency] ?? ranked(currency) ?? byTag(currency);
    if (!name) return null;
    return findPriceByQuery({ ns: "ITEM", name })?.primaryValue ?? null;
  }

  function toEx(amount: number, currency: string): number | null {
    if (currency === "exalted") return amount;
    // what counts with it follows the next prices, also the very first ones
    // eslint-disable-next-line @typescript-eslint/no-unused-expressions
    dbVersion.value;
    const unit = inDiv(currency);
    const ex = inDiv("exalted");
    return unit && ex ? (amount * unit) / ex : null;
  }

  const divToEx = (div: number) => toEx(div, "divine");

  const rates = (): Rates => ({
    chaos: toEx(1, "chaos"),
    divine: toEx(1, "divine"),
  });

  /** "3.4 ex", "9.7 chaos", "2.1 div": whichever people would say */
  function fmtEx(ex: number): string {
    const { coin, each } = readIn(ex, rates());
    return `${num(ex / each)} ${SHORT[coin]}`;
  }

  /** both ends in the same currency */
  function fmtRange(low: number, high: number): string {
    if (high <= low * 1.02) return fmtEx(low);
    const { coin, each } = readIn(high, rates());
    return `${num(low / each)} to ${num(high / each)} ${SHORT[coin]}`;
  }

  /** what to type in as the price */
  function listTag(ex: number): string {
    const { amount, currency } = toListPrice(ex, rates());
    return `${num(amount)} ${currency}`;
  }

  /** price of a named currency item in exalted */
  function itemEx(name: string): number | null {
    // what shows it follows the next prices
    // eslint-disable-next-line @typescript-eslint/no-unused-expressions
    dbVersion.value;
    // support gems that trade on the exchange are listed as gems
    const div = (
      findPriceByQuery({ ns: "ITEM", name }) ??
      findPriceByQuery({ ns: "GEM", name })
    )?.primaryValue;
    return div ? divToEx(div) : null;
  }

  /** average of a unique in exalted */
  function uniqueEx(name: string, base: string): number | null {
    // eslint-disable-next-line @typescript-eslint/no-unused-expressions
    dbVersion.value;
    const div = (
      findPriceByQuery({ ns: "UNIQUE", name, variant: base }) ??
      findPriceByQuery({ ns: "UNIQUE", name })
    )?.primaryValue;
    return div ? divToEx(div) : null;
  }

  return { uniqueEx, toEx, divToEx, fmtEx, fmtRange, listTag, rates, itemEx };
}

export function num(n: number): string {
  if (n >= 1000) return Math.round(n).toLocaleString("en-US");
  if (n >= 100) return String(Math.round(n));
  if (n >= 1) return String(Number(n.toFixed(1)));
  if (n === 0) return "0";
  return String(Number(n.toPrecision(2)));
}
