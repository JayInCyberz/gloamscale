<template>
  <div class="page-cols flex flex-col gap-5">
    <div class="flex flex-col gap-5">
      <now-box />
      <ask-box @ask="(text) => show({ tab: 'character', view: 'ask' }, text)" />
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
                'text-red-400': res[el] != null && res[el]! < goalOf(el),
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
          <li v-for="r in listed" :key="r.id">
            <button :class="$style.row" :data-row="r.id" @click="go(r.to)">
              <item-art :named="PAGE_ART[keyOf(r.to)]" :size="2.25" quiet />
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
        <button
          v-if="rows.length > listed.length || all"
          class="mt-1 px-1 text-gray-400 underline hover:text-gray-100"
          data-test="rows-more"
          @click="all = !all"
        >
          {{ all ? "Show less" : `Show ${rows.length - listed.length} more` }}
        </button>
        <p v-if="treeFailed" class="mt-1 text-red-400">
          The passive tree did not load, so your next points are missing here.
          <button class="btn" @click="tree.open()">Try again</button>
        </p>
      </section>
    </div>

    <div class="flex flex-col gap-5">
      <app-news />
      <section data-test="quick">
        <h3 class="font-poe-sc mb-1 text-lg text-gray-100">Your pages</h3>
        <div :class="$style.quick">
          <div v-for="p in quick" :key="p.key" :class="$style.card">
            <button
              class="flex min-w-0 flex-1 items-center gap-2.5 p-2 text-left"
              :data-page="p.key"
              @click="go(p.to)"
            >
              <item-art :named="PAGE_ART[p.key]" :size="2.75" quiet />
              <span class="min-w-0 flex-1">
                <span class="block text-base leading-snug text-gray-100"
                  >{{ p.name
                  }}<span
                    v-if="badges[p.key]"
                    class="tnum ml-2 text-ember-400"
                    >{{ badges[p.key] }}</span
                  ></span
                >
                <span class="block leading-snug text-gray-400">{{
                  p.hint
                }}</span>
              </span>
            </button>
            <button
              class="self-start p-2 text-xs"
              :class="
                isPinned(p.key)
                  ? 'text-ember-400'
                  : 'text-gray-600 hover:text-gray-100'
              "
              :title="isPinned(p.key) ? 'Unpin' : 'Keep it here'"
              :aria-label="`${isPinned(p.key) ? 'Unpin' : 'Pin'} ${p.name}`"
              :aria-pressed="isPinned(p.key)"
              @click="pin(p.key)"
            >
              <i class="fas fa-thumbtack" />
            </button>
          </div>
        </div>
        <p class="mt-1 text-gray-500">
          The ones you pinned, then those you used last. Ctrl + K finds any
          page, item, gem, passive or boss by name.
        </p>
      </section>

      <details :class="$style.all" data-test="all-pages">
        <summary>All pages</summary>
        <div :class="$style.index">
          <div v-for="a in areas" :key="a.id">
            <h3 class="font-poe-sc mb-1 text-lg text-gray-100">
              {{ a.name }}
            </h3>
            <template v-for="g in a.groups" :key="g.name">
              <button
                v-for="p in g.pages"
                :key="p.key"
                :class="$style.link"
                :title="p.hint"
                @click="go(p.to)"
              >
                {{ p.name }}
              </button>
            </template>
          </div>
        </div>
      </details>
    </div>
  </div>
</template>

