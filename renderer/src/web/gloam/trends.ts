// Sell now or hold, from the last seven days on poe.ninja. Prices there are in
// divines, the one currency that keeps its worth, so "falling" means it buys
// less of anything. The limits are a rule of thumb: a trend can turn any hour,
// and holding ties up money, so a rise has to be clear before it says hold.
export type TrendCall = "sell" | "hold" | "either" | "unsure";
export interface Trend {
  call: TrendCall;
  /** a few words */
  say: string;
  why: string;
  /** 0.1 = 10% over the last three days and the last one */
  three: number | null;
  day: number | null;
}

/** under half a divine traded a day, a single trade moves the price */
export const THIN = 0.5;
const pct = (x: number) => `${Math.round(Math.abs(x) * 100)}%`;

/** `points`: change in % against the first day, the newest last */
export function trendOf(
  points: Array<number | null>,
  volume = Infinity,
): Trend {
  const v = points.map((p) => (p == null ? null : 1 + p / 100));
  const known = v.filter((x) => x != null && x > 0) as number[];
  const last = v.at(-1);
  const none = (why: string): Trend => ({
    call: "unsure",
    say: "Can't say",
    why,
    three: null,
    day: null,
  });
  if (known.length < 4 || !last || last <= 0) {
    return none("Too few days with a price to see a direction.");
  }
  if (volume < THIN) {
    return none(
      "Hardly any of it is traded, so one sale can move the price either way.",
    );
  }
  const back = (days: number) => {
    // the nearest day that has a price
    for (let i = v.length - 1 - days; i >= 0; i--) {
      if (v[i]) return last / v[i]! - 1;
    }
    return null;
  };
  const day = back(1) ?? 0;
  const three = back(3) ?? 0;
  const steps = known.slice(1).map((x, i) => x / known[i] - 1);
  const top = Math.max(...known);
  const low = Math.min(...known);
  /** ups and downs that cancel out */
  const jumpy = steps.reduce((a, s) => a + Math.abs(s), 0) / steps.length;
  const at = { three, day };

  if (Math.abs(three) < jumpy * 1.2 && jumpy > 0.08) {
    return {
      ...none(
        `It jumps about ${pct(jumpy)} a day in both directions. Sell when the price suits you.`,
      ),
      ...at,
    };
  }
  if (three <= -0.05 && day <= 0.01) {
    return {
      call: "sell",
      say: "Sell now",
      why: `Down ${pct(three)} in three days and not turning. Each day you wait costs about ${pct(three / 3)}.`,
      ...at,
    };
  }
  if (three >= 0.05 && day >= 0.01) {
    return {
      call: "hold",
      say: "Hold",
      why: `Up ${pct(three)} in three days and still rising. Look again tomorrow, and sell once a day goes by without a rise.`,
      ...at,
    };
  }
  if (top / low > 1.2 && last > top * 0.93 && day < 0.01) {
    return {
      call: "sell",
      say: "Sell now",
      why: `It rose ${pct(last / low - 1)} from this week's low and has stopped rising. What goes up that fast often comes back down.`,
      ...at,
    };
  }
  return {
    call: "either",
    say: "Either way",
    why: `It moved ${pct(three)} in three days. Waiting neither costs nor earns much, so sell when you need the money.`,
    ...at,
  };
}

/** What a day of keeping your savings in exalted costs; null when it doesn't */
export function savings(ex: Trend): string | null {
  if (ex.three == null || ex.three > -0.03) return null;
  return `Exalted lost ${pct(ex.three)} against the divine in three days. Keep savings in divines and change to exalted when you buy.`;
}
