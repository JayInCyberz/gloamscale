// One search over everything the app knows. No Vue here, so it can be tested
// alone. The answer is in the hit itself; opening the page is a second step.
import { BOSSES } from "./bosses";
import { CHALLENGES } from "./challenges";
import { AFTER, CAMPAIGN } from "./campaign";
import type { GloamConfig } from "./config";
import { MASTERS, PATHS } from "./endgame";
import type { FarmPick } from "./farms";
import { CRAFT_ITEMS, TERMS, whatDoes } from "./glossary";
import { PARTS } from "./home";
import { CHEAP_UNIQUES, TYPES } from "./maps";
import { RULES } from "./mechanics";
import { AREAS, keyOf, pathOf, type Place } from "./nav";
import { hear, nameOfTrouble, near } from "./troubles";

/** words of a path's planner that its own text doesn't have */
const SAID: Record<string, string> = {
  war: "commanders supplies army power warlords signets beacon stronghold ",
  temple:
    "temple atziri architect rooms cards crystals medallions smithy bronzeworks generator dynamo infuser ",
};
export type Kind =
  | "Price"
  | "Yours"
  | "Boss"
  | "Farm"
  | "Path"
  | "Craft"
  | "Word"
  | "Tablet"
  | "Campaign"
  | "Page"
  | "Help"
  | "Gem"
  | "Passive";

export interface Hit {
  id: string;
  kind: Kind;
  name: string;
  /** the short answer, at the right: a price or a number */
  value: string;
  /** the rest of the answer */
  lines: string[];
  /** other words that should find it */
  also: string;
  /** how much it matters among equals, 0 to 1 */
  weight: number;
  /** an item's English name, for its picture */
  art?: string;
  to?: Place;
  /** its price in exalted, when you could save up for it */
  ex?: number;
  /** poe.ninja's name for it, when that price can be followed */
  live?: string;
  /** a unique that can be tried on */
  wear?: string;
  /** what the page should show: a boss, a farm or a name to look for */
  show?: string;
}

export interface FindInput {
  cfg: Pick<GloamConfig, "campaignDone" | "res">;
  /** in exalted */
  prices: Array<{
    name: string;
    variant?: string;
    unique: boolean;
    ex: number;
    /** in percent over 7 days */
    change?: number;
    volume?: number;
  }>;
  farms: FarmPick[];
  mine: Array<{
    id: string;
    name: string;
    value: string;
    line: string;
    to: Place;
    show?: string;
  }>;
  fmtEx: (ex: number) => string;
  /** gems and passive points, from find-gems.ts */
  more?: Hit[];
  /** what each unique is, by its name */
  uniques?: Map<string, { says: string[]; fixed: boolean }>;
}

const ALSO: Record<string, string> = {
  "Divine Orb": "div divs divine",
  "Exalted Orb": "ex exa exalt exalts",
  "Chaos Orb": "c chaos",
  "Orb of Annulment": "annul",
  "Orb of Alchemy": "alch",
  "Orb of Augmentation": "aug",
  "Orb of Transmutation": "trans transmute",
  "Mirror of Kalandra": "mirror",
  "Gemcutter's Prism": "gcp",
  "Vaal Orb": "vaal",
  "Regal Orb": "regal",
};

