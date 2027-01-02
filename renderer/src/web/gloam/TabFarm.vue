<template>
  <panes tab="farm">
    <template #where>
      <div class="flex flex-col gap-4">
        <div class="flex flex-wrap items-end gap-x-5 gap-y-2">
          <label class="flex flex-col gap-1 text-gray-400">
            Highest waystone tier
            <span class="flex">
              <button
                class="btn rounded-r-none px-3"
                @click="setTier(tier - 1)"
              >
                −
              </button>
              <span
                class="tnum w-12 border-y border-gray-700 bg-gray-900 py-1 text-center text-lg text-gray-100"
                data-test="farm-tier"
                >{{ tier || "none" }}</span
              >
              <button
                class="btn rounded-l-none px-3"
                @click="setTier(tier + 1)"
              >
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
                :class="(needRes(cfg)[el] ?? 75) < 50 ? 'text-red-400' : ''"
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
          This list is more than three weeks old. The market has moved, so check
          a source before you invest.
        </p>
        <p v-if="!tier" class="text-xl leading-tight text-gray-100">
          Finish the campaign first, or set your waystone tier above.
        </p>
        <p v-else class="leading-tight text-gray-300">
          {{ rollAdvice(tier) }}
          <template v-if="tier < 15"
            >Three spare waystones make one of the next tier at the
            Forgemaster's Bench.</template
          ><template v-else
            >Stop at five: the sixth takes your last revive.</template
          >
        </p>

        <zone-note v-if="tier" />

        <section v-for="group in groups" :key="group.name">
          <h3 class="font-poe-sc mb-1 text-lg text-gray-100">
            {{ group.name }}
          </h3>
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
              <item-art :named="p.farm.art" :size="2.75" quiet />
              <span class="min-w-0 flex-1">
                <span class="block text-gray-100">{{ p.farm.name }}</span>
                <span v-if="p.blockers.length" class="block text-ember-400"
                  >Needs {{ list(p.blockers) }}</span
                >
              </span>
              <span class="tnum w-28 text-right">
                <span class="block text-gray-100">{{
                  p.rate == null ? "not tracked" : `${p.rate} div/h`
                }}</span>
                <span
                  v-if="p.moved"
                  class="block"
                  :class="p.moved! < 0 ? 'text-red-400' : 'text-green-400'"
                  data-test="moved"
                  >prices {{ p.moved! < 0 ? "down" : "up" }}
                  {{ Math.round(Math.abs(p.moved!) * 100) }}%</span
                >
                <span v-else class="block text-gray-500">estimate</span>
              </span>
              <span class="tnum w-24 text-right">
                <span class="block text-gray-100">{{ cost(p) }}</span>
                <span class="block text-gray-500">to start</span>
              </span>
              <span class="w-20 text-right">
                <span
                  :class="$style.pips"
                  :title="`Danger ${p.farm.danger} of 5`"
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
              <button
                v-if="p.farm.after && !isBehind(p.farm.after.step)"
                class="btn self-start"
                data-test="behind"
                @click="putBehind(p.farm.after.step)"
              >
                {{ p.farm.after.tick }}
              </button>
              <p>
                <b v-if="!p.farm.tablets.startsWith('No ')">Tablets. </b
                >{{ p.farm.tablets }}
              </p>
              <ol class="list-decimal pl-5">
                <li v-for="s in p.farm.steps" :key="s">{{ s }}</li>
              </ol>
              <div v-if="sells.best.length" data-test="sells-now">
                <b>What sells now, one of each.</b>
                <ul class="tnum mt-1 grid grid-cols-2 gap-x-6">
                  <li
                    v-for="g in sells.best"
                    :key="g.name"
                    class="flex items-center gap-2"
                  >
                    <item-art :named="g.name" :size="1.5" quiet bare />
                    <span class="flex-1">{{ g.name }}</span>
                    <span class="text-gray-100">{{
                      fmtEx(divToEx(g.value) ?? 0)
                    }}</span>
                  </li>
                </ul>
                <p v-if="sells.scraps" class="text-gray-400">
                  {{
                    sells.scraps === 1
                      ? "1 other kind brings"
                      : `${sells.scraps} other kinds bring`
                  }}
                  less than {{ SCRAP }} exalted each, so sell those in stacks.
                </p>
              </div>
              <p class="tnum text-gray-400">
                Start: {{ p.farm.startNote }}. Income: {{ p.farm.rateNote }}.
                {{ p.farm.doubt }}
                <template v-if="p.moved"
                  >It made {{ p.farm.rate }} div/h then. What it sells on the
                  exchange has
                  {{ p.moved! < 0 ? "lost" : "gained" }}
                  {{ Math.round(Math.abs(p.moved!) * 100) }}% in divines since,
                  and the {{ p.rate }} above counts that in{{
                    p.farm.share
                      ? `. They are about ${Math.round(p.farm.share * 100)}% of its income`
                      : ""
                  }}.
                </template>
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
    </template>
    <template #tablets
      ><section>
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
          <span class="flex w-full items-center gap-2">
            <item-art :named="`${t.type} Tablet`" :size="1.75" quiet />
            <span class="w-20 text-gray-100">{{ t.type }}</span>
            <span class="flex-1">{{ t.use }}</span>
            <span class="text-gray-500">{{ t.adds }}</span>
          </span>
          <span v-if="tab === t.type" class="tnum block pl-[7.75rem]">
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
            >{{ i ? "; " : ""
            }}<span class="text-gray-200">{{ name }}</span> ({{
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
            <span class="text-gray-500">{{
              ageText(SOURCES[id].date)
            }}</span></a
          >
        </p>
      </section></template
    >
    <template #paths><endgame-view /></template>
    <template #atlas><atlas-view /></template>
    <template #bosses><boss-sheets /></template>
    <template #ritual><ritual-view /></template>
    <template #pace><session-view /></template>
  </panes>
</template>

<script setup lang="ts">
import ZoneNote from "./ZoneNote.vue";
import { needRes } from "./style";
import ItemArt from "@/web/ui/ItemArt.vue";
import { computed, ref, toRef } from "vue";
import { AppConfig, saveConfig } from "../Config";
import { usePoeninja } from "../background/Prices";
import AtlasView from "./AtlasView.vue";
import EndgameView from "./EndgameView.vue";
import RitualView from "./RitualView.vue";
import SessionView from "./SessionView.vue";
import BossSheets from "./BossSheets.vue";
import { ELEMENTS } from "./config";
import {
  ageText,
  bestTier,
  FarmPick,
  isStale,
  LOSING,
  rollAdvice,
  SCRAP,
  sellsNow,
  SOURCES,
} from "./farms";
import { useFarms } from "./use-farms";
import { CHEAP_UNIQUES, LINES, TabletLine, TYPES } from "./maps";
import { views, wanted } from "./nav";
import Panes from "./Panes.vue";
import { kind } from "./regex";
import { useMoney } from "./useMoney";

const cfg = computed(() => AppConfig().gloam);
const { fmtEx, divToEx } = useMoney();
const { listExchange, dbVersion } = usePoeninja();
const stale = isStale();

const tier = computed(() => bestTier(cfg.value));
function setTier(n: number) {
  cfg.value.farmTier = Math.max(0, Math.min(16, n));
}

const picks = useFarms();
const groups = computed(() =>
  [
    { name: "Do now", list: picks.value.filter((p) => !p.blockers.length) },
    { name: "Work toward", list: picks.value.filter((p) => p.blockers.length) },
  ].filter((g) => g.list.length),
);
const open = toRef(wanted, "farm");
open.value ||= picks.value[0]?.farm.id ?? "";
const sells = computed(() => {
  const farm = picks.value.find((p) => p.farm.id === open.value)?.farm;
  const divine = divToEx(1);
  return farm?.goods && divine && dbVersion.value
    ? sellsNow(farm, listExchange(), divine)
    : { best: [], scraps: 0 };
});
/** the same ticks as on the endgame paths and the league challenges */
const isBehind = (step: string) =>
  (AppConfig().gloam.atlas.done ?? []).includes(step);
function putBehind(step: string) {
  const { atlas } = AppConfig().gloam;
  atlas.done = [...(atlas.done ?? []), step];
  saveConfig();
}
const cost = (p: FarmPick) =>
  p.startEx == null
    ? `${p.farm.start[0]} ${p.farm.start[1]}`
    : !p.startEx
      ? "only gold"
      : // you can wait for the drop instead of buying it
        `${p.farm.selfFound ? "0 or " : ""}${fmtEx(p.startEx)}`;
const list = (words: string[]) =>
  words.length < 2
    ? words.join("")
    : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;

function toAtlas(farm: string) {
  cfg.value.atlas.farm = farm;
  views.farm = "atlas";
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
</script>

<style lang="postcss" module>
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
