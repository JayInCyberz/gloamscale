<template>
  <div class="flex flex-col gap-4">
    <p v-if="stale" class="rounded bg-ember-900 p-2 text-gray-100">
      These guides are more than three weeks old. Check a source for patch
      changes before you spend points.
    </p>
    <div>
      <h3 class="font-poe-sc mb-1 text-lg text-gray-100">Your farm</h3>
      <div class="flex flex-wrap gap-1.5" data-test="atlas-farms">
        <button
          v-for="f in FARMS"
          :key="f.id"
          :aria-pressed="f.id === farm.id"
          :class="[$style.chip, { [$style.on]: f.id === farm.id }]"
          @click="pickFarm(f.id)"
        >
          {{ f.name }}
        </button>
      </div>
      <p v-if="note" class="mt-1.5 leading-snug text-gray-400">{{ note }}</p>
    </div>

    <p v-if="failed" class="text-red-400" data-test="atlas-error">
      The atlas tree did not load.
      <button class="btn" @click="atlas.open()">Try again</button>
    </p>
    <template v-if="data && tree">
      <div
        class="flex flex-wrap gap-1 border-b border-gray-700 pb-2"
        role="tablist"
      >
        <button
          v-for="id in tabs"
          :key="id"
          role="tab"
          :aria-selected="id === shown"
          :class="[$style.view, { [$style.on]: id === shown }]"
          @click="shown = id"
        >
          {{ TREES[id] }}
          <span class="tnum text-gray-500"
            >{{ atlas.taken(id).size }}/{{ data[id].size }}</span
          >
        </button>
      </div>

      <div :class="[$style.cols, { [$style.tall]: shown === 'main' }]">
        <section class="min-w-0">
          <h3 class="font-poe-sc text-lg text-gray-100">Take next</h3>
          <p class="mb-1 leading-snug text-gray-400">
            Tick a point once you have it in the game. Points you had already:
            click them on the map. The game gives no points back.
          </p>
          <p v-if="!steps.length" class="py-2 text-gray-100">
            Nothing left to take here.
          </p>
          <ol>
            <li
              v-for="(s, i) in list"
              :key="s.node.i"
              :class="$style.step"
              data-test="atlas-step"
              @pointerenter="over = s.node"
              @pointerleave="over = null"
            >
              <button
                :class="$style.tick"
                :aria-label="`I have ${s.node.n}`"
                title="I have it"
                @click="atlas.toggle(shown, s.node.i)"
              >
                {{ i + 1 }}
              </button>
              <div class="min-w-0 flex-1 leading-snug">
                <p class="text-gray-100">{{ s.node.n }}</p>
                <p v-if="s.node.o" class="text-gray-300">
                  <template v-if="pick(s)"
                    >Choose <b class="text-ember-400">{{ pick(s)!.n }}</b>:
                    {{ pick(s)!.s
                    }}<span v-if="safer(s)" class="text-gray-400">
                      Safer while your resistances are low. The guide's pick is
                      {{ safer(s) }}, and you can switch any time.</span
                    ></template
                  >
                  <template v-else
                    >Your choice: {{ s.node.o.map((o) => o.n).join(", ") }}. You
                    can switch it any time.</template
                  >
                </p>
                <p v-else class="text-gray-400">
                  {{ whole(s.node.s ?? []).join(". ") }}
                </p>
                <p
                  v-if="whyOf(s.node.n)"
                  class="text-gray-300"
                  data-test="atlas-why"
                >
                  <b>Why.</b> {{ whyOf(s.node.n) }}
                </p>
                <p v-if="s.goal !== s.node" class="text-gray-500">
                  On the way to {{ s.goal.n }}
                </p>
                <p v-if="LOCKS[s.node.n]" class="text-gray-400">
                  {{ LOCKS[s.node.n] }}.
                  <button
                    class="text-gray-300 underline hover:text-gray-100"
                    @click="cfg.atlas.shut.push(s.node.i)"
                  >
                    Still locked for me
                  </button>
                </p>
              </div>
            </li>
          </ol>
          <button
            v-if="steps.length > SHORT"
            class="btn mt-2"
            @click="all = !all"
          >
            {{ all ? "Show fewer" : `Show all ${steps.length}` }}
          </button>
          <p v-if="shut.length" class="mt-2 text-gray-400">
            Left out as locked:
            <button
              v-for="n in shut"
              :key="n.i"
              class="mr-2 text-gray-300 underline hover:text-gray-100"
              title="It is open now"
              @click="reopen(n.i)"
            >
              {{ n.n }}
            </button>
            <template v-if="hidden"
              >{{ hidden }} more point{{ hidden > 1 ? "s" : "" }} sit behind
              {{ shut.length > 1 ? "them" : "it" }}.
            </template>
            Click one when it opens.
          </p>
        </section>

        <section :class="$style.side">
          <div class="mb-1 flex items-center gap-3 text-gray-400">
            <span><i :class="[$style.key, $style.have]" />Yours</span>
            <span><i :class="[$style.key, $style.next]" />Next</span>
            <div class="flex-1" />
            <button
              class="btn"
              :disabled="!atlas.before.value.length"
              data-test="atlas-undo"
              @click="atlas.undo()"
            >
              Undo
            </button>
          </div>
          <svg
            :viewBox="box"
            :class="$style.map"
            role="group"
            :aria-label="`${TREES[shown]} map`"
            data-test="atlas-map"
          >
            <line
              v-for="[a, b] in tree.edges"
              :key="`${a}-${b}`"
              :x1="tree.nodes.get(a)!.x"
              :y1="tree.nodes.get(a)!.y"
              :x2="tree.nodes.get(b)!.x"
              :y2="tree.nodes.get(b)!.y"
              :class="{ [$style.lit]: isMine(a) && isMine(b) }"
            />
            <g
              v-for="n in tree.nodes.values()"
              :key="n.i"
              :class="[
                $style.node,
                {
                  [$style.have]: mine.has(n.i) || n.k === 's',
                  [$style.next]: order.has(n.i),
                  [$style.over]: over?.i === n.i,
                  [$style.fixed]: n.k === 's' || n.k === 'f',
                },
              ]"
              :data-node="n.i"
              @pointerenter="over = n"
              @pointerleave="over = null"
              @click="click(n)"
            >
              <circle :cx="n.x" :cy="n.y" :r="n.k && n.k !== 'f' ? 62 : 36" />
              <text v-if="order.has(n.i)" :x="n.x" :y="n.y + 24">
                {{ order.get(n.i) }}
              </text>
            </g>
          </svg>
          <div :class="$style.about">
            <template v-if="over">
              <p class="text-gray-100">{{ over.n }}</p>
              <p v-for="s in whole(over.s ?? [])" :key="s">{{ s }}</p>
              <p v-if="whyOf(over.n)" class="text-gray-300">
                {{ whyOf(over.n) }}
              </p>
              <p v-for="o in over.o" :key="o.n">
                <span class="text-gray-200">{{ o.n }}</span>: {{ o.s }}
              </p>
              <p v-if="over.k === 'f'" class="text-gray-500">
                Free, so it is not counted.
              </p>
            </template>
            <p v-else class="text-gray-500">
              Point at a circle to read it. Click it to mark it as yours, along
              with the way there. Click it again to take the mark off.
            </p>
          </div>
        </section>
      </div>

      <div class="text-gray-500">
        <p>
          Tree from the game's data, version {{ data.version }} ({{
            data.date
          }}). The order follows the guides below. What they don't rank comes
          nearest first, big points before small ones, as this app's own rule of
          thumb.
        </p>
        <p :class="$style.sources">
          <a
            v-for="id in sources"
            :key="id"
            :href="ATLAS_SOURCES[id].url"
            target="_blank"
            >{{ ATLAS_SOURCES[id].name }}
            <span class="tnum text-gray-500">{{
              ageText(ATLAS_SOURCES[id].date)
            }}</span></a
          >
        </p>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { whole } from "./words";
