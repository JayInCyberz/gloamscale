<template>
  <div class="flex flex-col gap-3" data-test="war-plan">
    <div :class="$style.part">
      <p class="text-gray-100">How strong the next enemy will be</p>
      <p class="text-gray-400">
        It goes by the Power of your last five armies, so a small army now makes
        the next battles cheaper.
      </p>
      <form class="flex flex-wrap items-center gap-2" @submit.prevent="add">
        <label class="flex items-center gap-2">
          Power of your last army
          <input
            v-model.number="army"
            type="number"
            min="1"
            class="tnum w-28 rounded bg-gray-700 px-2 py-1 text-right text-gray-100"
            data-test="army"
          />
        </label>
        <button class="btn" :disabled="!(Number(army) > 0)">Add it</button>
        <template v-if="war.armies.length">
          <span class="tnum text-gray-400">{{
            war.armies.map(count).join(", ")
          }}</span>
          <button
            type="button"
            class="btn"
            title="Take the last one off"
            @click="drop"
          >
            Undo
          </button>
        </template>
      </form>
      <template v-if="battles.length">
        <table :class="$style.table" class="tnum">
          <tr>
            <th />
            <th>enemy</th>
            <th>least to start</th>
            <th>to lose hardly anyone</th>
          </tr>
          <tr v-for="b in battles" :key="b.name">
            <td>{{ b.name }}</td>
            <td>{{ count(b.enemy) }}</td>
            <td>{{ count(b.least) }}</td>
            <td>{{ count(b.safe) }}</td>
          </tr>
        </table>
        <p v-if="wins" class="text-gray-400">
          {{ wins }} {{ wins === 1 ? "win" : "wins" }} with the least army each
          time bring enemies down to about 1,800, as weak as they get. With so
          few troops most of them die and you finish the fight yourself.
        </p>
        <p v-else class="text-gray-400">
          Enemies are as weak as they get. Armies of up to 3,600 keep it so.
        </p>
      </template>
    </div>

    <div :class="$style.part">
      <p class="text-gray-100">Maps for a commander</p>
      <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
        <label v-for="f in FIELDS" :key="f.key" class="flex items-center gap-2">
          {{ f.name }}
          <input
            v-model.number="run[f.key]"
            type="number"
            :min="f.min"
            :max="f.max"
            class="tnum w-16 rounded bg-gray-700 px-2 py-1 text-right text-gray-100"
            :data-run="f.key"
          />
        </label>
      </div>
      <p v-if="sent" class="tnum">
        Give the commander about
        <span class="text-gray-100">{{ count(sent.power) }} Power</span>
        ({{ count(sent.each) }} a map). They mostly die on the way: new ones
        cost about {{ count(sent.gold) }} gold at your stronghold. It takes
        about {{ sent.hours }} hours if the maps lie close together, also while
        you are logged out.
      </p>
      <p class="text-gray-400">
        The game stops a commander who runs out of troops and goes on once there
        are enough. Only one tablet a map seems to count, so give cheap ones.
        What comes back is mostly gear to sell.
      </p>
    </div>

    <div :class="$style.part">
      <p class="text-gray-100">What a beckoned Warlord brings</p>
      <table :class="$style.table" class="tnum">
        <tr v-for="w in pays" :key="w.name">
          <td>{{ w.name }}, {{ w.castle }}</td>
          <td class="!text-left text-gray-400">
            {{ w.signet.replace("Sevira's ", "") }}, {{ w.vial }}
          </td>
          <td v-if="!ssf">{{ w.ex == null ? "no price" : fmtEx(w.ex) }}</td>
        </tr>
      </table>
      <p class="text-gray-400">
        Your troops and the Supplies are not taken off: 3,529 for the battle and
        as many for the castle, at tier 15. The beacon picks a castle at random,
        but only an empty one: beckon all three, then beat only the dear one
        again and again.
      </p>
    </div>

    <div :class="$style.part">
      <p class="text-gray-100">Build this first</p>
      <p class="flex flex-wrap gap-1.5">
        <button
          v-for="f in FACTIONS"
          :key="f.id"
          class="btn"
          :class="{ 'text-gray-100 ring-1 ring-ember-500': f.id === war.side }"
          :aria-pressed="f.id === war.side"
          @click="side(f.id)"
        >
          {{ f.name }}
        </button>
      </p>
      <template v-if="mine">
        <p class="tnum">
          {{ mine.first }}: {{ count(mine.supplies) }} Supplies. {{ mine.gets }}
        </p>
        <p class="tnum text-gray-400">Leave for last: {{ mine.last }}</p>
      </template>
    </div>

    <div :class="$style.part">
      <p class="text-gray-100">Supplies for a battle</p>
      <p class="tnum flex flex-wrap gap-x-4">
        <span v-for="[tier, cost] in SUPPLIES" :key="tier"
          ><span class="text-gray-400">tier {{ tier }}</span>
          {{ count(cost) }}</span
        >
      </p>
      <p class="tnum text-gray-400">
        A plain tier 15 map brings 900 to 2,000, one with three tablets and a
        high waystone drop chance about 3,000 to 3,500, a map marked War
        Supplies 10,000 to 13,000.
      </p>
    </div>

    <ul class="list-disc pl-5">
      <li v-for="t in WAR_TIPS" :key="t">{{ t }}</li>
    </ul>
    <p :class="$style.sources">
      <a v-for="s in WAR_SOURCES" :key="s.url" :href="s.url" target="_blank"
        >{{ s.name }}
        <span class="text-gray-500">{{ ageText(s.date) }}</span></a
      >
    </p>
    <p class="text-gray-400">
      These are players' counts on 1.0.1, not the game's own words. Look at the
      number the battle panel shows before you start.
    </p>
  </div>
