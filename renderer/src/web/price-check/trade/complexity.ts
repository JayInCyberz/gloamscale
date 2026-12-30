// Since 2026-12-30 the trade site gives every search points and refuses the
// ones above a limit ("Query is too complex"). Without a login that is 50.
// GGG doesn't publish the points. These were measured by ExileWorth (MIT,
// github.com/wild-butterfly/ExileWorth, packages/trade-client complexity.ts).
const START = 10;
const NAMED = 5;
const GROUP = 10;
const STAT = 5;
/** once, for having any filter at all */
const FILTERS = 5;
const SECTION = 5;
const FILTER = 5;

export const USUAL_LIMIT = 50;

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;
interface Group {
  type: string;
  value?: { min?: number; max?: number };
  filters: Array<{ id: string; value?: Any }>;
}

const sectionsOf = (query: Any): Record<string, { filters: Any }> =>
  query.filters ?? {};

export function pointsOf(body: Any): number {
  const { query } = body;
  const sections = Object.values(sectionsOf(query));
  return (
    START +
    [query.name, query.type, query.term].filter(Boolean).length * NAMED +
    ((query.stats ?? []) as Group[]).reduce(
      (a, g) => a + GROUP + g.filters.length * STAT,
      0,
    ) +
    sections.reduce(
      (a, s) => a + SECTION + Object.keys(s.filters).length * FILTER,
      sections.length ? FILTERS : 0,
    )
  );
}

/** Without what is switched off or empty: that costs points and does nothing. */
function tidy(body: object): Any {
  // JSON also turns a number that isn't one into null
  const out = JSON.parse(JSON.stringify(body), (_, v) => v ?? undefined);
  const { query } = out;
  query.stats = (query.stats ?? [])
    .filter((g: Any) => !g.disabled)
    .map(({ disabled: _, ...g }: Any) => ({
      ...g,
      filters: g.filters
        .filter((f: Any) => !f.disabled)
        .map(({ disabled: _off, ...f }: Any) => f),
    }))
    .filter((g: Any) => g.filters.length);
  for (const [name, s] of Object.entries(sectionsOf(query))) {
    for (const [id, f] of Object.entries(s.filters ?? {})) {
      if (!f || !Object.keys(f).length) delete s.filters[id];
    }
    if (!Object.keys(s.filters ?? {}).length) delete query.filters[name];
  }
  return prune(out);
}
function prune(out: Any): Any {
  if (!Object.keys(sectionsOf(out.query)).length) delete out.query.filters;
  if (!out.query.stats?.length) delete out.query.stats;
  return out;
}

/** Said by the rest of the search already, or checked on the answers instead. */
const SPARE: Array<[section: string, id: string, when?: (q: Any) => boolean]> =
  [
    ["type_filters", "rarity", (q) => q.name && rarityOf(q) === "unique"],
    ["type_filters", "category", (q) => Boolean(q.type)],
    ["map_filters", "map_tier", (q) => /\(Tier \d+\)/.test(nameOf(q.type))],
    ["trade_filters", "collapse"],
    ["misc_filters", "mirrored", off],
    ["misc_filters", "sanctified", off],
    ["misc_filters", "fractured_item", off],
    ["misc_filters", "twice_corrupted", off],
    ["misc_filters", "corrupted", off],
    // cheapest first anyway, so what is too dear comes last
    ["trade_filters", "price"],
    ["type_filters", "rarity", (q) => rarityOf(q) === "nonunique"],
    ["req_filters", "str"],
    ["req_filters", "dex"],
    ["req_filters", "int"],
    ["req_filters", "lvl"],
    ["equipment_filters", "rune_sockets"],
    ["type_filters", "quality"],
  ];
const nameOf = (t?: string | { option: string }) =>
  typeof t === "string" ? t : (t?.option ?? "");
const rarityOf = (q: Any) => q.filters?.type_filters?.filters.rarity?.option;
function off(q: Any, id = "") {
  const f = q.filters?.misc_filters?.filters[id];
  return String(f?.option) === "false";
}

