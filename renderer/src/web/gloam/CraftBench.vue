<template>
  <div class="flex flex-col gap-4" data-test="bench">
    <p v-if="!bench.ready.value" class="text-gray-400">
      Loading the crafting tables.
    </p>
    <template v-else>
      <craft-compare
        v-if="pieces"
        :slots="slots"
        :on="openOn"
        :level="level"
        :base-price="price"
        @pick="show"
      />
      <div ref="top" class="flex flex-wrap items-end gap-x-5 gap-y-2">
        <label :class="$style.field"
          >Slot
          <select v-model="slot" data-test="bench-slot">
            <option v-for="s in slots" :key="s" :value="s">{{ s }}</option>
          </select>
        </label>
        <label :class="$style.field"
          >Base
          <select v-model="base" data-test="bench-base" @change="chosen = slot">
            <optgroup
              v-if="picks.yours.length"
              :label="`Good at level ${mine}`"
            >
              <option v-for="b in picks.yours" :key="b.name" :value="b.name">
                {{ b.name
                }}{{
                  adds[b.name] && b.name !== worn(slot)?.base
                    ? `, ${signed(both(adds[b.name]!))}`
                    : ""
                }}
              </option>
            </optgroup>
            <optgroup :label="picks.yours.length ? 'Others' : 'All'">
              <option v-for="b in picks.others" :key="b" :value="b">
                {{ b }}
              </option>
            </optgroup>
          </select>
        </label>
        <label :class="$style.field"
          >Item level
          <input v-model.number="level" type="number" min="1" max="100" />
        </label>
        <label :class="$style.field"
          >A white one costs
          <span
            ><input v-model.number="basePrice" type="number" min="0" /> ex</span
          >
        </label>
      </div>

      <p v-if="builtIn.length" class="text-gray-400" data-test="bench-built">
        Built in:
        {{ builtIn.join(", ").replace("Blood on, Hit", "Blood on Hit") }}.
        <template v-if="TREE_ONLY.has(base)"
          >Only the Genesis Tree makes this base, out of a Wombgift, so a white
          one to start from is hard to come by.
        </template>
        <template v-if="base === 'Two-Stone Ring'"
          >It comes in three pairs of elements; this is the one that does most
          for you.
        </template>
        <template v-if="builtIn.some((l) => /Modifiers? allowed/.test(l))"
          >That changes how many mods fit on it, and the odds below don't count
          it.</template
        >
        <template v-if="sayBuiltIn(builtIn)">
          That means {{ sayBuiltIn(builtIn) }}. No number here counts
          it.</template
        >
      </p>
      <p v-if="armed" class="text-gray-400" data-test="bench-best-base">
        <template v-if="!rebased">{{
          engine.error ? sayTrouble() : "Trying the bases with your mods on."
        }}</template>
        <template v-else-if="!bestBuilt"
          >Your base, {{ worn(slot)?.base }}, is the best one for the mods you
          have.</template
        >
        <template v-else-if="bestBuilt.name === base"
          >The mods you have now do most on this base:
          {{ sayGain(bestBuilt.gain) }} against your
          <button
            class="text-ember-400 underline"
            @click="take(worn(slot)!.base!)"
          >
            {{ worn(slot)?.base }}</button>. Look at what is built in too, since
          the app can't put a number on most of that.</template
        >
        <template v-else
          >The mods you have now would do more on
          <button
            class="text-ember-400 underline"
            @click="take(bestBuilt.name)"
          >
            {{ bestBuilt.name }}</button>: {{ sayGain(bestBuilt.gain) }}. Look
          at what is built in too, since the app can't put a number on most of
          that.</template
        >
      </p>
      <p
        v-else-if="bestBuilt"
        class="text-gray-400"
        data-test="bench-best-built"
      >
        <template v-if="bestBuilt.name === base"
          >No other base has more for your build built in:</template
        >
        <template v-else
          >The best built in for your build is
          <button
            class="text-ember-400 underline"
            @click="take(bestBuilt.name)"
          >
            {{ bestBuilt.name }}</button>:</template
        >
        {{ sayGain(bestBuilt.gain) }}, counted on top of all you wear now. Charm
        slots, Spirit and skills it grants have no number here{{
          cfg.character?.code || worn("Set I main hand")
            ? ""
            : ", nor damage before your weapon is read in"
        }}.
      </p>
      <p v-if="slot.startsWith('Set') && !armed" class="text-gray-400">
        The base decides most of a weapon's damage, and the fit below only
        counts its mods. Take the best base your level allows.
      </p>

      <template v-if="plan">
        <p class="tnum text-gray-300">
          Goal: a fit of {{ plan.goal
          }}<template v-if="plan.worn != null"
            >, because your {{ slotWords(slot) }}
            {{ isPair(slot) ? "have" : "has" }} {{ round(plan.worn) }}</template
          ><template v-else
            >, a decent first piece. Import your character or save what you
            wear, and the goal is to beat that</template
          >.
          <template v-if="!plan.ways.length"
            >None of the ways gets there more than 1 in 100 times. Buy this
            one.</template
          >
        </p>
        <section v-if="best" :class="$style.sides">
          <div data-test="bench-craft">
            <h3>Craft it</h3>
            <p class="tnum text-2xl text-gray-100">
              about {{ fmtEx(best.total) }}
            </p>
            <p class="tnum text-gray-400">
              Until one works, bases included. One try costs
              {{ fmtEx(best.cost + price) }} and works
              {{ roughly(best.chance) }} times.
            </p>
          </div>
          <div v-if="!cfg.play.ssf" data-test="bench-buy">
            <h3>Buy it finished</h3>
            <template v-if="offer">
              <p class="tnum text-2xl text-gray-100">
                {{ num(offer.priceAmount) }} {{ offer.priceCurrency }}
              </p>
              <p class="tnum text-gray-400">
                Fit {{ offer.fit.score }}: {{ offer.mods.join(", ") }}
              </p>
            </template>
            <p v-else-if="said" class="text-gray-300">{{ said }}</p>
            <button
              v-if="want"
              class="btn mt-1"
              :disabled="busy"
              data-test="bench-find"
              @click="find"
            >
              {{ busy ? "Looking" : offer || said ? "Look again" : "Find one" }}
            </button>
            <button v-if="link" class="btn ml-2 mt-1" @click="openLink">
              Trade site
            </button>
          </div>
        </section>
        <p v-if="typical" class="text-gray-300" data-test="bench-like">
          One that works gives you about
          <b
            class="tnum"
            :class="typical.poor ? 'text-gray-100' : 'text-green-400'"
            >{{ sayGain(typical.gain) }}</b>, for example
          {{ typical.lines.join(", ") }}.
          <template v-if="typical.poor"
            >That is hardly better than yours, so put the money into another
            slot first.</template
          >
        </p>
        <p
          v-if="answer"
          class="text-lg"
          :class="answer.craft ? 'text-ember-400' : 'text-green-400'"
          data-test="bench-answer"
        >
          {{ answer.text }}
        </p>

        <section v-if="best">
          <h3 class="flex items-center gap-3">
            How to craft it
            <button
              class="btn"
              data-test="craft-start"
              @click="
                startCraft({ name: base, start: price, planned: best.total })
              "
            >
              I'm crafting this, count what it costs
            </button>
          </h3>
          <craft-steps
            :steps="best.steps"
            roomy
            :route="plan.route"
            :plan="best"
          >
            Check it with {{ startKey }} after each step to see its fit.
            Starting over before the dear orbs is what keeps this cheap.
          </craft-steps>
          <craft-ways
            :ways="plan.ways.slice(1).map((w) => ({ ...w, end: w.total }))"
            last="Until one works"
          >
            “Until one works” counts the bases and the orbs of the tries that
            fail. The cheapest by that count is the one above.
          </craft-ways>
        </section>
        <section v-if="plan.wanted.length">
          <h3>Mods to hope for</h3>
          <table class="tnum w-full">
            <tr
              v-for="w in plan.wanted"
              :key="w.best"
              class="border-t border-gray-700"
            >
              <td class="py-1 pr-4 text-gray-100">{{ w.label }}</td>
              <td class="pr-4 text-gray-400">
                {{ w.side === "p" ? "prefix" : "suffix" }}
              </td>
              <td class="text-gray-400">
                best at item level {{ level }}: {{ w.best }}
              </td>
            </tr>
          </table>
        </section>
        <sure-mods
          :key="`sure-${base}`"
          :base="base"
          :level="level"
          :on="held"
          eager
        />
        <bone-mods
          :key="`bone-${base}`"
          :base="base"
          :level="level"
          :on="held"
          eager
        />
        <blood-mark :key="base" :base="base" />
        <p class="text-gray-500">
          Rough odds, by what players counted, and still luck. Orb prices are
          poe.ninja's and shift fast. What the base has built in isn't counted.
        </p>
      </template>
      <p v-else-if="!shown" class="text-gray-400">
        Trying every way to craft it. This takes a moment.
      </p>
    </template>
  </div>