</template>

<script setup lang="ts">
// The castle war in numbers, inside its path
import { computed, reactive, shallowRef } from "vue";
import { AppConfig, saveConfig } from "../Config";
import { ageText, bestTier } from "./farms";
import { playOf } from "./style";
import { useMoney } from "./useMoney";
import {
  FACTIONS,
  LOOKS_BACK,
  nextBattles,
  SUPPLIES,
  trip,
  WAR_SOURCES,
  WAR_TIPS,
  warlordPays,
  winsToFloor,
} from "./war";

const { itemEx, fmtEx } = useMoney();
const cfg = computed(() => AppConfig().gloam);
const ssf = computed(() => playOf(cfg.value).ssf);
const count = (n: number) => n.toLocaleString("en-US");

// ---- battles
const war = computed(
  () => cfg.value.atlas.war ?? { side: "", armies: [] as number[] },
);
const army = shallowRef<number | "">("");
function keep(change: Partial<{ side: string; armies: number[] }>) {
  cfg.value.atlas.war = { ...war.value, ...change };
  saveConfig();
}
function add() {
  const n = Math.round(Number(army.value));
  if (!(n > 0)) return;
  keep({ armies: [...war.value.armies, n].slice(-LOOKS_BACK) });
  army.value = "";
}
const drop = () => keep({ armies: war.value.armies.slice(0, -1) });
const battles = computed(() => nextBattles(war.value.armies));
const wins = computed(() => winsToFloor(war.value.armies));

// ---- commanders
const FIELDS = [
  { key: "tier", name: "Waystone tier", min: 1, max: 16 },
  { key: "drop", name: "its drop chance, %", min: 0, max: 999 },
  { key: "mods", name: "tablet mods", min: 0, max: 8 },
  { key: "maps", name: "maps", min: 1, max: 10 },
] as const;
const run = reactive({
  tier: Math.max(1, bestTier(cfg.value)),
  drop: 50,
  mods: 0,
  maps: 10,
});
const sent = computed(() =>
  FIELDS.every((f) => {
    const n: unknown = run[f.key];
    return typeof n === "number" && n >= f.min && n <= f.max;
  })
    ? trip(run)
    : null,
);

// ---- what it brings, and the stronghold
const pays = computed(() => warlordPays(ssf.value ? () => null : itemEx));
const side = (id: string) => keep({ side: war.value.side === id ? "" : id });
const mine = computed(() => FACTIONS.find((f) => f.id === war.value.side));
</script>

<style lang="postcss" module>
.part {
  @apply flex flex-col gap-1.5 border-t border-gray-700 pt-2;
}
.table {
  @apply self-start;
  td,
  th {
    @apply py-0.5 pr-6 text-right font-normal;
    &:first-child {
      @apply text-left;
    }
  }
  th {
    @apply text-gray-400;
  }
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