/** What makes the item what it is stays to the last. */
const DAMAGE = new Set(["dps", "pdps", "edps"]);

export interface Fitted<T> {
  body: T;
  /** ids of what was left out, by the site's own names */
  left: string[];
}

/** The same search with the least useful parts left out until it fits. */
export function fitSearch<T extends object>(
  full: T,
  limit = USUAL_LIMIT,
): Fitted<T> {
  const body = tidy(full);
  const { query } = body;
  const left: string[] = [];
  const over = () => pointsOf(body) > limit;
  const drop = (section: string, id: string) => {
    const s = query.filters?.[section];
    if (!s || !(id in s.filters)) return;
    delete s.filters[id];
    if (!Object.keys(s.filters).length) delete query.filters[section];
    left.push(id);
  };

  for (const [section, id, when] of SPARE) {
    if (!over()) break;
    if (!when || (when === off ? off(query, id) : when(query))) {
      drop(section, id);
    }
  }
  if (over()) {
    const not = ((query.stats ?? []) as Group[]).filter(
      (g) => g.type === "not",
    );
    left.push(...not.flatMap((g) => g.filters.map((f) => f.id)));
    query.stats = (query.stats ?? []).filter((g: Group) => g.type !== "not");
  }
  prune(body);
  if (over() && query.name && query.type) delete query.type;

  if (over() && query.stats) {
    const wanted = joined(query.stats);
    const rest = { ...query.filters };
    const boxes = Object.keys(rest.equipment_filters?.filters ?? {});
    const isWeapon = boxes.some((id) => DAMAGE.has(id));
    // how many stats and how many of the item's own numbers fit together
    let best: { stats: number; boxes: number; kind: boolean } | null = null;
    let most = -1;
    const apply = (stats: number, n: number, kind: boolean) => {
      const group = shortened(wanted, stats);
      query.stats = group ? [group] : [];
      query.filters = { ...rest };
      if (!n) delete query.filters.equipment_filters;
      else {
        query.filters.equipment_filters = {
          filters: Object.fromEntries(
            boxes
              .slice(0, n)
              .map((id) => [id, rest.equipment_filters.filters[id]]),
          ),
        };
      }
      if (!kind) {
        const { category: _, ...others } = rest.type_filters.filters;
        if (Object.keys(others).length) {
          query.filters.type_filters = { filters: others };
        } else delete query.filters.type_filters;
      }
      prune(body);
    };
    // three mods without the kind say more than one mod with it, and the kind
    // can be read off the answers
    const kinds = rest.type_filters?.filters.category ? [true, false] : [true];
    for (const kind of kinds) {
      for (let s = 0; s <= wanted.filters.length; s++) {
        for (let n = 0; n <= boxes.length; n++) {
          apply(s, n, kind);
          if (over()) continue;
          // the first of each says most
          const sum = (k: number, first: number) =>
            k ? first + (k - 1) * first * 0.6 : 0;
          const worth = sum(s, 10) + sum(n, isWeapon ? 14 : 6) + (kind ? 8 : 0);
          if (worth > most) {
            most = worth;
            best = { stats: s, boxes: n, kind };
          }
        }
      }
    }
    best ??= { stats: 0, boxes: 0, kind: true };
    apply(best.stats, best.boxes, best.kind);
    if (!best.kind) left.push("category");
    left.push(
      ...wanted.filters.slice(best.stats).map((f) => f.id),
      ...boxes.slice(best.boxes),
    );
  }
  // hardly ever needed: whatever is not the kind of item itself
  for (const [section, s] of Object.entries({ ...sectionsOf(query) })) {
    for (const id of Object.keys(s.filters).reverse()) {
      if (!over()) break;
      if (!["category", "indexed", "map_tier", "gem_level"].includes(id)) {
        drop(section, id);
      }
    }
  }
  return { body: prune(body) as T, left };
}