</template>

<script setup lang="ts">
import { whyFailed } from "@/web/price-check/trade/common";
import { computed, onMounted, onUnmounted, shallowRef, watch } from "vue";
import { AppConfig } from "../Config";
import { useLeagues } from "../background/Leagues";
import type { PriceCheckWidget } from "../overlay/interfaces";
import { isPair, slotWords } from "./build";
import { roughly, wornFit } from "./craft";
import { startCraft } from "./use-craft-log";
import BloodMark from "./BloodMark.vue";
import BoneMods from "./BoneMods.vue";
import SureMods from "./SureMods.vue";
import CraftSteps from "./CraftSteps.vue";
import CraftWays from "./CraftWays.vue";
import { Offer, shop } from "./shop";
import { categoryOf, HANDS, ringFor, wantIn } from "./suggest";
import { WEAPON_KINDS } from "./weapons";
import { attributesOf, engine, sayTrouble } from "./full-damage";
import { canRebase, rankBases, sayBuiltIn } from "./base-gains";
import { both, type Gain, sayGain, signed } from "./gains";
import { builtInBest, SEEN } from "./line-gains";
import {
  baseOf,
  basePicks,
  byBuiltIn,
  loadPieceData,
  TREE_ONLY,
} from "./pieces";
import { wanted } from "./nav";
import { wornText } from "./open-item";
import { styleOf } from "./style";
import { typicalOf } from "./typical";
import { useCraft } from "./use-craft";
import { useOffers } from "./use-offers";
import { num, useMoney } from "./useMoney";
import CraftCompare from "./CraftCompare.vue";

