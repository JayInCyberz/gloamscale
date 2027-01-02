<template>
  <section v-if="cfg.character?.code && !ssf" data-test="rune-swaps">
    <h3 class="font-poe-sc text-lg text-gray-100">Runes and soul cores</h3>
    <p class="text-gray-300">
      Often the cheapest upgrade there is. A new one can go over an old one,
      which destroys the old one. Corrupted pieces and uniques take them too.
    </p>
    <button
      v-if="!trying"
      class="btn-main mt-2"
      data-test="rune-try"
      @click="trying = true"
    >
      Which are best in what I wear?
    </button>
    <p v-else-if="engine.error" class="text-gray-400">
      {{ sayTrouble() }}
    </p>
    <p v-else-if="found.left" class="tnum text-gray-400">
      Trying them in what you wear, {{ found.left }} to go.
    </p>
    <template v-else>
      <switched-off />
      <table class="tnum mt-2 w-full">
        <template v-for="s in rows" :key="s.slot">
          <tr data-test="rune-slot">
            <td class="pt-3" colspan="3">
              <span class="text-gray-100">{{ s.slot }}</span>
              <span class="ml-3 text-gray-400">
                <template v-if="!s.tries.length">
                  nothing up to {{ fmtEx(cfg.budgetEx || 1) }} beats
                  {{ s.out ? s.out.rune : "an empty socket" }}
                </template>
                <template v-else-if="s.out">
                  instead of {{ s.out.rune }} ({{ s.out.does }})
                </template>
                <template v-else>in the empty socket</template>
              </span>
              <p v-if="keep(s)" class="text-ember-400">
                No number can show what {{ keep(s) }} does. Keep it if your
                build runs on it.
              </p>
            </td>
          </tr>
          <tr
            v-for="r in s.tries.slice(0, more ? 8 : 3)"
            :key="r.rune + r.lifts?.at"
            data-test="rune-row"
          >
            <td :class="$style.cell">
              <span class="text-gray-100">{{ r.rune }}</span>
              <span class="ml-2 text-gray-400"
                >{{ r.does
                }}{{ isBound(r.rune) ? ". Stays in for good" : "" }}</span
              >
              <span
                v-if="r.buy"
                class="block text-gray-300"
                data-test="rune-buy"
                >{{ r.lifts ? "Put" : "Buy" }} {{ sayBuy(r) }}</span
              >
            </td>
            <td
              :class="$style.cell"
              class="whitespace-nowrap pl-3 text-right text-green-400"
            >
              {{ sayGain(r.gain) }}
            </td>
            <td :class="$style.cell" class="whitespace-nowrap pl-3 text-right">
              {{ fmtEx(r.ex) }}
            </td>
          </tr>
        </template>
      </table>
      <p v-if="!rows.length" class="text-gray-400">
        Nothing you wear has a rune socket in the code you read in.
      </p>
      <button v-else class="btn mt-2" @click="more = !more">
        {{ more ? "Show fewer" : "Show more" }}
      </button>
      <p class="mt-2 text-gray-400">
        Under the best one stand only cheaper ones. Each is tried alone, so two
        of the same resistance can give less together. Listed are those with a
        price today, up to your
        {{ fmtEx(cfg.budgetEx || 1) }} a piece. You can wear only one of many
        soul cores and idols, so read that line on it before you buy.
      </p>
    </template>
    <div v-if="quiet.length" class="mt-4" data-test="quiet-runes">
      <h4 class="text-gray-100">Useful, though no number shows it</h4>
      <p class="text-gray-400">
        These change how your build plays. The list above weighs damage and
        survival only, so none of them comes up there.
      </p>
      <table class="tnum mt-1 w-full">
        <tr v-for="q in quiet" :key="q.rune" :data-quiet="q.rune">
          <td :class="$style.cell">
            <span class="text-gray-100">{{ q.rune }}</span>
            <span class="ml-2 text-gray-400"
              >{{ q.slot }}: {{ q.does
              }}{{ q.bound ? ". Stays in for good" : "" }}</span
            >
            <span class="block text-gray-300">{{ q.why }}</span>
          </td>
          <td :class="$style.cell" class="whitespace-nowrap pl-3 text-right">
            {{ q.ex == null ? "no price" : fmtEx(q.ex) }}
          </td>
        </tr>
      </table>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, shallowRef } from "vue";
import { AppConfig } from "../Config";
import SwitchedOff from "./SwitchedOff.vue";
import { engine, sayTrouble } from "./full-damage";
import { sayGain } from "./gains";
import { quietRunes } from "./quiet-runes";
import { isBound, rankRunes, type RuneSlot, sayBuy } from "./rune-swaps";
import { playOf } from "./style";
import { useMoney } from "./useMoney";

const { fmtEx, itemEx } = useMoney();
const cfg = computed(() => AppConfig().gloam);
const ssf = computed(() => playOf(cfg.value).ssf);
const trying = shallowRef(false);
const more = shallowRef(false);
const found = computed(() =>
  trying.value ? rankRunes(cfg.value, itemEx) : { slots: [], left: 0 },
);
/** where it helps most first */
const top = (s: RuneSlot) => {
  const g = s.tries[0]?.gain;
  return g ? (g.damage ?? 0) + (g.survival ?? 0) : 0;
};
const rows = computed(() =>
  [...found.value.slots].sort((a, b) => top(b) - top(a)),
);
const quiet = computed(() => quietRunes(cfg.value, itemEx));
const keep = (s: RuneSlot) =>
  s.blind.map((b) => `${b.rune} (${b.does})`).join(" and ");
</script>

<style lang="postcss" module>
.cell {
  @apply border-t border-gray-700 py-1 align-top;
}
</style>
