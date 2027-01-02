// What your searches found so far, for every slot, by what a coin of it buys.
import { whole } from "./words";
import { computed, shallowReactive, shallowRef, watch } from "vue";
import { createGlobalState } from "@vueuse/core";
import { AppConfig, saveConfig } from "../Config";
import { anoints, loadAnoints, pickAnoints, rankAnoints } from "./anoint";
import { Bid, gainOf, sayGain, pickOne, rankBids, survivalOf } from "./gains";
import { PER_PIECE, rankCatalysts, rankRefined } from "./catalysts";
import {
  isBound,
  outIsBlind,
  PLAIN,
  guessRunes,
  RUNE_SLOTS,
  rankRunes,
  sayBuy,
} from "./rune-swaps";
import { helpOf } from "./buff-fit";
import { specialBases } from "./fair-weapon";
import {
  attributesOf,
  lacksOf,
  lacksWith,
  meOf,
  runesOn,
  skillOf,
  togetherOf,
} from "./full-damage";
import type { EngineChange } from "@ipc/engine";
import { bundleFor, fewOf } from "./together";
import { uniqueLink } from "./trade-link";
import { useLeagues } from "@/web/background/Leagues";
import { ownName, sayLack } from "./lacks";
import { FULL, PRISM, rankQuality } from "./gem-quality";
import { textOf } from "./gems";
import { loadLevels } from "./gem-levels";
import { nextSupport } from "./support-next";
import { PLUS } from "./goals";
import { rankSure } from "./sure";
import { rankForge, sayCosts, sayForm } from "./forge";
import { loadPieceData } from "./pieces";
import { rankUniques, uniqueIn } from "./unique-fit";
import { wornText } from "./open-item";
import type { ShopResult } from "./shop";
import { stepSurvival } from "./step-gains";
import { costOf, HANDS, inText, suggest } from "./suggest";
import { aOrAn } from "./words";
import { useCraft } from "./use-craft";
import { useCraftTries } from "./use-craft-tries";
import { useGearPlan } from "./use-gear-plan";
import { num, useMoney } from "./useMoney";

export interface Found {
  busy: boolean;
  error?: string;
  result?: ShopResult;
}

