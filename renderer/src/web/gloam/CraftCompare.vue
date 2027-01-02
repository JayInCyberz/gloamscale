<template>
  <section v-if="cfg.character?.code && able.length > 1" data-test="compare">
    <button
      v-if="!asked"
      class="btn-main"
      data-test="compare-go"
      @click="start"
    >
      Which piece is most worth crafting?
    </button>
    <template v-else>
      <h3 class="font-poe-sc text-lg text-gray-100">Most worth crafting</h3>
      <p v-if="left && engine.error" class="text-gray-400">
        {{ sayTrouble() }}
      </p>
      <p v-else-if="left" class="tnum text-gray-400">
        Trying a craft on every piece, {{ left }} to go. This can take a minute.
      </p>
      <p v-else-if="!rows.length" class="text-gray-400">
        No craft that is likely to work makes you clearly stronger than what you
        wear.
      </p>
      <table v-if="rows.length" class="tnum mt-1 w-full" :class="$style.table">
        <tr>
          <th>Piece</th>
          <th>You gain, about</th>
          <th class="text-right">Until one works</th>
          <th class="text-right">For your money</th>
        </tr>
        <tr v-for="(r, i) in rows" :key="r.slot" data-test="compare-row">
          <td>
            <button
              class="text-left text-ember-400 underline"
              @click="emit('pick', r.slot)"
            >
              {{ r.slot }}
            </button>
            <span class="block text-gray-400">{{ r.base }}</span>
          </td>
          <td class="text-gray-100">{{ sayGain(r.gain) }}</td>
          <td class="whitespace-nowrap text-right text-gray-100">
            {{ fmtEx(r.ex) }}
          </td>
          <td
            class="text-right"
            :class="i ? 'text-gray-300' : 'text-green-400'"
          >
            {{ sayRate(r.gain, r.ex, rates().divine) }}
          </td>
        </tr>
      </table>
      <p v-if="rows.length" class="mt-1 text-gray-500">
        The average of five crafts that worked, each tried on your whole build.
        Look at the price of a finished one too: press a piece, then Find one.
        {{ left ? "" : sayLeftOut }}
      </p>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, onUnmounted, shallowRef, watch } from "vue";
import { AppConfig } from "../Config";
import { engine, sayTrouble } from "./full-damage";
import { rankCrafts, sayGain, sayRate } from "./gains";
import { baseOf } from "./pieces";
import { typicalOf } from "./typical";
import { useCraft } from "./use-craft";
import { useMoney } from "./useMoney";

/** A craft tried on every piece you wear, the best for its price first */
const props = defineProps<{
  slots: string[];
  /** undefined while its bases are tried */
  on: (slot: string) => { base: string; itemClass: string } | undefined;
  level: number;
  basePrice: number;
}>();
const emit = defineEmits<{ (e: "pick", slot: string): void }>();
const { fmtEx, rates } = useMoney();
const { scratchFor } = useCraft();
const cfg = computed(() => AppConfig().gloam);

/** a unique was chosen on purpose, so nothing is crafted in its place */
const isUnique = (slot: string) =>
  cfg.value.worn.find((w) => w.slot === slot)?.rarity === "Unique";
const able = computed(() => props.slots.filter((s) => !isUnique(s)));

interface Plan {
  slot: string;
  base: string;
  ex: number;
  like: string[][];
}
const asked = shallowRef(false);
const plans = shallowRef<Plan[]>([]);
const todo = shallowRef<string[]>([]);
let timer: ReturnType<typeof setTimeout> | undefined;
function stop() {
  clearTimeout(timer);
  asked.value = false;
  plans.value = [];
  todo.value = [];
}
onUnmounted(stop);
watch(
  () => [
    cfg.value.charId,
    JSON.stringify(cfg.value.worn),
    props.level,
    props.basePrice,
  ],
  stop,
);

function start() {
  asked.value = true;
  plans.value = [];
  todo.value = [...able.value];
  timer = setTimeout(next, 50);
}
/** one at a time, so the page keeps answering in between */
function next() {
  const [slot, ...rest] = todo.value;
  if (!slot) return;
  const at = props.on(slot);
  if (!at) {
    timer = setTimeout(next, 300);
    return;
  }
  const { base, itemClass } = at;
  const level = Math.min(100, Math.max(1, Math.round(props.level) || 1));
  const plan =
    base && scratchFor(base, itemClass, level, slot, props.basePrice);
  if (plan && plan.ways.length)
    plans.value = [
      ...plans.value,
      { slot, base, ex: plan.ways[0].total, like: plan.like ?? [] },
    ];
  todo.value = rest;
  timer = setTimeout(next, 50);
}

const tried = computed(() =>
  plans.value.map((p) => ({
    ...p,
    typical: typicalOf(
      cfg.value,
      p.slot,
      p.base,
      baseOf(p.base)?.implicits ?? [],
      p.like,
    ),
  })),
);
const left = computed(
  () =>
    todo.value.length +
    tried.value.filter((t) => t.typical === undefined).length,
);
const rows = computed(() =>
  rankCrafts(
    tried.value.flatMap(({ typical, ...p }) =>
      typical ? [{ ...p, gain: typical.mean }] : [],
    ),
  ),
);
const sayLeftOut = computed(() => {
  const unique = props.slots.some(isUnique);
  const worse = able.value.length - rows.value.length;
  return [
    worse
      ? "Pieces that aren't listed gain nothing clear from a craft, or cost you too much on one side."
      : "",
    unique ? "Uniques are left as they are." : "",
  ]
    .filter(Boolean)
    .join(" ");
});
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
