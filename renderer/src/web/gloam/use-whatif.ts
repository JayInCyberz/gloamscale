// The pieces you can try on, and the ones you picked. Nothing here is saved and
// nothing touches your real gear.
import { computed, shallowRef } from "vue";
import { createGlobalState } from "@vueuse/core";
import { ItemRarity, parseClipboard, type ParsedItem } from "@/parser";
import { WEAPON_ONE_HANDED } from "@/parser/meta";
import { AppConfig } from "@/web/Config";
import { nameOf, resOf, slotsFor, wornFrom } from "./build";
import { checked } from "./checked";
import { ELEMENTS, WornItem } from "./config";
import type { Piece } from "./gear-plan";
import { uniqueNamed, uniqueNames } from "./pieces";
import { withHeadings } from "./pob";
import { uniqueLink } from "./trade-link";
import { textsFor } from "./unique-fit";
import { useLeagues } from "@/web/background/Leagues";
import { useBargains } from "./use-bargains";
import { useGearPlan } from "./use-gear-plan";
import { useOffers } from "./use-offers";
import { num, useMoney } from "./useMoney";
import { lacksOf } from "./full-damage";
import { sayLack } from "./lacks";
import { DROPS, inShort, Swaps, whatIf } from "./whatif";

export interface Candidate {
  id: string;
  name: string;
  base: string;
  lines: string[];
  price: string;
  /** in exalted, null when no price is known */
  ex: number | null;
  link?: string;
  from: string;
  slots: string[];
  worn: WornItem;
}
interface Put {
  slot: string;
  /** null: left empty */
  piece: Candidate | null;
}
/** takes the slot's piece off and puts nothing in */
export const NOTHING = "nothing";

export const SLOTS = [
  "Set I main hand",
  "Set I off hand",
  "Set II main hand",
  "Set II off hand",
  "Helmet",
  "Body armour",
  "Gloves",
  "Boots",
  "Amulet",
  "Left ring",
  "Right ring",
  "Belt",
];

const linesOf = (w: WornItem) => w.mods.map((m) => m.text);

function fromPiece(p: Piece): WornItem {
  return {
    slot: "",
    name: p.name,
    mods: p.mods,
    base: p.base,
    text: p.text,
    runes: Object.fromEntries(
      ELEMENTS.map((el) => [el, (p.res[el] ?? 0) - resOf(p.mods, el)]),
    ),
  };
}

