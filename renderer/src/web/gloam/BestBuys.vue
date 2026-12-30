<template>
  <section data-test="best-buys">
    <h3 class="font-poe-sc text-lg text-gray-100">Most for your money</h3>
    <p v-if="!bids.length" class="text-gray-400">
      {{
        offers
          ? "Nothing found so far makes you clearly stronger for its price."
          : "Search the market above, or press Find one on a step below. What it finds is ranked here by damage and survival for its price."
      }}
    </p>
    <table v-else class="tnum mt-1 w-full" :class="$style.table">
      <tr>
        <th>Slot</th>
        <th>What</th>
        <th>You gain, about</th>
        <th class="text-right">Price</th>
        <th class="text-right">For your money</th>
      </tr>
      <tr v-for="(b, i) in bids" :key="b.id + b.slot" data-test="best-buy">
        <td class="whitespace-nowrap text-gray-400">{{ b.slot }}</td>
        <td class="text-gray-100">
          {{ b.name }}
          <span v-if="b.about" class="block text-gray-400">{{ b.about }}</span>
        </td>
        <td class="text-gray-100">{{ sayGain(b.gain) }}</td>
        <td class="whitespace-nowrap text-right text-gray-100">
          {{ b.price }}
          <button
            v-if="b.link"
            class="block w-full text-right text-gray-400 underline hover:text-gray-100"
            @click="open(b.link)"
          >
            Trade site
          </button>
        </td>
        <td
          class="whitespace-nowrap text-right"
          :class="i ? 'text-gray-300' : 'text-green-400'"
        >
          {{ sayRate(b.gain, b.ex, divine) }}
        </td>
      </tr>
    </table>
    <p v-if="bids.length" class="mt-1 text-gray-500">
      Damage and survival added up, divided by the price. Offers sell fast and
      prices shift, so check a piece before you pay.
    </p>
    <why-box title="How damage and survival are worked out">
      <p>
        <b class="text-gray-100">Survival</b> is how much raw damage it takes to
        kill you:
        {{
          life
            ? `your ${num(life)} life${es ? ` and ${num(es)} energy shield` : ""}`
            : "your life and energy shield"
        }}
        over what your resistances let through, for equal parts physical, fire,
        cold, lightning and chaos.
        <template v-if="!life">
          Your life isn't known yet, so for now it counts resistances only. Read
          in your character to add it.</template
        >
      </p>
      <p>
        That is why a resistance helps more the closer it gets to its cap: from
        65% to 75% you take 35% of a hit, then 25%, which is almost a third
        less.
      </p>
      <p>
        <b class="text-gray-100">Damage</b> is your weapon's hits, with the flat
        damage, attack speed, crit and melee levels of the new piece in place of
        the old one's.
        <template v-if="!armed">
          Your daggers aren't saved yet, so it isn't counted.</template
        >
      </p>
      <p>
        Both are estimates to compare pieces with. Armour, evasion, runes, the
        base defences of a piece and special effects are left out.
      </p>
    </why-box>
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { AppConfig } from "../Config";
import { Bid, gainOf, rankBids, sayGain, sayRate, survivalOf } from "./gains";
import type { ShopResult } from "./shop";
import type { Suggestion } from "./suggest";
import { useGearPlan } from "./use-gear-plan";
import { num, useMoney } from "./useMoney";
import WhyBox from "./WhyBox.vue";

/** Everything found so far, whatever the slot, by what a coin of it buys */
const props = defineProps<{
  steps: Suggestion[];
  /** offers by step */
  found: Record<string, { result?: ShopResult }>;
}>();

const { toEx, itemEx, fmtEx, rates } = useMoney();
const { pieces } = useGearPlan();
const cfg = computed(() => AppConfig().gloam);
const me = computed(() => ({
  res: cfg.value.res,
  worn: cfg.value.worn,
  stats: cfg.value.character?.stats,
}));
const divine = computed(() => rates().divine);
const life = computed(() => me.value.stats?.Life);
const es = computed(() => me.value.stats?.EnergyShield);
const armed = computed(() =>
  me.value.worn.some((w) => w.slot.startsWith("Set I ") && w.damage),
);

const market = computed((): Bid[] => [
  ...props.steps.flatMap((s) =>
    (props.found[s.id]?.result?.offers ?? []).flatMap((o) => {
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
              link: props.found[s.id].result!.link,
              about: o.mods.join(", "),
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
      gain: gainOf(me.value, slot, p.mods),
      link: p.link,
      about: p.lines.join(", "),
    })),
  ),
]);
const runes = computed((): Bid[] =>
  props.steps.flatMap((s) => {
    const ex = s.buy && itemEx(s.buy);
    if (!ex || !s.gains.length) return [];
    const survival = survivalOf(me.value, {
      res: Object.fromEntries(s.gains.map((g) => [g.el, g.to - g.from])),
    });
    // "rune-Boots-0"
    const slot = s.id.split("-")[1] ?? "";
    return [
      {
        id: s.id,
        slot: `${slot} rune`,
        name: s.buy!,
        price: fmtEx(ex),
        ex,
        gain: { damage: null, survival },
        about: "",
      },
    ];
  }),
);
const offers = computed(() => market.value.length);
const bids = computed(() => rankBids([...market.value, ...runes.value]));
const open = (link: string) => window.open(link);
</script>

<style lang="postcss" module>
.table {
  th {
    @apply pr-4 font-normal text-gray-500;
    &:not(:global(.text-right)) {
      @apply text-left;
    }
  }
  td {
    @apply border-t border-gray-700 py-1 pr-4 align-top;
  }
  th:last-child,
  td:last-child {
    @apply pr-0;
  }
}
</style>