/** From a white base to something you would wear, next to the price of buying it */
const KINDS: Record<string, [kind: string, itemClass: string]> = {
  "Helmet": ["Helmet", "Helmets"],
  "Body armour": ["Body Armour", "Body Armours"],
  "Gloves": ["Gloves", "Gloves"],
  "Boots": ["Boots", "Boots"],
  "Amulet": ["Amulet", "Amulets"],
  "Left ring": ["Ring", "Rings"],
  "Right ring": ["Ring", "Rings"],
  "Belt": ["Belt", "Belts"],
};

/** what to start with when nothing is worn there */
const usual = (kind?: string) =>
  kind === "Ring"
    ? ringFor(cfg.value)
    : kind === "Amulet"
      ? "Crimson Amulet"
      : undefined;

const { fmtEx, toEx } = useMoney();
const bench = useCraft();
const { steps } = useOffers();
const leagues = useLeagues();
const cfg = computed(() => AppConfig().gloam);
const startKey = computed(() => {
  const w = AppConfig<PriceCheckWidget>("price-check")!;
  return `${w.hotkeyHold} + ${w.hotkey === "Equal" ? "=" : w.hotkey}`;
});
const round = (n: number) => Math.round(n * 10) / 10;

const worn = (at: string) => cfg.value.worn.find((w) => w.slot === at);
/** a hand holds what you hold there, or what your main skill needs */
const kinds = computed(() => {
  const hands = HANDS.flatMap((s) => {
    const kind = WEAPON_KINDS[categoryOf(s, cfg.value) ?? ""];
    return kind && (!bench.ready.value || bench.bases(kind[0]).length)
      ? [[s, kind] as const]
      : [];
  });
  return { ...Object.fromEntries(hands), ...KINDS };
});
const slots = computed(() =>
  Object.keys(kinds.value).filter((s) => {
    const base = worn(s)?.base;
    const kind = base ? bench.kind(base) : null;
    return !kind || kind === kinds.value[s][0];
  }),
);
/** the piece that would help most, as on What to fix; else your weakest armour
 * or jewellery, a unique aside, because that was chosen on purpose */
const weakest = () =>
  steps.value.find(
    (s) => s.group === "gear" && slots.value.includes(s.want?.slot ?? ""),
  )?.want?.slot ??
  slots.value
    .filter((s) => KINDS[s] && worn(s) && worn(s)!.rarity !== "Unique")
    .map((s) => ({ s, fit: wornFit(cfg.value, s)! }))
    .sort((a, b) => a.fit - b.fit)[0]?.s ??
  "Left ring";