/** Several groups cost 10 each. As one: "at least so many of these". */
function joined(groups: Group[]): Group & { and: number; need: number } {
  const seen = new Set<string>();
  const fresh = (g: Group) =>
    g.filters.filter((f) => !seen.has(f.id) && Boolean(seen.add(f.id)));
  const and = groups.filter((g) => g.type === "and").flatMap(fresh);
  let need = 0;
  const some = groups
    .filter((g) => g.type !== "and")
    .flatMap((g) => {
      const own = fresh(g);
      const min = g.value?.min ?? 1;
      // groups that share stats are met by the same ones
      need = own.length === g.filters.length ? need + min : Math.max(need, min);
      return own;
    });
  return { type: "count", and: and.length, need, filters: [...and, ...some] };
}
function shortened(
  g: Group & { and: number; need: number },
  n: number,
): Group | null {
  if (!n) return null;
  const filters = g.filters.slice(0, n);
  const and = Math.min(n, g.and);
  const min = and + Math.min(g.need, n - and);
  return min >= n
    ? { type: "and", filters }
    : { type: "count", value: { min: Math.max(1, min) }, filters };
}

// ---- what the search could not ask for is checked on what came back
interface Raw {
  item: {
    baseType?: string;
    rarity?: string;
    frameType?: number;
    corrupted?: boolean;
    duplicated?: boolean;
    sanctified?: boolean;
    requirements?: Array<{ name: string; values: Array<[string, number]> }>;
  };
  listing: {
    indexed: string;
    price?: { amount: number; currency: string };
  };
}
/** Whether a listing also has what was left out of the search */
export function checkFor(
  full: object,
  left: string[],
  toEx: (amount: number, currency: string) => number | null,
  /** the site's name for the kind of a base, if known */
  kindOf: (base: string) => string | undefined = () => undefined,
): (r: Raw) => boolean {
  const { query } = tidy(full);
  const box = (section: string, id: string) =>
    left.includes(id) ? query.filters?.[section]?.filters[id] : undefined;
  const tests: Array<(r: Raw) => boolean> = [];
  if (box("type_filters", "rarity")?.option === "nonunique") {
    tests.push(
      ({ item }) =>
        item.rarity !== "Unique" &&
        item.frameType !== 3 &&
        item.frameType !== 14,
    );
  }
  const category = box("type_filters", "category")?.option;
  if (category && !query.type) {
    tests.push(({ item }) => {
      const kind = kindOf(item.baseType ?? "");
      return !kind || kind === category;
    });
  }
  for (const [id, key] of [
    ["corrupted", "corrupted"],
    ["mirrored", "duplicated"],
    ["sanctified", "sanctified"],
  ] as const) {
    if (String(box("misc_filters", id)?.option) === "false") {
      tests.push(({ item }) => !item[key]);
    }
  }
  const max = box("trade_filters", "price")?.max;
  if (max != null) {
    tests.push(({ listing: { price } }) => {
      const ex = price && toEx(price.amount, price.currency);
      return ex == null || ex <= max;
    });
  }
  for (const [id, name] of [
    ["lvl", /Level/],
    ["str", /Str/],
    ["dex", /Dex/],
    ["int", /Int/],
  ] as const) {
    const most = box("req_filters", id)?.max;
    if (most == null) continue;
    tests.push(({ item }) => {
      const need = item.requirements?.find((r) => name.test(r.name));
      return !need || !(parseInt(need.values[0]?.[0]) > most);
    });
  }
  return (r) => tests.every((t) => t(r));
}

/** What was left out and could not be checked afterwards, worth telling */
export const QUIET = new Set([
  "rarity",
  "category",
  "map_tier",
  "collapse",
  "mirrored",
  "sanctified",
  "fractured_item",
  "twice_corrupted",
  "corrupted",
  "price",
  "str",
  "dex",
  "int",
  "lvl",
]);
