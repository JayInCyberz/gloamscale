<template>
  <div class="page-cols flex flex-col gap-5">
    <div class="flex flex-col gap-5">
      <tonight-plan :farms="farms" :xp="xp" />
      <section>
        <div class="mb-1 flex flex-wrap items-baseline gap-x-4">
          <h3 class="font-poe-sc text-lg text-gray-100">Do next</h3>
          <span class="tnum text-gray-400"
            >Level {{ cfg.level }}
            <span
              v-for="el in ELEMENTS"
              :key="el"
              class="ml-3 whitespace-nowrap"
              :class="{
                'text-red-400':
                  cfg.res[el] != null && cfg.res[el]! < goalOf(el),
              }"
              >{{ el }}
              {{ cfg.res[el] == null ? "?" : `${cfg.res[el]}%` }}</span
            ></span
          >
          <button class="btn" data-test="stats-edit" @click="typing = !typing">
            {{ typing ? "Done" : "Edit" }}
          </button>
        </div>
        <div v-if="typing" class="mb-2 flex flex-wrap gap-3 text-gray-400">
          <label
            >Level
            <input
              :value="cfg.level"
              type="number"
              min="1"
              max="100"
              :class="$style.num"
              data-test="stats-level"
              @change="setLevel(typed($event))"
          /></label>
          <label v-for="el in ELEMENTS" :key="el"
            >{{ el }} %
            <input
              :value="cfg.res[el] ?? ''"
              type="number"
              placeholder="?"
              :class="$style.num"
              :data-test="`stats-${el}`"
              @change="setRes(el, typed($event))"
          /></label>
          <label
            >highest waystone tier
            <input
              :value="cfg.farmTier ?? ''"
              type="number"
              min="0"
              max="16"
              :placeholder="String(tier)"
              :class="$style.num"
              @change="setTier(typed($event))"
          /></label>
        </div>
        <ol>
          <li v-for="r in rows" :key="r.id">
            <button :class="$style.row" :data-row="r.id" @click="go(r.to)">
              <span
                class="w-20 shrink-0"
                :class="r.now ? 'text-ember-400' : 'text-gray-500'"
                >{{ r.about }}</span
              >
              <span class="min-w-0 flex-1">
                <span class="tnum block text-base leading-snug text-gray-100">{{
                  r.title
                }}</span>
                <span class="tnum block leading-snug text-gray-400">{{
                  r.why
                }}</span>
              </span>
              <i class="fas fa-chevron-right text-xs text-gray-600" />
            </button>
          </li>
        </ol>
        <p v-if="treeFailed" class="mt-1 text-red-400">
          The passive tree did not load, so your next points are missing here.
          <button class="btn" @click="tree.open()">Try again</button>
        </p>
      </section>
    </div>

    <section :class="$style.index">
      <div v-for="g in INDEX" :key="g.name">
        <h3 class="font-poe-sc mb-1 text-lg text-gray-100">{{ g.name }}</h3>
        <button
          v-for="l in g.links"
          :key="l.name"
          :class="$style.link"
          @click="go(l.to)"
        >
          <span class="block text-gray-200">{{ l.name }}</span>
          <span class="block text-gray-500">{{ l.hint }}</span>
        </button>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, shallowRef, watch } from "vue";
import { AppConfig, saveConfig } from "../Config";
import { useClientLog } from "../client-log/client-log";
import { pickFor, planFor, TREES } from "./atlas";
import { Element, ELEMENTS } from "./config";
import { bestTier, rankFarms } from "./farms";
import { compareBuild } from "./guide";
import { homeRows, INDEX } from "./home";
import { go } from "./nav";
import { isOn } from "./plan";
import TonightPlan from "./TonightPlan.vue";
import { goalOf, suggest } from "./suggest";
import { inOrder } from "./tree";
import { usePatch } from "./use-patch";
import { useProfiles } from "./use-profiles";
import { useMoney } from "./useMoney";
import { useSales } from "./use-sales";
import { useGoals } from "./use-goals";
import { useAtlas } from "./use-atlas";
import { useTree } from "./use-tree";
import { advise } from "./xp";

const cfg = computed(() => AppConfig().gloam);
const { toEx, fmtEx } = useMoney();
const { asked } = useProfiles();
const game = usePatch();
const { steps: goals } = useGoals();
const { open: sales, now } = useSales();

