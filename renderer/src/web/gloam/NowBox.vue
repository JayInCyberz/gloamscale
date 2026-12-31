<template>
  <section v-if="!readLog || spot" :class="$style.box" data-test="now">
    <p v-if="!readLog" class="flex flex-wrap items-center gap-3 text-gray-300">
      <span class="min-w-0 flex-1"
        >Let the app read the game's log, and this shows the area you are in,
        its boss, its bonuses, and how long your maps take.</span
      >
      <button class="btn" data-test="now-log" @click="readOn">
        Turn it on
      </button>
    </p>
    <template v-else-if="spot">
      <div class="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h3 class="font-poe-sc text-xl text-gray-100" data-test="now-name">
          {{ spot.name }}
        </h3>
        <span class="tnum text-gray-400">{{ about }}</span>
        <span class="flex-1" />
        <b
          v-if="spot.kind !== 'campaign' && spot.kind !== 'home' && run?.on"
          class="tnum text-xl text-gray-100"
          title="Time in this map, without trips to town"
          data-test="now-clock"
          >{{ sayTime(run.ms) }}</b
        >
      </div>

      <template v-if="spot.kind === 'home'">
        <p v-if="last" class="tnum text-gray-300" data-test="now-last">
          Last map: {{ last.name }}, {{ sayTime(last.ms)
          }}{{ last.beside ? `, ${last.beside}` : "" }}.
          <template v-if="last.deaths"
            >You died there{{ last.deaths > 1 ? ` ${last.deaths} times` : "" }}.
            <button
              class="text-ember-400 underline hover:text-gray-100"
              @click="go({ tab: 'character', view: 'deaths' })"
            >
              What to change
            </button></template
          >
        </p>
      </template>
      <template v-else>
        <p v-if="'bosses' in spot && spot.bosses.length" class="text-gray-300">
          <span class="text-gray-400">{{
            spot.bosses.length > 1 ? "Bosses" : "Boss"
          }}</span>
          {{ spot.bosses.join("; ") }}
          <button
            v-if="sheet"
            class="btn ml-2"
            data-test="now-sheet"
            @click="show({ tab: 'farm', view: 'bosses' }, sheet)"
          >
            How to fight it
          </button>
        </p>
        <p v-if="place" class="text-gray-100" data-test="now-place">
          {{ place.say }}
          <button
            class="btn ml-2"
            @click="show({ tab: 'farm', view: 'paths' }, place.path)"
          >
            The whole path
          </button>
        </p>
        <p v-if="xp" class="tnum text-gray-300">{{ xp }}</p>
        <p v-if="record" class="tnum text-gray-300" data-test="now-record">
          {{ record }}
        </p>
      </template>

      <ul v-if="bonuses.here.length" data-test="now-here">
        <li v-for="c in bonuses.here" :key="c.id">
          <label :class="[$style.bonus, { [$style.done]: isDone(c.id) }]">
            <input
              type="checkbox"
              :checked="isDone(c.id)"
              @change="toggle(c.id)"
            />
            <span class="min-w-0 flex-1 text-gray-100">{{ c.what }}</span>
            <span class="text-ember-400">{{ c.gives }}</span>
          </label>
        </li>
      </ul>
      <p
        v-else-if="spot.kind === 'campaign'"
        class="text-gray-400"
        data-test="now-none"
      >
        No permanent bonus to pick up here.
      </p>
      <details v-if="bonuses.behind.length" class="text-gray-300">
        <summary class="cursor-pointer hover:text-gray-100">
          {{ bonuses.behind.length }} from earlier acts not ticked off
        </summary>
        <label
          v-for="c in bonuses.behind"
          :key="c.id"
          :class="$style.bonus"
          :data-bonus="c.id"
        >
          <input type="checkbox" @change="toggle(c.id)" />
          <span class="min-w-0 flex-1"
            >{{ c.what }}
            <span class="text-gray-500"
              >{{ c.where }}, act {{ c.act }}</span
            ></span
          >
          <span class="text-gray-300">{{ c.gives }}</span>
        </label>
      </details>
    </template>
  </section>
