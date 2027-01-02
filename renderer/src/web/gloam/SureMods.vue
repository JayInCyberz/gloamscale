<template>
  <section v-if="all.length" data-test="sure-mods">
    <button
      class="flex items-baseline gap-2 text-left"
      :aria-expanded="open"
      data-test="sure-open"
      @click="open = !open"
    >
      <i
        class="fas fa-chevron-right text-xs text-gray-500"
        :class="{ 'rotate-90': open }"
      />
      <b class="text-gray-100">A mod that always lands?</b>
      <span class="tnum text-gray-400">{{ summary }}</span>
    </button>
    <div v-if="open" class="mt-1 flex flex-col gap-2 leading-snug">
      <p class="text-gray-300">
        On a rare item each of these takes out one mod at random and puts its
        own on, every time. So use one early, while the item still has a mod you
        can spare. An Omen of Sinistral Crystallisation makes it take a prefix,
        a Dextral one a suffix.
      </p>
      <table v-if="good.length" class="tnum w-full">
        <tr
          v-for="m in good"
          :key="m.name"
          class="border-t border-gray-700"
          data-test="sure-row"
        >
          <td class="py-1 pr-3 text-gray-100">{{ m.name }}</td>
          <td class="pr-3 text-gray-300">{{ m.lines.join(", ") }}</td>
          <td class="pr-3 text-green-400">{{ m.say }}</td>
          <td class="whitespace-nowrap text-right text-gray-400">
            {{ m.ex ? fmtEx(m.ex) : "no price" }}
          </td>
        </tr>
      </table>
      <p v-else-if="left" class="text-gray-400">
        Trying each of them on your build.
      </p>
      <p v-else class="text-gray-400">
        None of them does something for your build that the numbers can show.
      </p>
      <p v-if="rest.length && !left" class="text-gray-500">
        Without a number for your build:
        {{ rest.map((m) => `${m.name} (${m.lines.join(", ")})`).join("; ") }}.
      </p>
      <p v-if="off.length" class="text-gray-500" data-test="sure-off">
        Not beside what this piece has, because an item holds one mod of a
        family:
        {{ off.map((m) => `${m.name} (it has ${m.by})`).join("; ") }}.
      </p>
    </div>
  </section>
</template>

<script setup lang="ts">
// Perfect and special essences and Alloys for this kind of item, what they do
// most for your build first
import { computed, shallowRef } from "vue";
import { AppConfig } from "../Config";
import { sureMods } from "./craft";
import { keptOff } from "./aim";
import { both, sayGain } from "./gains";
import { linesWorth, SEEN } from "./line-gains";
import { ofThePiece } from "./material";
import { itemClassOf } from "./pieces";
import { modOn } from "./sure";
import { useCraft } from "./use-craft";
import { useMoney } from "./useMoney";

const props = defineProps<{
  base: string;
  level: number;
  /** try them right away, for the line next to the heading */
  eager?: boolean;
  /** the piece itself: what changes its own numbers is tried on it */
  on?: { slot: string; text: string } | null;
}>();
const open = shallowRef(false);
const { ready } = useCraft();
const { itemEx, fmtEx } = useMoney();
const cfg = computed(() => AppConfig().gloam);

const all = computed(() =>
  ready.value ? sureMods(props.base, props.level) : [],
);
const keeps = computed(() =>
  props.on
    ? keptOff(props.base, itemClassOf(props.base), props.on.text)
    : () => undefined,
);
const off = computed(() =>
  all.value.flatMap((m) => {
    const by = keeps.value(m.group);
    return by ? [{ ...m, by }] : [];
  }),
);
const tried = computed(() =>
  (open.value || props.eager
    ? all.value.filter((m) => !keeps.value(m.group))
    : []
  ).map((m) => {
    const local = ofThePiece(m.kind, m.lines);
    const gain = !local
      ? linesWorth(cfg.value, m.lines)
      : props.on && cfg.value.character?.code
        ? modOn(cfg.value, props.on, m.lines)
        : null;
    return {
      ...m,
      gain: gain ?? null,
      waits: gain === undefined,
      ex: itemEx(m.name),
      say: gain ? sayGain(gain) : "",
    };
  }),
);
const left = computed(() => tried.value.some((m) => m.waits));
const good = computed(() =>
  tried.value
    .filter((m) => m.gain && both(m.gain) > SEEN)
    // of those that do the same, the cheapest
    .sort(
      (a, b) =>
        Math.round(50 * both(b.gain!)) - Math.round(50 * both(a.gain!)) ||
        (a.ex ?? Infinity) - (b.ex ?? Infinity),
    ),
);
const rest = computed(() =>
  tried.value.filter((m) => !m.gain || Math.abs(both(m.gain)) <= SEEN),
);
const summary = computed(() => {
  const [best] = good.value;
  if (best && !left.value)
    return `${best.name}: ${best.say}${best.ex ? `, ${fmtEx(best.ex)}` : ""}`;
  return `${all.value.length} of them for this kind of item`;
});
</script>
