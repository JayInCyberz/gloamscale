<template>
  <div v-if="cfg.character?.code" class="mt-3" data-test="jewel-ranks">
    <button
      v-if="!trying"
      class="btn-main"
      data-test="jewel-try"
      @click="trying = true"
    >
      Which rolls are best for me?
    </button>
    <p v-else-if="engine.error && found.left" class="text-gray-400">
      {{ sayTrouble() }}
    </p>
    <p v-else-if="found.left" class="tnum text-gray-400">
      Trying them on your build, {{ found.left }} to go.
    </p>
    <template v-else>
      <switched-off />
      <div :class="$style.cols">
        <div v-for="base in BASES" :key="base">
          <h4 class="text-lg text-gray-100">{{ base }}</h4>
          <table class="tnum w-full">
            <template v-for="[side, title] in SIDES" :key="side">
              <tr>
                <td class="pt-1 text-gray-400" colspan="2">{{ title }}</td>
              </tr>
              <tr
                v-for="r in best(base, side)"
                :key="r.line"
                data-test="jewel-row"
              >
                <td :class="$style.cell" class="text-gray-100">{{ r.line }}</td>
                <td :class="$style.cell" class="pl-3 text-right text-green-400">
                  {{ sayGain(r.gain) }}
                </td>
              </tr>
            </template>
          </table>
          <p
            v-if="own[base]"
            class="tnum mt-2 text-gray-300"
            :data-test="`roll-${base}`"
          >
            Roll one yourself: about
            <b class="text-gray-100">1 in {{ Math.round(own[base]!.tries) }}</b>
            {{
              bar.worn
                ? `beats your ${bar.worn.jewel.name}`
                : "gets half of what a perfect one gives"
            }}. That is about
            <b class="text-gray-100">{{ fmtEx(own[base]!.cost) }}</b> in jewels
            and orbs, so buy a finished one if it costs less.
          </p>
          <p v-else-if="asked" class="mt-2 text-gray-400">
            Rolling one yourself hardly ever
            {{ bar.worn ? `beats your ${bar.worn.jewel.name}` : "gets good" }}.
          </p>
        </div>
      </div>
      <button class="btn mt-2" @click="more = !more">
        {{ more ? "Show fewer" : "Show more" }}
      </button>
      <p v-if="rollable.length" class="mt-2 text-gray-300" data-test="roll-how">
        How to roll one: an Orb of Transmutation and an Orb of Augmentation on a
        white jewel, then copy it: the Item page says what the two rolls give.
        <template v-for="(b, i) in rollable" :key="b"
          >{{ i ? "; " : "Go on when that is " }}{{ percent(own[b]!.goOn) }} or
          more on {{ /^[AEIOU]/.test(b) ? "an" : "a" }} {{ b }}</template
        >, damage and survival added up. Then a Regal Orb and an Exalted Orb.
        Otherwise take the next white one. The odds are rough: the game doesn't
        say how often each roll comes up. A white jewel is counted at 1 ex.
      </p>
      <p class="mt-2 text-gray-400">
        Each roll at its best, tried on your whole build one at a time. A jewel
        has up to two prefixes and two suffixes. Rolls without a number, such as
        shade duration, aren't in the list.
      </p>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, shallowRef } from "vue";
import { AppConfig } from "../Config";
import SwitchedOff from "./SwitchedOff.vue";
import { engine, sayTrouble } from "./full-damage";
import { both, sayGain } from "./gains";
import { rankJewels, wornGains } from "./jewel-gains";
import { bestOf, type JewelOdds, oddsOf } from "./jewel-odds";
import { useMoney } from "./useMoney";

const BASES = ["Emerald", "Sapphire", "Ruby"] as const;
const SIDES = [
  ["p", "Prefixes"],
  ["s", "Suffixes"],
] as const;
const cfg = computed(() => AppConfig().gloam);
const trying = shallowRef(false);
const more = shallowRef(false);
const found = computed(() =>
  trying.value ? rankJewels(cfg.value) : { rows: [], left: 0 },
);
const { fmtEx, itemEx } = useMoney();
/** the weakest plain jewel you wear, which a new one has to beat */
const bar = computed(() => ({ worn: wornGains(cfg.value)?.[0] ?? null }));
/** what a white jewel is counted at, else the odds would burn through dozens */
const WHITE = 1;
const orbs = computed(() => {
  const [t, a, r] = ["Transmutation", "Augmentation"]
    .map((x) => itemEx(`Orb of ${x}`))
    .concat(itemEx("Regal Orb"));
  return t == null || a == null || r == null
    ? null
    : { small: WHITE + t + a, big: r + 1 };
});
const asked = computed(
  () => trying.value && !found.value.left && orbs.value != null,
);
const own = computed(
  () =>
    Object.fromEntries(
      BASES.map((base) => {
        const { rows } = found.value;
        const goal = bar.value.worn
          ? both(bar.value.worn.gain) + 0.01
          : bestOf(rows, base) / 2;
        const odds =
          asked.value && goal > 0
            ? oddsOf(rows, base, goal, orbs.value!)
            : null;
        return [base, odds && odds.tries <= 200 ? odds : null];
      }),
    ) as Record<(typeof BASES)[number], JewelOdds | null>,
);
const rollable = computed(() => BASES.filter((b) => own.value[b]));
const percent = (x: number) => `${Math.round(x * 1000) / 10}%`;
const best = (base: (typeof BASES)[number], side: "p" | "s") =>
  found.value.rows
    .filter((r) => r.side === side && r.bases.includes(base))
    .slice(0, more.value ? 12 : 4);
</script>

<style lang="postcss" module>
.cols {
  @apply grid items-start gap-x-10 gap-y-4;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
}
.cell {
  @apply border-t border-gray-700 py-1 align-top;
}
</style>
