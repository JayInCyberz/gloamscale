<template>
  <div class="flex flex-col gap-4">
    <div class="flex gap-2" role="tablist">
      <button
        v-for="v in VIEWS"
        :key="v.id"
        role="tab"
        :aria-selected="view === v.id"
        :class="[$style.view, { [$style.on]: view === v.id }]"
        @click="view = v.id"
      >
        {{ v.name }}
      </button>
    </div>
    <div v-show="view === 'where'" class="flex flex-col gap-4">
      <div class="flex flex-wrap items-end gap-x-5 gap-y-2">
        <label class="flex flex-col gap-1 text-gray-400">
          Highest waystone tier
          <span class="flex">
            <button class="btn rounded-r-none px-3" @click="setTier(tier - 1)">
              −
            </button>
            <span
              class="tnum w-12 border-y border-gray-700 bg-gray-900 py-1 text-center text-lg text-gray-100"
              data-test="farm-tier"
              >{{ tier || "none" }}</span
            >
            <button class="btn rounded-l-none px-3" @click="setTier(tier + 1)">
              +
            </button>
          </span>
        </label>
        <label class="flex flex-col gap-1 text-gray-400">
          Spend at most
          <span class="tnum"
            ><input
              v-model.number="cfg.budgetEx"
              type="number"
              min="1"
              class="w-16 rounded border border-gray-700 bg-gray-900 py-1 text-center text-lg text-gray-100"
            />
            ex</span
          >
        </label>
        <p class="tnum flex-1 leading-tight text-gray-400">
          <template v-for="el in ELEMENTS" :key="el"
            ><span
              class="mr-2 whitespace-nowrap"
              :class="(cfg.res[el] ?? 75) < 50 ? 'text-red-400' : ''"
              >{{ el }}
              {{ cfg.res[el] == null ? "?" : `${cfg.res[el]}%` }}</span
            ></template
          >
          <button
            class="text-gray-500 underline hover:text-gray-200"
            @click="cfg.tab = 'build'"
          >
            change
          </button>
        </p>
      </div>

      <p v-if="stale" class="rounded bg-ember-900 p-2 text-gray-100">
        This list is more than three weeks old. The market has moved, so check a
        source before you invest.
      </p>
      <p v-if="!tier" class="text-xl leading-tight text-gray-100">
        Finish the campaign first, or set your waystone tier above.
      </p>
      <p v-else class="leading-tight text-gray-300">
        {{ rollAdvice(tier) }}
        <template v-if="tier < 15"
          >Three spare waystones make one of the next tier at the Forgemaster's
          Bench.</template
        ><template v-else
          >Stop at five: the sixth takes your last revive.</template
        >
      </p>

      <section v-for="group in groups" :key="group.name">
        <h3 class="font-poe-sc mb-1 text-lg text-gray-100">{{ group.name }}</h3>
        <article
          v-for="p in group.list"
          :key="p.farm.id"
          :class="$style.farm"
          :data-farm="p.farm.id"
        >
          <button
            :class="$style.head"
            :aria-expanded="open === p.farm.id"
            @click="open = open === p.farm.id ? '' : p.farm.id"
          >
            <span class="min-w-0 flex-1">
              <span class="block text-gray-100">{{ p.farm.name }}</span>
              <span v-if="p.blockers.length" class="block text-ember-400"
                >Needs {{ list(p.blockers) }}</span
              >
            </span>
            <span class="tnum w-28 text-right">
              <span class="block text-gray-100">{{
                p.farm.rate == null ? "not tracked" : `${p.farm.rate} div/h`
              }}</span>
              <span class="block text-gray-500">estimate</span>
            </span>
            <span class="tnum w-24 text-right">
              <span class="block text-gray-100">{{ cost(p) }}</span>
              <span class="block text-gray-500">to start</span>
            </span>
            <span class="w-20 text-right">
              <span :class="$style.pips" :title="`Danger ${p.farm.danger} of 5`"
                ><i
                  v-for="n in 5"
                  :key="n"
                  :class="{ [$style.hot]: n <= p.farm.danger }"
              /></span>
              <span class="block text-gray-500">danger</span>
            </span>
            <i
              class="fas fa-chevron-down text-xs text-gray-500"
              :class="{ 'rotate-180': open === p.farm.id }"
            />
          </button>
          <div v-if="open === p.farm.id" :class="$style.more">
            <p><b>Tablets.</b> {{ p.farm.tablets }}</p>
            <ol class="list-decimal pl-5">
              <li v-for="s in p.farm.steps" :key="s">{{ s }}</li>
            </ol>
            <p class="tnum text-gray-400">
              Start: {{ p.farm.startNote }}. Income: {{ p.farm.rateNote }}.
              {{ p.farm.doubt }}
              <template v-if="p.farm.dangerIsGuess"
                >The danger rating is this app's guess.</template
              >
              <template v-if="p.farm.tierIsGuess"
                >So is the tier: the source names none.</template
              >
            </p>
            <p>
              <button
                class="btn"
                data-test="farm-atlas"
                @click="toAtlas(p.farm.id)"
              >
                Atlas points for this farm
              </button>
            </p>
            <p :class="$style.sources">
              <a
                v-for="id in p.farm.sources"
                :key="id"
                :href="SOURCES[id].url"
                target="_blank"
                >{{ SOURCES[id].name }}
                <span class="text-gray-500">{{
                  ageText(SOURCES[id].date)
                }}</span></a
              >
            </p>
          </div>
        </article>
      </section>
      <p class="text-gray-500">
        {{ LOSING }} Income figures come from strong players with good loot
        luck. Use them to compare farms, not as a promise.
      </p>
    </div>

    <section v-show="view === 'tablets'">
      <div class="mb-2 flex items-baseline gap-3">
        <span class="tnum text-gray-300"
          >1 mod on the waystone fits 1 tablet, 3 mods fit 2, 6 mods fit 3.
          Click a type for its best lines.</span
        >
        <div class="flex-1" />
        <button class="btn whitespace-nowrap" @click="searchTablets">
          Search my stash
        </button>
      </div>
      <button
        v-for="t in TYPES"
        :key="t.type"
        :class="$style.tablet"
        :aria-expanded="tab === t.type"
        @click="tab = tab === t.type ? '' : t.type"
      >
        <span class="flex w-full items-baseline gap-2">
          <span class="w-20 text-gray-100">{{ t.type }}</span>
          <span class="flex-1">{{ t.use }}</span>
          <span class="text-gray-500">{{ t.adds }}</span>
        </span>
        <span v-if="tab === t.type" class="tnum block pl-[5.5rem]">
          <span
            v-for="x in linesFor(t.type)"
            :key="x.ref"
            class="flex gap-2 leading-snug"
          >
            <span
              class="flex-1"
              :class="x.grade === 2 ? 'text-green-400' : 'text-gray-300'"
              >{{ x.label }}</span
            >
            <span class="text-gray-400">{{
              x.range ? `${x.range[0]} to ${x.range[1]}` : ""
            }}</span>
          </span>
          <span v-if="!linesFor(t.type).length" class="block text-gray-400"
            >No lines of its own. Look for the shared ones below.</span
          >
        </span>
      </button>
      <p class="tnum mt-2 text-gray-400">
        On any type,
        <span class="text-green-400">{{ list(shared.map(show)) }}</span>
        sell best. Cheap uniques worth a look:
        <template v-for="([name, what], i) in CHEAP_UNIQUES" :key="name"
          >{{ i ? "; " : "" }}<span class="text-gray-200">{{ name }}</span> ({{
            what
          }})</template
        >.
      </p>
      <p :class="$style.sources" class="mt-1">
        <a
          v-for="id in ['ninth', 'raiddex'] as const"
          :key="id"
          :href="SOURCES[id].url"
          target="_blank"
          >{{ SOURCES[id].name }}
          <span class="text-gray-500">{{ ageText(SOURCES[id].date) }}</span></a
        >
      </p>
    </section>

    <AtlasView v-if="view === 'atlas'" />

    <BossSheets v-if="view === 'bosses'" />

    <section v-show="view === 'pace'" class="flex flex-col gap-3">
      <p v-if="!readLog" class="text-gray-500">
        Turn on "read client log" under Leveling in Settings and the app counts
        your maps from the game's log file.
      </p>
      <div v-else class="tnum flex items-center gap-5" data-test="pace">
        <span
          ><b class="text-lg text-gray-100">{{ runs.maps }}</b> maps</span
        >
        <span
          ><b class="text-lg text-gray-100">{{ speed ? num(speed) : "–" }}</b>
          an hour</span
        >
        <span
          ><b class="text-lg text-gray-100">{{ runs.deaths }}</b> death{{
            runs.deaths === 1 ? "" : "s"
          }}</span
        >
        <label
          >Loot so far
          <input
            v-model.number="loot"
            type="number"
            min="0"
            class="w-20 rounded border border-gray-700 bg-gray-900 text-center text-gray-100"
          />
          ex</label
        >
        <span v-if="perHour" class="text-green-400"
          >{{ fmtEx(perHour) }} an hour</span
        >
        <div class="flex-1" />
        <button class="text-gray-500 hover:text-gray-200" @click="reset">
          Reset
        </button>
      </div>
      <p v-if="readLog" class="text-gray-500">
        Counts a map when you enter it. The one you are in is left out of the
        hourly figure. A break of 45 minutes starts a new count.
      </p>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, toRef } from "vue";
