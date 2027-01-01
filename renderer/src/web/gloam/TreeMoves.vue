<template>
  <section data-test="tree-moves">
    <h3 class="font-poe-sc mt-4 text-lg text-gray-100">Points to move</h3>
    <p class="leading-snug text-gray-400">
      Points of yours that do little where they are, and where they would do
      more.
    </p>
    <button
      v-if="!trying"
      class="btn mt-1"
      data-test="tree-moves-go"
      @click="trying = true"
    >
      Try my points on my build
    </button>
    <p v-else-if="engine.error" class="text-gray-400">{{ sayTrouble() }}</p>
    <p v-else-if="found.left" class="tnum text-gray-400">
      Trying them, {{ found.left }} to go.
    </p>
    <p v-else-if="!found.moves.length" class="text-gray-300">
      Nothing within five points of your tree is worth a move.
    </p>
    <template v-else>
      <div
        v-for="m in found.moves"
        :key="m.key"
        :class="[$style.move, { [$style.lit]: lit === m.key }]"
        data-test="tree-move"
        @click="$emit('show', m.key, [...m.off, ...m.on])"
      >
        <p class="text-gray-100">
          Take <b class="font-semibold">{{ nameOf(m.goal) }}</b>,
          {{ m.on.length }} {{ m.on.length === 1 ? "point" : "points" }}
        </p>
        <p class="leading-snug text-gray-300">Give up {{ names(m.off) }}</p>
        <p class="tnum leading-snug text-green-400">{{ upper(m.say) }}</p>
        <template v-if="lit === m.key">
          <p
            v-for="line in statsOf(m.goal)"
            :key="line"
            class="leading-snug text-gray-300"
          >
            {{ line }}
          </p>
          <p class="leading-snug text-gray-400">
            On the map: give back {{ span(1, m.off.length) }}, then take
            {{ span(m.off.length + 1, m.off.length + m.on.length) }}.
          </p>
          <p v-if="m.inBuild" class="leading-snug text-gray-400">
            {{ m.inBuild }} of the {{ m.off.length }} you give up
            {{ m.inBuild === 1 ? "is" : "are" }} in the build you follow.
          </p>
          <button
            class="btn mt-1"
            data-test="tree-moved"
            @click.stop="$emit('done', m.off, m.on)"
          >
            I moved them
          </button>
        </template>
      </div>
      <p class="mt-1 leading-snug text-gray-500">
        <template v-if="found.all"
          ><span class="tnum text-green-400"
            >All of them: {{ found.all }}.</span
          >
          Go from the top; each counts on those above it. </template
        >Giving points back costs gold.
      </p>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, shallowRef } from "vue";
import { AppConfig } from "../Config";
import type { PointSwap } from "@ipc/engine";
import type { TreeSpec } from "./config";
import {
  attributesOf,
  engine,
  othersGain,
  pointsAdd,
  sayTrouble,
} from "./full-damage";
import { both, type Gain, sayGain } from "./gains";
import { spareAttrs } from "./suggest";
import { bestNear, classOf, describe, nearPoints, TreeData } from "./tree";
import { cutsOf, lossOf, Move, movesFor, SLACK } from "./tree-move";

const props = defineProps<{
  data: TreeData;
  mine: TreeSpec;
  target: TreeSpec | null;
  lit: string;
}>();
defineEmits<{
  (e: "show", key: string, path: number[]): void;
  (e: "done", off: number[], on: number[]): void;
}>();

const lay = (path: number[]) => path.map((id): [number, number] => [id, 0]);
const trying = shallowRef(false);
const cfg = computed(() => AppConfig().gloam);
const spare = computed(() =>
  spareAttrs(cfg.value, attributesOf(cfg.value) ?? undefined),
);
const cuts = computed(() =>
  trying.value ? cutsOf(props.data, props.mine, spare.value) : [],
);
const near = computed(() =>
  trying.value
    ? nearPoints(props.data, props.mine).filter((p) =>
        p.path.every((id) => props.data.nodes.get(id)!.kind !== "k"),
      )
    : [],
);