</template>

<script setup lang="ts">
// Where you are and what there is to do, at the top of Home
import { computed } from "vue";
import { AppConfig, saveConfig } from "../Config";
import { useClientLog } from "../client-log/client-log";
import { placeAt } from "./endgame";
import { go, show } from "./nav";
import { pace, runs as today } from "./run-log";
import { useWhere } from "./use-where";
import { mapRows, sayTime, sayXp, zoneName } from "./where";

const { where, zones, spot, sheet, bonuses, run, runs } = useWhere();
const { playerLevel } = useClientLog();
const cfg = computed(() => AppConfig().gloam);
/** what to know where a path has a trap */
const place = computed(() => placeAt(where.value.zone));
const readLog = computed(() => AppConfig().readClientLog);
function readOn() {
  AppConfig().readClientLog = true;
  saveConfig();
}

const about = computed(() => {
  const s = spot.value!;
  const { area } = where.value;
  if (s.kind === "home") {
    const { maps } = today.value;
    // two quick ones say nothing about an hour
    const rate =
      today.value.last - today.value.start > 10 * 6e4
        ? pace(today.value)
        : null;
    return maps
      ? `${maps} map${maps === 1 ? "" : "s"} this session${rate ? `, about ${Math.round(rate * 10) / 10} an hour` : ""}`
      : "";
  }
  if (s.kind === "campaign") return `Act ${s.act}, area level ${area}`;
  const tier = area - 64;
  return s.kind === "map" && !sheet.value && tier >= 1 && tier <= 16
    ? `Tier ${tier} map, area level ${area}`
    : `Area level ${area}`;
});
const xp = computed(() => sayXp(playerLevel.value, where.value.area));

const before = (id: string, at: number) => {
  const name = zoneName(id, zones.value);
  // the run going on isn't one of the earlier ones
  return mapRows(
    runs.value.filter((r) => r.at !== at),
    zones.value,
  ).find((r) => r.name === name);
};
const record = computed(() => {
  if (spot.value?.kind !== "map" || !run.value) return "";
  const r = before(run.value.id, run.value.at);
  if (!r) return "Your first run here since the app keeps your times.";
  const died = r.deaths
    ? `, ${r.deaths} death${r.deaths === 1 ? "" : "s"}`
    : ", no deaths";
  return `You ran it ${r.runs === 1 ? "once" : `${r.runs} times`}, usually in ${sayTime(r.ms)}${died}.`;
});
const last = computed(() => {
  const r = run.value;
  if (!r) return null;
  const name = zoneName(r.id, zones.value);
  if (!name) return null;
  const was = before(r.id, r.at);
  const gap = was ? was.ms - r.ms : 0;
  return {
    name,
    ms: r.ms,
    deaths: r.deaths,
    beside:
      Math.abs(gap) < 15_000
        ? ""
        : `${sayTime(Math.abs(gap))} ${gap > 0 ? "quicker" : "slower"} than usual`,
  };
});

const isDone = (id: string) => cfg.value.campaignDone.includes(id);
function toggle(id: string) {
  cfg.value.campaignDone = isDone(id)
    ? cfg.value.campaignDone.filter((x) => x !== id)
    : [...cfg.value.campaignDone, id];
  saveConfig();
}
</script>

<style lang="postcss" module>
.box {
  border-left: 3px solid theme("colors.ember.500");
  @apply flex flex-col gap-1.5 rounded bg-gray-900 px-3 py-2 leading-snug;
}
.bonus {
  @apply flex cursor-pointer items-baseline gap-3 py-0.5;
  input {
    accent-color: theme("colors.ember.500");
  }
}
.done {
  opacity: 0.5;
}
</style>