import { AppConfig } from "../Config";
import AtlasView from "./AtlasView.vue";
import BossSheets from "./BossSheets.vue";
import { ELEMENTS } from "./config";
import {
  ageText,
  bestTier,
  FarmPick,
  isStale,
  LOSING,
  rankFarms,
  rollAdvice,
  SOURCES,
} from "./farms";
import { CHEAP_UNIQUES, LINES, TabletLine, TYPES } from "./maps";
import { views } from "./nav";
import { kind } from "./regex";
import { pace, resetRuns, runs } from "./run-log";
import { num, useMoney } from "./useMoney";

const cfg = computed(() => AppConfig().gloam);
const readLog = computed(() => AppConfig().readClientLog);
const { toEx, fmtEx } = useMoney();
const stale = isStale();

const tier = computed(() => bestTier(cfg.value));
function setTier(n: number) {
  cfg.value.farmTier = Math.max(0, Math.min(16, n));
}

const picks = computed(() =>
  rankFarms({
    tier: tier.value,
    res: cfg.value.res,
    budgetEx: cfg.value.budgetEx || 0,
    toEx,
  }),
);
const groups = computed(() =>
  [
    { name: "Do now", list: picks.value.filter((p) => !p.blockers.length) },
    { name: "Work toward", list: picks.value.filter((p) => p.blockers.length) },
  ].filter((g) => g.list.length),
);
const open = ref(picks.value[0]?.farm.id ?? "");
const cost = (p: FarmPick) =>
  p.startEx == null
    ? `${p.farm.start[0]} ${p.farm.start[1]}`
    : fmtEx(p.startEx);