import { computed, ref, shallowRef, watch } from "vue";
import { AppConfig } from "../Config";
import {
  ATLAS_SOURCES,
  AtlasNode,
  AtlasSource,
  atlasStale,
  AtlasStep,
  FARM_PLANS,
  LOCKS,
  pickFor,
  planFor,
  TreeId,
  TREES,
} from "./atlas";
import { whyOf } from "./endgame";
import { ageText, FARMS } from "./farms";
import { wanted } from "./nav";
import { useAtlas } from "./use-atlas";
import { useEndgame } from "./use-endgame";

const SHORT = 6;
const atlas = useAtlas();
atlas.open();
const { data, failed, farm, farmTree } = atlas;
const cfg = computed(() => AppConfig().gloam);
const stale = atlasStale();
const note = computed(() => FARM_PLANS[farm.value.id].note);

const { frail } = useEndgame();
const shown = ref<TreeId>(farmTree.value ?? "main");
/** opened from a path: show that path's tree, once */
watch(
  () => wanted.tree,
  (id) => {
    if (id in TREES) shown.value = id as TreeId;
    wanted.tree = "";
  },
  { immediate: true },
);
function pickFarm(id: string) {
  cfg.value.atlas.farm = id;
  shown.value = farmTree.value ?? "main";
}
/** the farm's own tree and the main one first */
const tabs = computed(() => {
  const first: TreeId[] = farmTree.value ? [farmTree.value, "main"] : ["main"];
  const rest = (Object.keys(TREES) as TreeId[]).filter(
    (x) => !first.includes(x),
  );
  return [...first, ...rest];
});

