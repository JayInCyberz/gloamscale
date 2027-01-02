<template>
  <section v-if="all.length" data-test="bone-mods">
    <button
      class="flex items-baseline gap-2 text-left"
      :aria-expanded="open"
      data-test="bone-open"
      @click="open = !open"
    >
      <i
        class="fas fa-chevron-right text-xs text-gray-500"
        :class="{ 'rotate-90': open }"
      />
      <b class="text-gray-100">What only an Abyss bone brings?</b>
      <span class="tnum text-gray-400">{{ summary }}</span>
    </button>
    <div v-if="open" class="mt-1 flex flex-col gap-2 leading-snug">
      <p class="text-gray-300">
        {{ aOrAn(bone).replace(/^a/, "A") }}{{ bonePrice }} adds one hidden mod
        to a rare item. At the Well of Souls you pick one of three, and these
        can be among them. Take one of these when it is offered.
        {{
          omened
            ? "An omen makes sure that one of the three is from the lord it names."
            : "No omen asks for them on this kind of piece, so it is luck."
        }}
      </p>
      <table v-if="good.length" class="tnum w-full">
        <tr
          v-for="m in good"
          :key="m.lines[0]"
          class="border-t border-gray-700"
          data-test="bone-row"
        >
          <td class="py-1 pr-3 text-gray-100">{{ m.lines.join(", ") }}</td>
          <td class="pr-3 text-green-400">{{ m.say }}</td>
          <td class="text-right text-gray-400">
            {{ m.omen ?? m.lord }}
            <span v-if="m.omen" class="block">{{
              m.ex ? fmtEx(m.ex) : "no price"
            }}</span>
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
        {{
          (more ? rest : rest.slice(0, FEW))
            .map((m) => m.lines.join(", "))
            .join("; ")
        }}{{ more || rest.length <= FEW ? "." : "" }}
        <button
          v-if="!more && rest.length > FEW"
          class="underline hover:text-gray-100"
          @click="more = true"
        >
          and {{ rest.length - FEW }} more
        </button>
      </p>
      <p v-if="off.length" class="text-gray-500" data-test="bone-off">
        Not beside what this piece has, because an item holds one mod of a
        family:
        {{
          off.map((m) => `${m.lines.join(", ")} (it has ${m.by})`).join("; ")
        }}.
      </p>
    </div>
  </section>
</template>

<script setup lang="ts">
// The mods of the Abyss lords for this kind of item, what they do most for your
// build first, and the omen that asks for them
import { computed, shallowRef } from "vue";
import { AppConfig } from "../Config";
import { boneMods, boneOf } from "./craft";
import { keptOff } from "./aim";
import { both, sayGain } from "./gains";
import { linesWorth, SEEN } from "./line-gains";
import { ofThePiece } from "./material";
import { itemClassOf } from "./pieces";
import { modOn } from "./sure";
import { useCraft } from "./use-craft";
import { useMoney } from "./useMoney";
import { aOrAn } from "./words";

const props = defineProps<{
  base: string;
  level: number;
  /** try them right away, for the line next to the heading */
  eager?: boolean;
  /** the piece itself: what changes its own numbers is tried on it */
  on?: { slot: string; text: string } | null;
}>();
const FEW = 6;
const open = shallowRef(false);
const more = shallowRef(false);
const { ready } = useCraft();
const { itemEx, fmtEx } = useMoney();
const cfg = computed(() => AppConfig().gloam);

const all = computed(() =>
  ready.value ? boneMods(props.base, props.level) : [],
);
const omened = computed(() => all.value.some((m) => m.omen));
const bone = computed(() => `Preserved ${boneOf(all.value[0].kind)}`);
const bonePrice = computed(() => {
  const ex = itemEx(bone.value);
  return ex ? ` (${fmtEx(ex)})` : "";
});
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
      ex: m.omen ? itemEx(m.omen) : null,
      say: gain ? sayGain(gain) : "",
    };
  }),
);
const left = computed(() => tried.value.some((m) => m.waits));
const good = computed(() =>
  tried.value
    .filter((m) => m.gain && both(m.gain) > SEEN)
    .sort((a, b) => both(b.gain!) - both(a.gain!)),
);
const rest = computed(() =>
  tried.value.filter((m) => !m.gain || Math.abs(both(m.gain)) <= SEEN),
);
const summary = computed(() => {
  const [best] = good.value;
  if (best && !left.value) return `${best.lines.join(", ")}: ${best.say}`;
  return `${all.value.length} mods for this kind of item`;
});
</script>