const list = (words: string[]) =>
  words.length < 2
    ? words.join("")
    : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;

const VIEWS = [
  { id: "where", name: "Where to farm" },
  { id: "atlas", name: "Atlas tree" },
  { id: "tablets", name: "Tablets" },
  { id: "bosses", name: "Bosses" },
  { id: "pace", name: "Your pace" },
] as const;
const view = toRef(views, "farm");
function toAtlas(farm: string) {
  cfg.value.atlas.farm = farm;
  view.value = "atlas";
}
function searchTablets() {
  kind.value = "tab";
  cfg.value.tab = "regex";
}

const tab = ref("");
const linesFor = (type: string) => LINES.filter((x) => x.type === type);
const shared = LINES.filter((x) => x.type === "Any" && x.grade === 2);
const show = (x: TabletLine) =>
  x.label.toLowerCase() + (x.range ? ` (${x.range.join(" to ")}%)` : "");

const speed = computed(() => pace(runs.value));
const loot = ref<number>(0);
const perHour = computed(() =>
  speed.value && loot.value > 0
    ? (loot.value * speed.value) / (runs.value.maps - 1)
    : 0,
);
function reset() {
  resetRuns();
  loot.value = 0;
}
</script>

<style lang="postcss" module>
.view {
  @apply rounded px-3 py-1.5 leading-none text-gray-400;
  &:hover {
    @apply text-gray-100;
  }
}
.on {
  @apply bg-gray-700 text-gray-100;
}
.farm {
  @apply border-t border-gray-700;
}
.head {
  @apply flex w-full items-center gap-3 px-1 py-1.5 text-left leading-tight;
  &:hover {
    @apply bg-gray-900;
  }
}
.pips {
  @apply inline-flex gap-0.5;
  i {
    @apply block h-2.5 w-2 rounded-sm bg-gray-700;
  }
  .hot {
    @apply bg-red-500;
  }
}
.more {
  @apply flex flex-col gap-2 rounded bg-gray-900 p-2 leading-snug;
  margin-bottom: 0.5rem;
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
.tablet {
  @apply block w-full border-t border-gray-700 px-1 py-1 text-left;
  &:hover {
    @apply bg-gray-900;
  }
}
</style>