const picked = shallowRef(wanted.craft);
wanted.craft = "";
const slot = computed({
  get: () => picked.value || first.value,
  set: (s) => (picked.value = s),
});
/** it waits a moment for the engine, then stays while you work on it */
const first = shallowRef(weakest());
const settled = setTimeout(() => {
  picked.value ||= first.value;
}, 4000);
onUnmounted(() => clearTimeout(settled));
watch(steps, () => (first.value = weakest()));
watch(
  () => cfg.value.charId,
  () => (picked.value = ""),
);
const top = shallowRef<HTMLElement>();
function show(at: string) {
  slot.value = at;
  top.value?.scrollIntoView({ behavior: "smooth", block: "start" });
}
const pieces = shallowRef(false);
loadPieceData()
  .then(() => (pieces.value = true))
  .catch((e) => console.warn("No base tables", e));
const mine = computed(() =>
  Math.max(cfg.value.character?.level ?? 1, cfg.value.level),
);
/** weapons and armour: the mods you have, on each base you can use */
const armedOn = (at: string) =>
  pieces.value &&
  !/^(Ring|Amulet|Belt)$/.test(kinds.value[at]?.[0] ?? "Ring") &&
  canRebase(cfg.value, at);
const armed = computed(() => armedOn(slot.value));
const rebased = computed(() =>
  armed.value
    ? rankBases(
        cfg.value,
        slot.value,
        suited.value.yours.map((b) => b.name),
      )
    : null,
);
/** what the built-in lines of rings, amulets and belts add to your build */
function addsOn(at: string) {
  const kind = kinds.value[at]?.[0] ?? "";
  const out: Record<string, Gain | undefined> = {};
  if (!pieces.value || !/^(Ring|Amulet|Belt)$/.test(kind)) return out;
  for (const name of bench.bases(kind)) {
    const it = baseOf(name);
    if (!it?.implicits.length || it.level > mine.value) continue;
    const { gain } = builtInBest(cfg.value, it.implicits);
    if (gain && Math.abs(both(gain)) >= SEEN) out[name] = gain;
  }
  return out;
}
const adds = computed(() =>
  armed.value ? (rebased.value ?? {}) : addsOn(slot.value),
);
/** your attributes, or what the piece you wear asks for where that is more */
function haveNow(on: string): [number, number, number] | undefined {
  const at = attributesOf(cfg.value);
  if (!at) return undefined;
  const needs = baseOf(worn(on)?.base ?? "")?.needs ?? [0, 0, 0];
  return [at.Str.have, at.Dex.have, at.Int.have].map((n, i) =>
    Math.max(n, needs[i]),
  ) as [number, number, number];
}
function suitedOn(at: string) {
  const kind = kinds.value[at]?.[0] ?? "";
  const names = bench.bases(kind);
  if (!pieces.value) return { yours: [], others: names };
  return basePicks(
    kind,
    names,
    styleOf(cfg.value).className,
    mine.value,
    haveNow(at),
  );
}
const suited = computed(() => suitedOn(slot.value));
const picks = computed(() => ({
  ...suited.value,
  yours: byBuiltIn(suited.value.yours, (n) =>
    adds.value[n] ? both(adds.value[n]!) : 0,
  ),
}));
const bestBuilt = computed(() => {
  const name = picks.value.yours[0]?.name;
  const gain = name && adds.value[name];
  return gain && both(gain) > (armed.value ? SEEN : 0) ? { name, gain } : null;
});
const bases = computed(() => [
  ...picks.value.yours.map((b) => b.name),
  ...picks.value.others,
]);
const builtIn = computed(() =>
  pieces.value
    ? builtInBest(cfg.value, baseOf(base.value)?.implicits ?? []).lines
    : [],
);
/** of jewellery the base is little more than its built-in line; another weapon or
 * armour piece has to do clearly more */
const leastOn = (at: string) => (armedOn(at) ? 0.05 : 0);
const startOn = (at: string, from: string[], best?: string) =>
  [best, worn(at)?.base, usual(kinds.value[at]?.[0])].find(
    (b) => b && from.includes(b),
  ) ??
  from[0] ??
  "";
/** what a piece would be crafted on when you open it here; undefined while the
 * bases are tried */