/** asked for together, so that the engine gets them in one go */
function gainOf(swap: PointSwap): Gain | undefined {
  const damage = pointsAdd(cfg.value, swap);
  const survival = pointsAdd(cfg.value, swap, false, "pointsGuard");
  return damage === undefined || survival === undefined
    ? undefined
    : { damage, survival, whole: true };
}
/** a move has to bring this much to be worth the gold and the bother */
const WORTH_IT = 0.01;
const shareOf = (g: Gain, sign = 1) => ({
  damage: sign * (g.damage ?? 0),
  survival: sign * (g.survival ?? 0),
});

const found = computed(() => {
  const wait = (left: number) => ({ left, moves: [], all: "" });
  if (attributesOf(cfg.value) === undefined) return wait(1);
  // each of your points alone; they are put together further down
  const ids = [...new Set(cuts.value.flatMap((c) => c.ids))];
  const own = new Map(ids.map((id) => [id, gainOf({ off: [id] })]));
  const adds = near.value.map((p) => ({
    ...p,
    gain: gainOf({ on: lay(p.path) }),
  }));
  const waiting = [...own.values(), ...adds.map((a) => a.gain)].filter(
    (x) => !x,
  ).length;
  if (waiting) return wait(waiting);
  const list = movesFor(
    props.data,
    props.mine,
    spare.value,
    cuts.value.map((cut) => ({
      cut,
      loss: lossOf(cut, (id) => shareOf(own.get(id)!, -1)),
    })),
    bestNear(
      adds.map((p) => ({ ...p, more: both(p.gain!) })),
      8,
    ).map((p) => ({ ...p, gain: shareOf(p.gain!) })),
  );
  // what each adds on top of the ones before it
  const kept: Array<Move & { gain: Gain }> = [];
  let sofar: Gain = { damage: 0, survival: 0, whole: true };
  for (const m of list) {
    const all = [...kept, m];
    const gain = gainOf({
      on: lay(all.flatMap((x) => x.on)),
      off: all.flatMap((x) => x.off),
    });
    const rest = othersGain(cfg.value, { on: lay(m.on), off: m.off });
    if (!gain || rest === undefined) return wait(list.length - list.indexOf(m));
    const over = (a: number | null, b: number | null) =>
      (1 + (a ?? 0)) / (1 + (b ?? 0)) - 1;
    // another strong skill of yours may live on what you give up
    if (rest < -2 * SLACK) continue;
    const more: Gain = {
      damage: over(gain.damage, sofar.damage),
      survival: over(gain.survival, sofar.survival),
      whole: true,
    };
    if (
      both(more) < WORTH_IT ||
      Math.min(more.damage!, more.survival!) < -2 * SLACK
    )
      continue;
    kept.push({ ...m, gain: more });
    sofar = gain;
  }
  return {
    left: 0,
    all: kept.length > 1 ? sayGain(sofar) : "",
    moves: kept.map((m) => ({
      ...m,
      key: `move${m.goal}`,
      say: sayGain(m.gain),
      inBuild: m.off.filter((id) => props.target?.nodes.includes(id)).length,
    })),
  };
});

const about = (id: number) =>
  describe(
    props.data.nodes.get(id)!,
    classOf(props.data, props.mine).name,
    props.mine,
  );
const nameOf = (id: number) => about(id).name;
const statsOf = (id: number) => about(id).stats;
function names(ids: number[]) {
  const count = new Map<string, number>();
  for (const id of ids) count.set(nameOf(id), (count.get(nameOf(id)) ?? 0) + 1);
  return [...count].map(([n, x]) => (x > 1 ? `${x} × ${n}` : n)).join(", ");
}
const span = (a: number, b: number) => (a === b ? `${a}` : `${a} to ${b}`);
const upper = (s: string) => s && s[0].toUpperCase() + s.slice(1);
</script>

<style lang="postcss" module>
.move {
  cursor: pointer;
  border-left: 3px solid transparent;
  @apply border-t border-gray-700 px-2 py-1;
  border-left-color: transparent;
  &:hover {
    @apply bg-gray-700;
  }
  &.lit {
    @apply bg-gray-900;
    border-left-color: theme("colors.ember.500");
  }
}
</style>