<script setup lang="ts">
import { needRes, playOf } from "./style";
import ItemArt from "@/web/ui/ItemArt.vue";
import { computed, onMounted, shallowRef, watch, watchEffect } from "vue";
import { AppConfig, saveConfig } from "../Config";
import { useClientLog } from "../client-log/client-log";
import { pickFor, planFor, TREES } from "./atlas";
import { Element, ELEMENTS } from "./config";
import { bestTier, xpLimit } from "./farms";
import { useFarms } from "./use-farms";
import { homeRows } from "./home";
import { skillsOf } from "./full-damage";
import { fallsShort } from "./suggest";
import { go, keyOf, PAGE_ART, show } from "./nav";
import AskBox from "./AskBox.vue";
import { isOn, runeTrip } from "./plan";
import NowBox from "./NowBox.vue";
import AppNews from "./AppNews.vue";
import TonightPlan from "./TonightPlan.vue";
import { goalOf, isFree, suggest } from "./suggest";
import { inOrder } from "./tree";
import { useNotes } from "./use-notes";
import { usePatch } from "./use-patch";
import { useBuildCheck } from "./use-build-check";
import { useProfiles } from "./use-profiles";
import { useMoney } from "./useMoney";
import { useSales } from "./use-sales";
import { useGoals } from "./use-goals";
import { useAtlas } from "./use-atlas";
import { useEndgame } from "./use-endgame";
import { useNav } from "./use-nav";
import { useOffers } from "./use-offers";
import { useTree } from "./use-tree";
import { advise } from "./xp";

const cfg = computed(() => AppConfig().gloam);
const res = computed(() => needRes(cfg.value));
// so that it can name what is switched off, and not say "something", and which
// of your gems is worth a higher level
watchEffect(() => {
  const first = () => suggest(cfg.value)[0]?.id ?? "";
  if (fallsShort(cfg.value) || first().startsWith("gem-")) skillsOf(cfg.value);
});
const { fmtEx, itemEx } = useMoney();
const { asked } = useProfiles();
const { found: buildCheck } = useBuildCheck();
const game = usePatch();
const notes = useNotes();
onMounted(notes.load);
const { steps: goals } = useGoals();
const { open: sales, now } = useSales();
const { areas, badges, quick, isPinned, pin } = useNav();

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
    const pick = pickFor(
      planFor(atlas.farm.value.id, id),
      s.node,
      endgame.frail.value,
    );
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
const endgame = useEndgame();
const pathNext = computed(() => {
  const { path, next, why } = endgame.focus.value;
  return next
    ? {
        name: path.name,
        step: next.step.text,
        why: next.missing.length ? `First: ${next.missing.join(", ")}.` : why,
      }
    : null;
});
const farms = useFarms();
const xp = computed(() =>
  advise(cfg.value.level, tier.value || 16, xpLimit(needRes(cfg.value))),
);
/** the plan above has these already */
const inPlan = (id: string) =>
  id === "sales" ||
  id === "farm" ||
  (id === "upgrade" && cfg.value.plan?.aim !== "money");
const { steps: upgrades, lives } = useOffers();
/** taking a buff out is no trip to the market */
const toBuy = computed(() => upgrades.value.filter((u) => !isFree(u)));
const rows = computed(() =>
  homeRows({
    cfg: cfg.value,
    asked: asked.value,
    now: now.value,
    sales: sales.value,
    upgrades: upgrades.value,
    trip: playOf(cfg.value).ssf
      ? null
      : runeTrip(toBuy.value, itemEx, fmtEx, lives.value),
    passive: passive.value,
    build: buildCheck.value?.todo ?? [],
    tier: tier.value,
    atlas: atlasNext.value,
    path: pathNext.value,
    farms: farms.value,
    xp: xp.value.text,
    fmtEx,
    goal: goals.value[0],
    goalsLeft: goals.value.length - 1,
    changed: game.kept.value ? game.forYou.value.length : null,
    notes: notes.unread.value,
  }).filter((r) => !isOn(cfg.value.plan, now.value) || !inPlan(r.id)),
);
/** the first few, and everything that can't wait */
const FIRST = 4;
const all = shallowRef(false);
const listed = computed(() =>
  // one hidden line would take as much room as the button that shows it
  all.value || rows.value.length <= FIRST + 1
    ? rows.value
    : rows.value.filter((r, i) => i < FIRST || r.now),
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
.quick {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(16rem, 1fr));
  @apply gap-2;
}
.card {
  @apply flex rounded border border-gray-700;
  &:hover {
    @apply border-ember-600 bg-gray-900;
  }
}
.all summary {
  @apply w-max cursor-pointer text-gray-300;
  &:hover {
    @apply text-gray-100;
  }
}
.index {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr));
  @apply mt-3 gap-4;
}
.link {
  @apply block w-full py-1 text-left leading-tight text-gray-300;
  &:hover {
    @apply text-ember-400;
  }
}
</style>