export function collect(s: FindInput): Hit[] {
  const out: Hit[] = [];
  const seen = new Set<string>();
  const most = Math.max(1, ...s.prices.map((p) => p.volume ?? 0));
  for (const p of s.prices) {
    const name = p.variant ? `${p.name}, ${p.variant}` : p.name;
    const id = `price:${name}`;
    if (seen.has(id)) continue;
    seen.add(id);
    seen.add(p.name);
    const does = whatDoes(p.name);
    const is = p.unique ? s.uniques?.get(p.name) : undefined;
    out.push({
      id,
      kind: "Price",
      name,
      value: s.fmtEx(p.ex),
      lines: [
        ...(is?.says ?? []),
        ...(p.change
          ? [
              `${p.change > 0 ? "Up" : "Down"} ${Math.round(Math.abs(p.change))}% in 7 days, counted in divines.`,
            ]
          : []),
        ...(does ? [does] : []),
        p.unique
          ? "poe.ninja average for this unique. Rolls can move it a lot, so check your own one."
          : "The average of finished trades, refreshed about every half hour. Prices move fast.",
      ],
      also: ALSO[p.name] ?? "",
      weight: 0.3 + 0.7 * Math.sqrt((p.volume ?? 0) / most),
      art: p.name,
      ex: p.ex,
      ...(is?.fixed && { wear: p.name }),
      ...(!p.unique && {
        live: p.name,
        to: { tab: "market", view: "prices" } as const,
        show: p.name,
      }),
    });
  }
  for (const [name, is] of s.uniques ?? []) {
    if (seen.has(name)) continue;
    seen.add(name);
    out.push({
      id: `price:${name}`,
      kind: "Price",
      name,
      value: "",
      lines: [...is.says, "No price for it right now."],
      also: "unique",
      weight: 0.3,
      art: name,
      ...(is.fixed && { wear: name }),
    });
  }
  out.push(...(s.more ?? []).filter((h) => !seen.has(h.name)));
  // what they do is worth knowing when their price isn't known
  for (const name of CRAFT_ITEMS) {
    if (seen.has(name)) continue;
    seen.add(name);
    out.push({
      id: `craft:${name}`,
      kind: "Craft",
      name,
      value: "",
      lines: [whatDoes(name), "No price for it right now."].filter(Boolean),
      also: ALSO[name] ?? "",
      weight: 0.4,
      art: name,
      to: { tab: "character", view: "craft" },
    });
  }
  for (const m of s.mine) {
    out.push({
      id: `mine:${m.id}`,
      kind: "Yours",
      name: m.name,
      value: m.value,
      lines: [m.line],
      also: "",
      weight: 0.6,
      to: m.to,
      ...(m.show && { show: m.show }),
    });
  }
  for (const b of BOSSES) {
    const worst = b.attacks.filter((a) => a.worst);
    out.push({
      id: `boss:${b.id}`,
      kind: "Boss",
      name: b.name,
      value: b.types.join(", "),
      lines: [
        b.where,
        ...(b.note ? [b.note] : []),
        ...(worst.length ? worst : b.attacks)
          .slice(0, 4)
          .map((a) => `${a.name}: ${a.avoid}`),
      ],
      also: `boss ${b.group} ${b.where} ${b.attacks.map((a) => a.name).join(" ")}`,
      weight: 0.9,
      to: { tab: "farm", view: "bosses" },
      show: b.id,
    });
  }
  for (const f of s.farms) {
    out.push({
      id: `farm:${f.farm.id}`,
      kind: "Farm",
      name: f.farm.name,
      value: f.rate == null ? "" : `${f.rate} div/h`,
      lines: [
        f.blockers.length
          ? `Not yet: it needs ${f.blockers.join(" and ")}.`
          : "You can do this one now.",
        ...f.farm.steps.slice(0, 3),
        "The income is what strong players reported. Expect less.",
      ],
      also: `farm farming money ${f.farm.tablets}`,
      weight: f.blockers.length ? 0.5 : 0.8,
      to: { tab: "farm", view: "where" },
      show: f.farm.id,
    });
  }
  for (const p of PATHS) {
    out.push({
      id: `path:${p.id}`,
      kind: "Path",
      name: p.name,
      value: "",
      lines: [p.why, p.wait, ...p.choices.map((c) => `${c.ask} ${c.pick}`)],
      also: `path endgame atlas ${SAID[p.id] ?? ""}${p.where} ${p.choices.flatMap((c) => c.options.map((o) => o.n)).join(" ")}`,
      weight: 0.3,
      to: { tab: "farm", view: "paths" },
      show: p.id,
    });
  }
  for (const c of CHALLENGES) {
    out.push({
      id: `challenge:${c.id}`,
      kind: "Path",
      name: `${c.name}, league challenge`,
      value: "",
      lines: [`${c.what}.`, ...(c.tip ? [c.tip] : [])],
      also: `league challenges lordsworn ${c.parts.map((p) => p.text).join(" ")}`,
      weight: 0.2,
      to: { tab: "farm", view: "paths" },
      show: "challenges",
    });
  }
  for (const m of MASTERS) {
    out.push({
      id: `path:${m.id}`,
      kind: "Path",
      name: `${m.name}, Atlas Master`,
      value: "",
      lines: [m.gives, m.when, m.where, `First: ${m.steps[0].text}.`],
      also: `path endgame atlas master masters ${Object.keys(m.options).join(" ")}`,
      weight: 0.3,
      to: { tab: "farm", view: "paths" },
      show: m.id,
    });
  }
  for (const t of TYPES) {
    out.push({
      id: `tablet:${t.type}`,
      kind: "Tablet",
      name: `${t.type} Tablet`,
      value: "",
      lines: [`Adds ${t.adds}. ${t.use}`],
      also: "tablet precursor",
      weight: 0.5,
      art: `${t.type} Tablet`,
      to: { tab: "farm", view: "tablets" },
    });
  }
  for (const [name, use] of CHEAP_UNIQUES) {
    if (seen.has(name)) continue;
    out.push({
      id: `tablet:${name}`,
      kind: "Tablet",
      name,
      value: "",
      lines: [`${use}.`],
      also: "tablet unique",
      weight: 0.4,
      art: name,
      to: { tab: "farm", view: "tablets" },
    });
  }
  for (const c of CAMPAIGN) {
    const done = s.cfg.campaignDone.includes(c.id);
    out.push({
      id: `campaign:${c.id}`,
      kind: "Campaign",
      name: c.what,
      value: c.gives,
      lines: [
        `Act ${c.act}, ${c.where}.`,
        done ? "You have it." : "Not ticked off yet.",
      ],
      also: `campaign bonus act ${c.act} ${c.where} ${c.gives}`,
      weight: done ? 0.2 : 0.5,
      to: { tab: "xp" },
    });
  }
  for (const c of AFTER) {
    const done = s.cfg.campaignDone.includes(c.id);
    out.push({
      id: `campaign:${c.id}`,
      kind: "Campaign",
      name: c.what,
      value: c.gives,
      lines: [`${c.where}.`, done ? "You have it." : "Not ticked off yet."],
      also: `permanent bonus ${c.where} ${c.gives} boon free point`,
      weight: done ? 0.2 : 0.5,
      to: { tab: "xp" },
    });
  }
  for (const t of TERMS) {
    out.push({
      id: `word:${t.name}`,
      kind: "Word",
      name: t.name,
      value: "",
      lines: [t.says],
      also: t.also ?? "",
      weight: 0.7,
    });
  }
  for (const r of RULES) {
    out.push({
      id: `rule:${r.id}`,
      kind: "Word",
      name: r.name,
      value: "",
      lines: [r.says, r.so],
      also: `${r.also ?? ""} ${r.group}`,
      weight: 0.65,
      to: { tab: "character", view: "rules" },
      show: r.id,
    });
  }
  const pageHit = (
    p: { name: string; hint: string; to: Place; also?: string },
    where: string,
  ): Hit => ({
    id: `page:${p.name}`,
    kind: "Page",
    name: p.name,
    value: "",
    lines: [
      `${p.hint[0].toUpperCase()}${p.hint.slice(1)}.`,
      ...(where ? [`In the menu: ${where}.`] : []),
    ],
    also: `${where} ${p.hint} ${"view" in p.to ? p.to.view : p.to.tab} ${p.also ?? ""}`,
    weight: 0.8,
    to: p.to,
  });
  for (const a of AREAS)
    for (const g of a.groups)
      for (const p of g.pages) out.push(pageHit(p, pathOf(p.key)));
  for (const p of PARTS) out.push(pageHit(p, pathOf(keyOf(p.to))));
  return out;
}