export const useWhatIf = createGlobalState(() => {
  const { found, steps, me } = useOffers();
  const { pieces } = useGearPlan();
  const { finds } = useBargains();
  const { toEx, uniqueEx, fmtEx } = useMoney();
  const leagues = useLeagues();
  const cfg = computed(() => AppConfig().gloam);

  /** what you pasted or sent here from the item sheet */
  const mine = shallowRef<Candidate[]>([]);
  const picked = shallowRef<Record<string, string>>({});
  /** you put the same runes into the new pieces */
  const rerune = shallowRef(true);
  let count = 0;

  const ofItem = (
    item: ParsedItem,
    about: Pick<Candidate, "id" | "from"> & Partial<Candidate>,
  ): Candidate => {
    const worn = wornFrom(item, "");
    return {
      name: nameOf(item),
      base: item.info.name,
      lines: linesOf(worn),
      price: "",
      ex: null,
      slots: slotsFor(item, cfg.value),
      worn,
      ...about,
    };
  };

  const all = computed((): Candidate[] => {
    const list: Candidate[] = [
      ...mine.value,
      ...finds.value.map((f) =>
        ofItem(f.item, {
          id: f.id,
          from: "bargains",
          name: f.name,
          lines: f.lines,
          price: f.price,
          ex: f.ask,
          link: f.link,
        }),
      ),
      ...steps.value.flatMap((s) =>
        (found[s.id]?.result?.offers ?? []).map((o) =>
          ofItem(o.item, {
            id: o.id,
            from: "offers",
            name: o.name,
            lines: o.mods,
            price: `${num(o.priceAmount)} ${o.priceCurrency}`,
            ex: toEx(o.priceAmount, o.priceCurrency),
            link: found[s.id].result!.link,
          }),
        ),
      ),
      ...Object.entries(pieces.value).flatMap(([slot, ps]) =>
        ps.map((p) => ({
          id: p.id,
          name: p.name,
          base: p.base,
          lines: p.lines,
          price: p.price,
          ex: p.ex,
          link: p.link,
          from: "gear plan",
          slots: /ring$/.test(slot) ? ["Left ring", "Right ring"] : [slot],
          worn: fromPiece(p),
        })),
      ),
      ...checked.value
        .filter((c) => !c.item.isUnidentified)
        .map((c) => ofItem(c.item, { id: `c-${c.key}`, from: "checked" })),
    ];
    // the same listing can turn up in more than one search
    const seen = new Set<string>();
    return list.filter((c) => {
      if (!c.slots.length || seen.has(c.id)) return false;
      seen.add(c.id);
      return true;
    });
  });
  const byId = computed(() => new Map(all.value.map((c) => [c.id, c])));
  const choices = (slot: string) =>
    all.value.filter((c) => c.slots.includes(slot));

  const chosen = computed(() =>
    Object.entries(picked.value).flatMap(([slot, id]): Put[] => {
      const c = byId.value.get(id);
      return c
        ? [{ slot, piece: c }]
        : id === NOTHING
          ? [{ slot, piece: null }]
          : [];
    }),
  );
  const result = computed(() => {
    if (!chosen.value.length) return null;
    const swaps: Swaps = Object.fromEntries(
      chosen.value.map(({ slot, piece }) => [slot, piece?.worn ?? null]),
    );
    const r = whatIf(me.value, swaps, rerune.value);
    const sure = chosen.value.some((c) => c.piece && !c.piece.worn.text)
      ? undefined
      : lacksOf(
          cfg.value,
          chosen.value.map(({ slot, piece }) => ({
            slot,
            text: piece?.worn.text ?? null,
          })),
        );
    const names = chosen.value.flatMap((c) => (c.piece ? [c.piece.name] : []));
    const said = sure
      ? [
          ...sure.map((l) => sayLack(l, names)),
          ...r.warnings.filter((w) => !w.includes(DROPS)),
        ]
      : r.warnings;
    return {
      ...r,
      warnings: [...hands.value, ...said],
      short: inShort(r),
    };
  });
  const hands = computed(() =>
    chosen.value.flatMap(({ slot, piece }) => {
      const kind = piece?.worn.category;
      if (!kind || !piece.worn.damage || !slot.endsWith("main hand")) return [];
      if ((WEAPON_ONE_HANDED as Set<string>).has(kind)) return [];
      const off = slot.replace("main", "off");
      const filled =
        off in picked.value
          ? picked.value[off] !== NOTHING
          : cfg.value.worn.some((w) => w.slot === off);
      return filled
        ? [
            `${piece.name} takes both hands. Set "${off}" to Nothing, unless it is a quiver.`,
          ]
        : [];
    }),
  );
  /** what it all costs, and how many of them have no price here */
  const cost = computed(() => {
    const ids = new Map(
      chosen.value.flatMap(({ piece }) => (piece ? [[piece.id, piece]] : [])),
    );
    const list = [...ids.values()];
    return {
      ex: list.reduce((a, p) => a + (p.ex ?? 0), 0),
      unpriced: list.filter((p) => p.ex == null).length,
    };
  });

  function pick(slot: string, id: string) {
    const next = { ...picked.value };
    // one item can't be on two fingers
    if (id !== NOTHING) {
      for (const s in next) if (next[s] === id) delete next[s];
    }
    if (id) next[slot] = id;
    else delete next[slot];
    picked.value = next;
  }
  /** Puts an item where your weakest piece of its kind is; says what went wrong */
  function tryOn(
    text: string,
    ex: number | null = null,
    price = "",
    link?: string,
  ): string {
    const parsed = text.trim() ? parseClipboard(withHeadings(text)) : null;
    if (!parsed?.isOk()) {
      return "That is no item text. Hover the item in the game, press Ctrl + C, and paste it here.";
    }
    const item = parsed.value;
    if (item.isUnidentified)
      return "It is unidentified, so its stats aren't known.";
    if (!item.newMods.length && item.rarity !== ItemRarity.Normal) {
      return "Its stats could not be read. Copy it again with Ctrl + Alt + C.";
    }
    const c = ofItem(item, {
      id: `m${++count}`,
      from: "yours",
      ex,
      price,
      link,
    });
    if (!c.slots.length) {
      return item.rarity === ItemRarity.Unique && !item.category
        ? "This kind of item can't be tried on."
        : "Your character has no place for this kind of item.";
    }
    mine.value = [c, ...mine.value].slice(0, 20);
    const free = c.slots.filter((s) => !(s in picked.value));
    const gain = (slot: string) => {
      const r = whatIf(me.value, { [slot]: c.worn }, rerune.value);
      return (r.damage ?? 0) + (r.damage2 ?? 0) / 4 + (r.survival ?? 0);
    };
    const [best] = (free.length ? free : c.slots).sort(
      (a, b) => gain(b) - gain(a),
    );
    pick(best, c.id);
    return "";
  }
  /** the same for a unique you only know by name, with middle rolls */
  function tryUnique(name: string): string {
    const typed = name.trim().toLowerCase();
    const u = uniqueNamed(
      uniqueNames().find((n) => n.toLowerCase() === typed) ?? "",
    );
    if (!u) return "No unique has that name. Pick one from the list.";
    if (u.varies)
      return "Its stats differ from one to the next. Find one and paste it here.";
    const text = textsFor(u);
    if (!text) return "Its stats aren't known.";
    const ex = uniqueEx(u.name, u.base);
    const link = uniqueLink(u.name, leagues.selectedId.value, u.base);
    const wrong = tryOn(text, ex, ex ? `about ${fmtEx(ex)}` : "", link);
    return !wrong && u.level > cfg.value.level
      ? `It is tried on, but you need level ${u.level} to wear it.`
      : wrong;
  }
  const clear = () => {
    picked.value = {};
  };

  return {
    picked,
    rerune,
    choices,
    chosen,
    result,
    cost,
    pick,
    tryOn,
    tryUnique,
    clear,
    offered: all,
  };
});