function openOn(at: string) {
  const { yours, others } = suitedOn(at);
  const names = yours.map((b) => b.name);
  const gains = armedOn(at) ? rankBases(cfg.value, at, names) : addsOn(at);
  if (gains === undefined) return undefined;
  const top = byBuiltIn(yours, (n) => (gains?.[n] ? both(gains[n]!) : 0))[0]
    ?.name;
  const gain = top && gains?.[top];
  return {
    base: startOn(
      at,
      [...names, ...others],
      gain && both(gain) > leastOn(at) ? top : undefined,
    ),
    itemClass: kinds.value[at][1],
  };
}
const base = shallowRef("");
/** the slot you picked the base for yourself */
let chosen = "";
watch(
  [slot, bases],
  () => {
    if (chosen === slot.value && bases.value.includes(base.value)) return;
    chosen = "";
    base.value = startOn(
      slot.value,
      bases.value,
      bestBuilt.value && both(bestBuilt.value.gain) > leastOn(slot.value)
        ? bestBuilt.value.name
        : undefined,
    );
  },
  { immediate: true },
);
function take(name: string) {
  base.value = name;
  chosen = slot.value;
}
const level = shallowRef(75);
const basePrice = shallowRef(1);
/** the piece you wear there, as the game copies it */
const held = shallowRef<{ slot: string; text: string } | null>(null);
watch(
  [slot, () => worn(slot.value)],
  async () => {
    held.value = null;
    const at = slot.value;
    const text = await wornText(cfg.value, at).catch(() => null);
    if (at === slot.value && text) held.value = { slot: at, text };
  },
  { immediate: true },
);
const price = computed(() => Math.max(0, Number(basePrice.value) || 0));

// trying every way out takes a moment, so the page shows itself first
const shown = shallowRef(false);
onMounted(() => setTimeout(() => (shown.value = true), 50));
const plan = computed(() =>
  shown.value && base.value && kinds.value[slot.value]
    ? bench.scratchFor(
        base.value,
        kinds.value[slot.value][1],
        Math.min(100, Math.max(1, Math.round(Number(level.value)) || 1)),
        slot.value,
        price.value,
      )
    : null,
);
const best = computed(() => plan.value?.ways[0]);
/** a finished one, tried on your whole build */
const typical = computed(() => {
  const it = pieces.value ? baseOf(base.value) : null;
  return (
    it &&
    typicalOf(
      cfg.value,
      slot.value,
      base.value,
      it.implicits,
      plan.value?.like ?? [],
    )
  );
});

// ---- the finished one
const want = computed(() => wantIn(slot.value, cfg.value));
const busy = shallowRef(false);
const said = shallowRef("");
const link = shallowRef("");
const offer = shallowRef<Offer | null>(null);
let turn = 0;
watch([slot, () => cfg.value.charId], () => {
  turn += 1;
  busy.value = false;
  said.value = "";
  link.value = "";
  offer.value = null;
});

async function find() {
  const league = leagues.selectedId.value;
  if (!want.value || !league || busy.value || !plan.value) return;
  const at = ++turn;
  const { goal } = plan.value;
  busy.value = true;
  said.value = "";
  offer.value = null;
  // dearer than crafting it is no help
  const most = Math.max(cfg.value.budgetEx, Math.ceil(best.value?.total ?? 0));
  try {
    const got = await shop(
      want.value,
      { ...cfg.value, budgetEx: most },
      league,
    );
    if (at !== turn) return;
    link.value = got.link;
    const ex = (o: Offer) => toEx(o.priceAmount, o.priceCurrency) ?? Infinity;
    offer.value =
      got.offers
        .filter((o) => o.fit.score >= goal)
        .sort((a, b) => ex(a) - ex(b))[0] ?? null;
    if (!offer.value) {
      said.value = got.total
        ? `None of the ${got.offers.length} cheapest listings up to ${fmtEx(most)} is that good.`
        : `Nothing like it up to ${fmtEx(most)}.`;
    }
  } catch (e) {
    if (at !== turn) return;
    said.value = whyFailed(e);
  } finally {
    if (at === turn) busy.value = false;
  }
}
const openLink = () => window.open(link.value);

const answer = computed(() => {
  if (!offer.value || !best.value) return null;
  const buy = toEx(offer.value.priceAmount, offer.value.priceCurrency);
  if (buy == null) return null;
  // crafting can run dry long before the average, so it has to be clearly cheaper
  const craft = best.value.total < buy * 0.7;
  return {
    craft,
    text: craft
      ? `Craft it. Buying costs about ${fmtEx(buy - best.value.total)} more.`
      : "Buy it. Crafting is not clearly cheaper, and a bought one is certain.",
  };
});
</script>

<style lang="postcss" module>
.pick {
  @apply rounded border border-gray-700 px-3 py-1 text-gray-400;
  &:hover {
    @apply text-gray-100;
  }
}
.on {
  @apply border-ember-500 bg-gray-700 text-gray-100;
}
.field {
  @apply flex flex-col text-gray-400;

  select,
  input {
    @apply rounded border border-gray-700 bg-gray-900 px-2 py-1 text-gray-100;
  }
  input {
    width: 5rem;
  }
}
.sides {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 18rem), 1fr));
  @apply gap-x-10 gap-y-3;
}
</style>