// ---- typed in, for when nothing reads them for you
const typing = shallowRef(false);
const { setPlayerLevel } = useClientLog();
const typed = (e: Event) => {
  const t = (e.target as HTMLInputElement).value.trim();
  const n = Math.round(Number(t));
  return t === "" || !Number.isFinite(n) ? null : n;
};
const within = (n: number, low: number, high: number) =>
  Math.max(low, Math.min(high, n));
function setLevel(n: number | null) {
  if (n == null) return;
  cfg.value.level = within(n, 1, 100);
  setPlayerLevel(cfg.value.level);
  saveConfig();
}
function setRes(el: Element, n: number | null) {
  cfg.value.res[el] = n == null ? null : within(n, -200, 90);
  saveConfig();
}
function setTier(n: number | null) {
  cfg.value.farmTier = n == null ? null : within(n, 0, 16);
  saveConfig();
}

// the map is big, so it loads only when there is a build to follow
const tree = useTree();
watch(
  () => cfg.value.targetTree != null,
  (follows) => {
    if (follows) tree.open();
  },
  { immediate: true },
);
const treeFailed = computed(
  () => cfg.value.targetTree != null && tree.failed.value,
);
const passive = computed(() => {
  const plan = tree.plan.value;
  if (!plan) return null;
  const [s] = inOrder(plan.steps.filter((x) => x.lane !== "asc"));
  return s
    ? {
        name: tree.about(s.goal).name,
        points: tree.pointsOf(s.cost),
        why: tree.whyOf(s),
      }
    : ("done" as const);
});

const tier = computed(() => bestTier(cfg.value));
const atlas = useAtlas();
watch(
  () => tier.value > 0,
  (maps) => {
    if (maps) atlas.open();
  },
  { immediate: true },
);
const atlasNext = computed(() => {
  // the farm's own tree first; it has its own points
  const own = atlas.farmTree.value;
  for (const id of own ? [own, "main" as const] : ["main" as const]) {
    const [s] = atlas.plan(id);
    if (!s) continue;
    const where = id === "main" ? "main tree" : `${TREES[id]} tree`;
    const pick = pickFor(planFor(atlas.farm.value.id, id), s.node);
    const what = pick
      ? `Choose ${pick.n}`
      : s.goal === s.node
        ? "It comes next"
        : `On the way to ${s.goal.n}`;
    return {
      name: s.node.n,
      tree: where,
      why: `${what}. For ${atlas.farm.value.name}.`,
    };
  }
  return null;
});
const farms = computed(() =>
  rankFarms({
    tier: tier.value,
    res: cfg.value.res,
    budgetEx: cfg.value.budgetEx || 0,
    toEx,
  }),
);
const xp = computed(() => advise(cfg.value.level, tier.value || 16));
/** the plan above has these already */
const inPlan = (id: string) =>
  id === "sales" ||
  id === "farm" ||
  (id === "upgrade" && cfg.value.plan?.aim !== "money");
const rows = computed(() =>
  homeRows({
    cfg: cfg.value,
    asked: asked.value,
    now: now.value,
    sales: sales.value,
    upgrades: suggest(cfg.value),
    passive: passive.value,
    build: compareBuild(cfg.value)?.todo ?? [],
    tier: tier.value,
    atlas: atlasNext.value,
    farms: farms.value,
    xp: xp.value.text,
    fmtEx,
    goal: goals.value[0],
    changed: game.kept.value ? game.forYou.value.length : null,
  }).filter((r) => !isOn(cfg.value.plan, now.value) || !inPlan(r.id)),
);
</script>

<style lang="postcss" module>
.num {
  width: 4.5rem;
  @apply rounded border border-gray-700 bg-gray-900 px-2 py-0.5 text-center text-gray-100;
}
.row {
  @apply flex w-full items-center gap-3 border-t border-gray-700 px-1 py-2 text-left;
  &:hover {
    @apply bg-gray-900;
  }
}
.index {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr));
  @apply gap-4 border-t border-gray-700 pt-4;
  @container page (min-width: 1200px) {
    @apply border-t-0 pt-0;
  }
}
.link {
  @apply -mx-1 block w-full rounded px-1 py-1 text-left leading-tight;
  &:hover {
    @apply bg-gray-900;
  }
}
</style>