const tree = computed(() => data.value?.[shown.value]);
const mine = computed(() => atlas.taken(shown.value));
const isMine = (id: number) => mine.value.has(id) || id === tree.value!.start;
const plan = computed(() => planFor(farm.value.id, shown.value));
const steps = computed(() => atlas.plan(shown.value));
const all = ref(false);
const list = computed(() =>
  all.value ? steps.value : steps.value.slice(0, SHORT),
);
const order = computed(
  () => new Map(list.value.map((s, i) => [s.node.i, i + 1])),
);
const pick = (s: AtlasStep) => pickFor(plan.value, s.node, frail.value);
/** what the guide takes, where the app says something safer */
const safer = (s: AtlasStep) => {
  const guide = pickFor(plan.value, s.node)?.n;
  return guide === pick(s)?.n ? "" : guide;
};
const over = shallowRef<AtlasNode | null>(null);
function click(n: AtlasNode) {
  if (n.k !== "s" && n.k !== "f") atlas.toggle(shown.value, n.i);
}

const shut = computed(() =>
  cfg.value.atlas.shut.flatMap((id) => tree.value?.nodes.get(id) ?? []),
);
const hidden = computed(
  () =>
    tree.value!.size - mine.value.size - steps.value.length - shut.value.length,
);
function reopen(id: number) {
  cfg.value.atlas.shut = cfg.value.atlas.shut.filter((x) => x !== id);
}

const box = computed(() => {
  const all = [...tree.value!.nodes.values()];
  const xs = all.map((n) => n.x);
  const ys = all.map((n) => n.y);
  const pad = 90;
  const x = Math.min(...xs) - pad;
  const y = Math.min(...ys) - pad;
  return [x, y, Math.max(...xs) + pad - x, Math.max(...ys) + pad - y].join(" ");
});
const sources = computed((): AtlasSource[] => [
  ...new Set<AtlasSource>([
    ...plan.value.sources,
    "raiddex",
    ...(shown.value === "main" || shown.value === "abyss"
      ? (["abyss"] as const)
      : []),
  ]),
]);
</script>

<style lang="postcss" module>
.chip {
  @apply rounded border border-gray-700 px-2.5 py-1 leading-tight text-gray-400;
  &:hover {
    @apply text-gray-100;
  }
}
.view {
  @apply rounded px-2.5 py-1.5 leading-none text-gray-400;
  &:hover {
    @apply text-gray-100;
  }
}
.on {
  @apply bg-gray-700 text-gray-100;
}
.cols {
  @apply grid gap-5;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr);
}
.tall {
  grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr);
}
@media (max-width: 40rem) {
  .cols,
  .tall {
    grid-template-columns: minmax(0, 1fr);
  }
}
.step {
  @apply flex items-start gap-3 border-t border-gray-700 px-1 py-1.5;
}
.side {
  @apply sticky top-0 min-w-0 self-start;
}
.tick {
  @apply mt-0.5 h-6 w-6 shrink-0 rounded-full border text-sm leading-none;
  font-variant-numeric: tabular-nums;
  border-color: theme("colors.cold");
  color: theme("colors.cold");
  &:hover {
    background: theme("colors.cold");
    color: theme("colors.gray.900");
  }
}
.map {
  @apply w-full rounded;
  max-height: 32rem;
  background: theme("colors.gray.900");
  line {
    stroke: theme("colors.gray.700");
    stroke-width: 10;
  }
  .lit {
    stroke: theme("colors.ember.500");
    stroke-width: 20;
  }
}
.tall .map {
  max-height: 42rem;
}
.node {
  cursor: pointer;
  circle {
    fill: theme("colors.gray.700");
    stroke: theme("colors.gray.600");
    stroke-width: 10;
  }
  text {
    fill: theme("colors.gray.900");
    font-size: 72px;
    font-weight: 700;
    text-anchor: middle;
    pointer-events: none;
  }
  &.next circle {
    fill: theme("colors.cold");
    stroke: theme("colors.cold");
  }
  &.have circle {
    fill: theme("colors.ember.500");
    stroke: theme("colors.ember.500");
  }
  &.over circle,
  &:hover circle {
    stroke: theme("colors.gray.100");
    stroke-width: 18;
  }
  &.fixed {
    cursor: default;
  }
}
.key {
  @apply mr-1.5 inline-block h-3 w-3 rounded-full;
  &.have {
    background: theme("colors.ember.500");
  }
  &.next {
    background: theme("colors.cold");
  }
}
.about {
  @apply mt-1 leading-snug text-gray-400;
  min-height: 6rem;
}
.sources {
  @apply flex flex-wrap gap-x-4;
  a {
    @apply text-gray-300 underline;
    &:hover {
      @apply text-gray-100;
    }
  }
}
</style>