export const useOffers = createGlobalState(() => {
  const { toEx, itemEx, uniqueEx, fmtEx } = useMoney();
  const { pieces } = useGearPlan();
  const leagues = useLeagues();
  /** offers by step */
  const found = shallowReactive<Record<string, Found>>({});
  const cfg = computed(() => AppConfig().gloam);
  // one of the steps reads the crafting tables, so it comes when they are in
  const { ready } = useCraft();
  loadLevels();
  const steps = computed(() => {
    void ready.value;
    return suggest(
      cfg.value,
      itemEx,
      attributesOf(cfg.value),
      helpOf(cfg.value),
    );
  });
  // the loot filter lights these up too; kept, so it stays the same after a start
  watch(
    () => specialBases(cfg.value, HANDS)?.join("|"),
    (now) => {
      const { loot, charId } = cfg.value;
      const was = loot.special?.char === charId ? loot.special.bases : [];
      if (now === undefined || now === was.join("|")) return;
      loot.special = now ? { char: charId, bases: now.split("|") } : undefined;
      saveConfig();
    },
    { immediate: true },
  );
  const me = computed(() => meOf(cfg.value));
  const lives = computed(() => stepSurvival(steps.value, me.value));

  const lackOf = (slot: string, text = "") =>
    ((text && lacksWith(cfg.value, slot, text)) || [])
      .map((l) => sayLack(l, ownName(text)))
      .join(" ");
  /** put on with the runes of the piece it replaces */
  const wear = (slot: string, text = ""): EngineChange | undefined =>
    text ? ["wear", { slot, text, runes: true }] : undefined;
  const market = computed((): Bid[] => [
    ...steps.value.flatMap((s) =>
      (found[s.id]?.result?.offers ?? []).flatMap((o) => {
        const ex = toEx(o.priceAmount, o.priceCurrency);
        return ex == null || !s.want
          ? []
          : [
              {
                id: o.id,
                slot: s.want.slot,
                name: o.name,
                price: `${num(o.priceAmount)} ${o.priceCurrency}`,
                ex,
                gain: o.brings,
                link: found[s.id].result!.link,
                about: o.mods.join(", "),
                put: wear(s.want.slot, o.item.rawText),
                lack: lackOf(s.want.slot, o.item.rawText),
              },
            ];
      }),
    ),
    ...Object.entries(pieces.value).flatMap(([slot, list]) =>
      list.map((p) => ({
        id: p.id,
        slot,
        name: p.name,
        price: p.price,
        ex: p.ex,
        gain: gainOf(me.value, slot, p.mods, null, p.text),
        link: p.link,
        about: p.lines.join(", "),
        put: wear(slot, p.text),
        lack: lackOf(slot, p.text),
      })),
    ),
  ]);
  const runes = computed((): Bid[] =>
    steps.value.flatMap((s) => {
      // the orb for its socket is part of the price
      const ex = costOf({ ...s, count: 1 }, itemEx);
      const gem = s.id.startsWith("gem-");
      const damage = gem || s.id.startsWith("rune-") ? (s.more ?? null) : null;
      if (!ex || (!s.gains.length && !damage)) return [];
      // named for a piece of yours already, with all it does
      if (
        !cfg.value.character?.code &&
        swaps.value.slots.some((x) => pickOne(x.tries)?.rune === s.buy)
      )
        return [];
      const n = s.count ?? 1;
      const survival = s.gains.length
        ? survivalOf(me.value, {
            res: Object.fromEntries(
              s.gains.map((g) => [g.el, (g.to - g.from) / n]),
            ),
          })
        : null;
      // "rune-Boots-0"
      const slot = s.id.split("-")[1] ?? "";
      const level = Number(s.buy!.match(/Level (\d+)/)?.[1]);
      const its = gem ? skillOf(cfg.value, s.id.slice(4)) : null;
      const put: EngineChange | undefined = !gem
        ? ["rune", { slot, rune: s.buy!, more: Boolean(s.also) }]
        : its && level
          ? ["socket", { group: its.group, on: s.id.slice(4), level }]
          : undefined;
      return [
        {
          id: s.id,
          slot: gem ? `${s.id.slice(4)} gem` : `${slot} rune`,
          name: s.buy!,
          price: fmtEx(ex),
          ex,
          gain: { damage, survival, whole: damage != null },
          about: s.also ? `with ${aOrAn(s.also)} for the socket` : "",
          put,
          ...(!gem && { copies: n }),
        },
      ];
    }),
  );
  // ---- other runes in what you wear, and the point on your amulet
  const trying = shallowRef(false);
  const swaps = computed(() =>
    !cfg.value.character?.code
      ? { slots: guessRunes(cfg.value, itemEx), left: 0 }
      : trying.value
        ? rankRunes(cfg.value, itemEx)
        : { slots: [], left: 0 },
  );
  const points = computed(() => {
    const worn = cfg.value.worn.find((w) => w.slot === "Amulet");
    return trying.value && worn && !worn.corrupted && anoints.value.length
      ? rankAnoints(cfg.value, itemEx, cfg.value.budgetEx || 1)
      : null;
  });
  const quality = computed(() =>
    trying.value || !cfg.value.character?.code
      ? rankCatalysts(cfg.value, itemEx, cfg.value.budgetEx || 1)
      : { slots: [], left: 0 },
  );
  const refined = computed(() =>
    trying.value
      ? rankRefined(cfg.value, itemEx, cfg.value.budgetEx || 1)
      : { slots: [], left: 0 },
  );
  const prisms = computed(() =>
    trying.value || !cfg.value.character?.code
      ? rankQuality(cfg.value, itemEx)
      : { rows: [], left: 0 },
  );
  const support = computed(() =>
    trying.value
      ? nextSupport(cfg.value, itemEx, cfg.value.budgetEx || 1)
      : { left: 0 },
  );
  /** what each piece says, for trying it without one of its mods */
  const texts = shallowRef<Record<string, string>>({});
  watch(
    [trying, () => cfg.value.worn, () => cfg.value.character?.code],
    async () => {
      if (!trying.value && cfg.value.character?.code) return;
      const read = await Promise.all(
        cfg.value.worn.map(async (w) => [
          w.slot,
          await wornText(cfg.value, w.slot).catch(() => null),
        ]),
      );
      texts.value = Object.fromEntries(read.filter(([, t]) => t));
    },
    { immediate: true },
  );
  const sure = computed(() =>
    // without a build code it is worked out at once, so no press is needed
    (trying.value || !cfg.value.character?.code) && ready.value
      ? rankSure(cfg.value, texts.value, itemEx, cfg.value.budgetEx || 1)
      : { rows: [], left: 0 },
  );
  const forges = computed(() =>
    trying.value && cfg.value.character?.code
      ? rankForge(cfg.value, texts.value, itemEx, cfg.value.budgetEx || 1)
      : { rows: [], left: 0 },
  );
  const crafts = useCraftTries();
  const listed = shallowRef(false);
  loadPieceData()
    .then(() => (listed.value = true))
    .catch((e) => console.warn("No list of uniques", e));
  const uniques = computed(() =>
    (trying.value || !cfg.value.character?.code) && listed.value && ready.value
      ? rankUniques(cfg.value, uniqueEx, cfg.value.budgetEx || 1, itemEx)
      : { rows: [], left: 0, unseen: [] },
  );
  const left = computed(
    () =>
      uniques.value.left +
      swaps.value.left +
      (points.value?.left ?? 0) +
      quality.value.left +
      refined.value.left +
      prisms.value.left +
      support.value.left +
      sure.value.left +
      forges.value.left +
      (trying.value ? crafts.left.value : 0),
  );
  const small = computed((): Bid[] => {
    if (left.value) return [];
    const best = pickOne(
      pickAnoints(points.value?.rows ?? [], "both").flatMap((r) =>
        r.ex == null ? [] : [{ ...r, ex: r.ex }],
      ),
    );
    return [
      ...swaps.value.slots.flatMap((s): Bid[] => {
        const r = pickOne(s.tries);
        if (!r || outIsBlind(s)) return [];
        return [
          {
            // most of the others can be worn once
            id: PLAIN.test(r.rune) ? `swap-${s.slot}` : r.rune,
            slot: `${s.slot} rune`,
            name: r.buy?.join(" + ") ?? r.rune,
            item: r.rune,
            price: fmtEx(r.ex),
            ex: r.ex,
            gain: r.gain,
            put: [
              "rune",
              { slot: s.slot, rune: r.rune, at: r.lifts?.at ?? s.at },
            ],
            about: `${r.buy ? `Makes a ${r.rune}: ${sayBuy(r)}. ` : ""}${r.does}, ${r.lifts ? "where the smaller one is" : s.out ? `in place of ${s.out.rune} (${s.out.does})` : "in the empty socket"}${isBound(r.rune) ? ". It stays in for good" : ""}`,
          },
        ];
      }),
      ...quality.value.slots.flatMap((s): Bid[] => {
        const r = pickOne(
          s.rows.flatMap((r) => (r.ex == null ? [] : [{ ...r, ex: r.ex }])),
        );
        return r
          ? [
              {
                id: `quality-${s.slot}`,
                slot: `Quality on your ${s.slot.toLowerCase()}`,
                name: `${PER_PIECE} × ${r.name}`,
                item: r.name,
                price: fmtEx(r.ex),
                ex: r.ex,
                gain: r.gain,
                put: [
                  "catalyse",
                  { slot: s.slot, name: r.name.replace(/ Catalyst$/, "") },
                ],
                about: `They make its ${r.kind} mods 20% stronger.`,
              },
            ]
          : [];
      }),
      ...refined.value.slots.flatMap((s): Bid[] => {
        const r = pickOne(
          s.rows.flatMap((r) => (r.ex == null ? [] : [{ ...r, ex: r.ex }])),
        );
        return r
          ? [
              {
                id: `quality-${s.node}`,
                slot: `Quality on ${s.worn}`,
                name: `${PER_PIECE} × ${r.name}`,
                item: r.name,
                price: fmtEx(r.ex),
                ex: r.ex,
                gain: r.gain,
                put: [
                  "catalyse",
                  {
                    slot: s.slot,
                    name: r.name.replace(/^Refined | Catalyst$/g, ""),
                  },
                ],
                about: `They make the ${r.kind} mods of this jewel (${s.base}) 20% stronger.`,
              },
            ]
          : [];
      }),
      ...[support.value.best].flatMap((r): Bid[] =>
        r
          ? [
              {
                id: `support-${r.name}`,
                slot: `${r.name} on ${r.skill}`,
                item: r.buy,
                name: [r.buy, ...(r.orb ? [r.orb] : [])].join(PLUS),
                price: fmtEx(r.ex),
                ex: r.ex,
                gain: r.gain,
                put: ["socket", { group: r.group, on: r.name, off: r.off }],
                about: [
                  `A support${r.off ? ` in place of ${r.off}` : ""}.${r.orb ? " The orb opens a socket for it; you don't need it when one is free." : ""}`,
                  r.guide ? "The build you follow has it there." : "",
                  textOf(r.name),
                  r.other
                    ? `Keep ${r.off} if you have it for more than damage.`
                    : "",
                ]
                  .filter(Boolean)
                  .join(" "),
              },
            ]
          : [],
      ),
      ...prisms.value.rows.flatMap((r): Bid[] =>
        r.ex != null && r.main && r.ex <= (cfg.value.budgetEx || 1)
          ? [
              {
                id: `prism-${r.name}`,
                slot: `Quality on ${r.name}`,
                item: PRISM,
                name: r.prisms > 1 ? `${r.prisms} × ${PRISM}` : PRISM,
                price: fmtEx(r.ex),
                ex: r.ex,
                gain: { damage: r.main, survival: null, whole: true },
                put: ["socket", { ...r.at, on: r.name, quality: FULL }],
                about: `${r.prisms > 1 ? "They take" : "It takes"} it to 20%, at 5% each: ${r.adds.join(", ")}.${r.has == null ? " The app hasn't read this gem, so look at what it has first." : ""}`,
              },
            ]
          : [],
      ),
      ...uniques.value.rows.map((r) => ({
        id: `unique-${r.name}`,
        slot: r.slot,
        name: r.forge ? `${r.name}, remade with ${sayCosts(r.forge)}` : r.name,
        item: r.name,
        price: `about ${fmtEx(r.ex)}`,
        ex: r.ex,
        gain: r.gain,
        about: `${r.forge ? `Buy it, then remake it at the Verisium Anvil: ${sayForm(r.forge)}. The price counts the Crest and the Verisium. ` : ""}Unique ${r.base}, tried with middle rolls: ${r.lines.join(", ")}.${r.gain.whole ? "" : " Only its resistances, life, armour, evasion, shield, damage, speed and crit are counted."}`,
        lack: lackOf(r.slot, r.text),
        put: wear(r.slot, r.text),
        link: uniqueLink(r.name, leagues.selectedId.value, r.base),
      })),
      ...(trying.value ? crafts.rows.value : [])
        .filter((r) => r.ex <= (cfg.value.budgetEx || 1))
        .map((r) => ({
          id: `craft-${r.slot}`,
          slot: r.slot,
          name: `Craft ${aOrAn(r.base)}`,
          price: `about ${fmtEx(r.ex)}`,
          ex: r.ex,
          gain: r.gain,
          about:
            "The average of the crafts that work; the price is what it takes until one does, so it can be less or a lot more.",
          craft: r.base,
          put: wear(r.slot, r.text),
        })),
      // one for each piece: a second would take the first one's place
      ...cfg.value.worn.flatMap((w): Bid[] => {
        const r = pickOne(sure.value.rows.filter((x) => x.slot === w.slot));
        return r
          ? [
              {
                id: `sure-${w.slot}`,
                slot: `Mod on your ${inText(w.slot)}`,
                name: r.name,
                price: fmtEx(r.ex),
                ex: r.ex,
                gain: r.gain,
                on: w.slot,
                put: wear(w.slot, r.text),
                about: `${r.lines.join(", ")}, every time. One of its ${r.of} mods goes at random, and that is counted. The worst to lose is ${r.worst.mod}: ${sayGain(r.worst.gain)} then. It can't be undone.`,
              },
            ]
          : [];
      }),
      ...forges.value.rows.map((r): Bid => ({
        id: `forge-${r.slot}`,
        slot: `Runeforge your ${inText(r.slot)}`,
        name: r.name,
        price: `about ${fmtEx(r.ex)}`,
        ex: r.ex,
        gain: r.gain,
        on: r.slot,
        put: wear(r.slot, r.text),
        about: `At the Verisium Anvil ${r.about}. It can't be undone, and not done after a Vaal Orb.`,
      })),
      ...(best
        ? [
            <Bid>{
              id: "amulet-point",
              slot: "Point on your amulet",
              name: best.name,
              price: fmtEx(best.ex),
              ex: best.ex,
              gain: best.gain,
              put: ["instil", best.name],
              about: `${whole(best.stats).join(", ")}. Take ${best.liquids.join(", then ")}.`,
            },
          ]
        : []),
    ];
  });
  function trySmall() {
    trying.value = true;
    crafts.start();
    loadAnoints().catch((e) => console.warn("No list of amulet points", e));
  }

  const offers = computed(() => market.value.length);
  const bids = computed(() =>
    rankBids([...market.value, ...small.value, ...runes.value], 12),
  );

  /** only what can be bought outright: a craft can take more than its price */
  const buys = computed(() =>
    rankBids(
      [...market.value, ...small.value, ...runes.value].filter((b) => !b.craft),
      12,
    ),
  );

  // ---- the best of them together for the money you have
  const choices = computed(() => {
    /** sockets of a piece that have a rune of ours to go in */
    const sockets: Record<string, number> = {};
    return fewOf(
      [...runes.value, ...market.value, ...small.value].flatMap((bid) => {
        const { put, lack, copies, slot, id, ex, gain } = bid;
        if (!put || lack) return [];
        // another piece is tried with the runes of yours, and they stay behind
        const again =
          put[0] === "wear" && !bid.on && RUNE_SLOTS.includes(slot)
            ? runesOn(cfg.value, slot).reduce((a, r) => a + (itemEx(r) ?? 0), 0)
            : 0;
        const one = (key: string, n = "") => ({
          ...{ id: id + n, key, ex: ex + again, again, gain, bid, put },
        });
        if (copies)
          return Array.from({ length: copies }, (_, i) => {
            sockets[slot] = (sockets[slot] ?? 0) + 1;
            return one(`${slot} ${sockets[slot]}`, `/${i}`);
          });
        return [one(bid.on ?? (put[0] === "rune" ? `${slot} 1` : slot))];
      }),
    );
  });
  /** an empty socket is filled before a piece takes its runes over */
  const ORDER = ["rune", "wear", "catalyse", "instil", "socket"];
  const bestFor = (money: number) => {
    const { left, bundle } = bundleFor(choices.value, money, (picks) =>
      togetherOf(
        cfg.value,
        picks
          .map((p) => p.put)
          .sort((a, b) => ORDER.indexOf(a[0]) - ORDER.indexOf(b[0])),
      ),
    );
    const pieces = (bundle?.picks ?? []).flatMap(({ pick }) =>
      pick.put[0] === "wear" ? [pick.put[1]] : [],
    );
    const lack = pieces.length ? lacksOf(cfg.value, pieces) : null;
    return {
      left,
      bundle,
      lack: (lack ?? [])
        .map((l) =>
          sayLack(
            l,
            pieces.map((p) => ownName(p.text ?? "")),
          ),
        )
        .join(" ")
        .replace(/\bBench Hand\b/g, "the piece you craft"),
    };
  };

  function forget() {
    for (const id in found) delete found[id];
  }
  /** where uniques couldn't be held against anything */
  const unseen = computed(() => uniques.value.unseen);
  /** "Goldrim, about 0.6 ex: +29% survival", beside a step to replace a piece */
  const uniqueSay = (slot: string) => {
    const r = uniqueIn(
      uniques.value.rows.filter((x) => !x.forge && !lackOf(x.slot, x.text)),
      slot,
    );
    return (
      r &&
      `${r.name}, about ${fmtEx(r.ex)}: ${sayGain(r.gain)}${r.gain.whole ? "" : ", what only it does left out"}`
    );
  };
  return {
    uniqueSay,
    found,
    steps,
    lives,
    me,
    offers,
    bids,
    buys,
    bestFor,
    forget,
    trying,
    left,
    trySmall,
    unseen,
  };
});