const plain = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f'’]/g, "")
    .replace(/[^\p{L}\p{N}%+.]+/gu, " ")
    .trim();
const words = (s: string) => plain(s).split(" ").filter(Boolean);

interface Ready {
  hit: Hit;
  name: string;
  names: string[];
  also: string[];
  text: string;
}
export const prepare = (hits: Hit[]): Ready[] =>
  hits.map((hit) => ({
    hit,
    name: plain(hit.name),
    names: words(hit.name),
    also: words(hit.also),
    text: plain(hit.lines.join(" ")),
  }));

/** 0 = no match */
function score(r: Ready, tokens: string[], whole: string): number {
  let sum = 0;
  for (const t of tokens) {
    let best = 0;
    if (r.names.includes(t)) best = 10;
    else if (r.also.includes(t)) best = 9;
    else if (r.names.some((w) => w.startsWith(t))) best = 7;
    else if (t.length >= 3 && r.name.includes(t)) best = 4;
    else if (t.length >= 2 && r.also.some((w) => w.startsWith(t))) best = 4;
    else if (
      t.length >= 4 &&
      r.names.some(
        (w) =>
          near(t, w) || (w.length > t.length && near(t, w.slice(0, t.length))),
      )
    )
      best = 3;
    else if (t.length >= 4 && ` ${r.text}`.includes(` ${t}`)) best = 1.5;
    if (!best) return 0;
    sum += best;
  }
  sum /= tokens.length;
  if (r.name === whole) sum += 8;
  // a nickname, not one of many words about it
  else if (r.also.length < 4 && r.also.includes(whole)) sum += 6;
  else if (r.name.startsWith(whole)) sum += 3;
  // "chaos" means the orb before the long names that hold the word
  sum -= Math.min(2, Math.max(0, r.names.length - tokens.length) * 0.3);
  return sum + 2.5 * r.hit.weight;
}

