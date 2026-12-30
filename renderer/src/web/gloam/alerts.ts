// When a price you wait for is reached. Prices come from poe.ninja only.
import type { PriceAlert } from "./config";
import type { Rates } from "./build";

export const alertKey = (a: Pick<PriceAlert, "ns" | "name" | "variant">) =>
  `${a.ns}|${a.name}|${a.variant ?? ""}`;

export const fullName = (a: { name: string; variant?: string }) =>
  a.variant ? `${a.name} (${a.variant})` : a.name;

/** The wanted price in exalted at the rates of now, null while there are none */
export function targetEx(a: PriceAlert, rates: Rates): number | null {
  const each = a.currency === "exalted" ? 1 : rates[a.currency];
  return each ? a.amount * each : null;
}

/** A price in the currency the alert asks for, so the two can be compared */
export function inWanted(a: PriceAlert, ex: number, rates: Rates) {
  const each = a.currency === "exalted" ? 1 : rates[a.currency];
  return each ? { amount: ex / each, currency: a.currency } : null;
}

export function reached(a: PriceAlert, nowEx: number, rates: Rates): boolean {
  const target = targetEx(a, rates);
  if (target == null || !(nowEx > 0)) return false;
  return a.when === "falls" ? nowEx <= target : nowEx >= target;
}

/** Marks the alerts that got there. The same list comes back when none did. */
export function check(
  alerts: PriceAlert[],
  priceEx: (a: PriceAlert) => number | null,
  rates: Rates,
  at: number,
): PriceAlert[] {
  let changed = false;
  const next = alerts.map((a) => {
    if (a.hit) return a;
    const ex = priceEx(a);
    if (ex == null || !reached(a, ex, rates)) return a;
    changed = true;
    return { ...a, hit: { at, ex } };
  });
  return changed ? next : alerts;
}