export function search(ready: Ready[], query: string, most = 9): Hit[] {
  const tokens = words(query);
  if (!tokens.length) return [];
  const whole = tokens.join(" ");
  return ready
    .map((r) => ({ hit: r.hit, at: score(r, tokens, whole) }))
    .filter((x) => x.at > 0)
    .sort((a, b) => b.at - a.at || a.hit.name.length - b.hit.name.length)
    .slice(0, most)
    .map((x) => x.hit);
}

/** "My mana runs out": what helps is a page away. Names of things come first, unless
 * it is a sentence. */
export function helpFor(query: string): { hit: Hit; first: boolean } | null {
  const [it] = hear(query);
  if (!it) return null;
  return {
    hit: {
      id: "help",
      kind: "Help",
      name: nameOfTrouble(it.trouble, it.ailment),
      value: "what helps",
      lines: [
        "What to change in your skills, gems, gear and passive points, tried on your own build.",
      ],
      also: "",
      weight: 1,
      to: { tab: "character", view: "ask" },
      show: query.trim(),
    },
    first: words(query).length >= 3,
  };
}

/** "250 ex", "3.5 div in chaos", "12 annul": how many and of what */
export function amountOf(
  query: string,
): { amount: number; what: string; to?: string } | null {
  const m =
    /^\s*(\d+(?:[.,]\d+)?)\s*(?:x\s+|×\s*)?(\D.*?)(?:\s+(?:in|to)\s+(\S+))?\s*$/i.exec(
      query,
    );
  if (!m) return null;
  const amount = Number(m[1].replace(",", "."));
  return amount > 0 ? { amount, what: m[2], ...(m[3] && { to: m[3] }) } : null;
}

/** The sum for so many of a priced item, in every currency people use */
export function convert(
  asked: { amount: number; what: string; to?: string },
  ready: Ready[],
  exOf: (name: string) => number | null,
  num: (n: number) => string,
): Hit | null {
  const priced = ready.filter((r) => r.hit.kind === "Price");
  const [found] = search(priced, asked.what, 1);
  const each = found && exOf(found.art!);
  if (!each) return null;
  const total = asked.amount * each;
  const all = (
    [
      ["Divine Orb", "div"],
      ["Chaos Orb", "chaos"],
      ["Exalted Orb", "ex"],
    ] as const
  ).flatMap(([name, short]) => {
    const ex = name === "Exalted Orb" ? 1 : exOf(name);
    return ex && name !== found.art
      ? [{ name, short, text: `${num(total / ex)} ${short}`, n: total / ex }]
      : [];
  });
  if (!all.length) return null;
  const wish = asked.to && search(priced, asked.to, 1)[0]?.art;
  const first =
    all.find((c) => c.name === wish) ??
    // the biggest coin that still leaves a number above one
    all.find((c) => c.n >= 1) ??
    all.at(-1)!;
  return {
    id: "sum",
    kind: "Price",
    name: `${num(asked.amount)} × ${found.name}`,
    value: first.text,
    lines: [
      `The same as ${all.map((c) => c.text).join(", or ")}.`,
      "From poe.ninja averages. The exchange takes gold on top.",
    ],
    also: "",
    weight: 1,
    art: found.art,
    to: found.to,
    show: found.show,
  };
}
