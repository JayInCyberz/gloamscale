<template>
  <div class="flex flex-col gap-4" data-test="session">
    <div class="flex flex-wrap items-baseline gap-x-8 gap-y-2">
      <p>
        <span class="text-gray-400">Net profit</span>
        <b
          class="tnum ml-2 text-2xl"
          :class="outcome.net < 0 ? 'text-red-400' : 'text-gray-100'"
          data-test="net"
          >{{ signed(outcome.net) }}</b
        >
      </p>
      <p>
        <span class="text-gray-400">An hour</span>
        <b class="tnum ml-2 text-2xl text-gray-100" data-test="per-hour">{{
          outcome.perHour == null ? "–" : signed(outcome.perHour)
        }}</b>
      </p>
      <p class="tnum text-gray-300">
        {{ clock }}, {{ s.maps }} map{{ s.maps === 1 ? "" : "s"
        }}<template v-if="s.maps"
          >, {{ signed(outcome.net / s.maps) }} a map</template
        >
      </p>
      <span class="flex-1" />
      <button class="btn" @click="s.since ? pause() : start()">
        {{ s.since ? "Pause" : outcome.ms ? "Go on" : "Start" }}
      </button>
      <button v-if="outcome.ms || s.loot.length" class="btn" @click="reset">
        Finish and recap
      </button>
    </div>
    <p v-if="loot.ex || outcome.cost || s.maps" class="tnum text-gray-300">
      Loot {{ fmtEx(loot.ex) }}, less {{ fmtEx(outcome.cost) }} for
      {{ s.maps }} map{{ s.maps === 1 ? "" : "s" }} at
      {{ fmtEx(each) }} each<template v-if="s.other"
        >&nbsp;and {{ fmtEx(s.other) }} other</template
      >.
    </p>

    <div class="grid gap-x-8 gap-y-4 md:grid-cols-2">
      <section class="flex flex-col gap-2">
        <h3 class="font-poe-sc text-lg text-gray-100">What a map costs you</h3>
        <label :class="$style.line"
          ><span class="flex-1">Waystone</span>
          <input v-model.number="s.way" type="number" min="0" step="0.1" />
          ex</label
        >
        <div v-for="(t, i) in s.tablets" :key="i" :class="$style.line">
          <span class="min-w-0 flex-1 truncate">{{ t.name }}</span>
          <input
            v-model.number="t.ex"
            type="number"
            min="0"
            step="0.1"
            :aria-label="`Price of ${t.name}`"
          />
          ex for
          <input
            v-model.number="t.uses"
            type="number"
            min="1"
            max="10"
            class="!w-14"
            :aria-label="`Uses of ${t.name}`"
          />
          maps
          <button
            title="Remove"
            class="text-gray-600 hover:text-gray-200"
            @click="s.tablets.splice(i, 1)"
          >
            <i class="fas fa-times" />
          </button>
        </div>
        <button
          v-if="s.tablets.length < 3"
          class="btn self-start"
          @click="s.tablets.push({ name: 'Tablet', ex: 1, uses: 10 })"
        >
          Add a tablet
        </button>
        <label :class="$style.line"
          ><span class="flex-1">Time spent</span>
          <input
            :value="Math.round(outcome.ms / 6e4)"
            type="number"
            min="0"
            data-test="minutes"
            @change="setTime"
          />
          min</label
        >
        <label :class="$style.line"
          ><span class="flex-1">Maps run</span>
          <input v-model.number="s.maps" type="number" min="0"
        /></label>
        <label :class="$style.line"
          ><span class="flex-1">Anything else you paid</span>
          <input v-model.number="s.other" type="number" min="0" /> ex</label
        >
        <p v-if="s.bar" :class="$style.line">
          <span class="flex-1">XP bar, if you want it on the recap</span>
          <input
            v-model.number="s.bar.from"
            type="number"
            min="0"
            max="100"
            aria-label="XP bar in percent when you started"
            data-test="bar-from"
          />
          to
          <input
            v-model.number="s.bar.to"
            type="number"
            min="0"
            max="100"
            aria-label="XP bar in percent now"
            data-test="bar-to"
          />
          %
        </p>
        <p v-if="readLog" class="text-gray-500">
          Maps count up by themselves when you enter one while this runs.
        </p>
        <p v-else class="text-gray-500">
          Maps can count by themselves from the game's log file.
          <button class="btn ml-1" @click="AppConfig().readClientLog = true">
            Read the log
          </button>
        </p>
      </section>

      <section class="flex flex-col gap-2">
        <h3 class="font-poe-sc text-lg text-gray-100">What you found</h3>
        <p v-if="!loot.list.length" class="text-gray-400">
          While this runs, every item you check in the game is added here. A
          waystone or tablet you check can be set as your cost per map with one
          press. Or type it in.
        </p>
        <filter-bar
          v-else
          :by="by"
          says="Search your loot"
          :none="!by.shown.length"
        />
        <table v-if="by.shown.length" class="tnum w-full">
          <tbody>
            <tr v-for="r in by.shown" :key="r.key">
              <td class="py-0.5">
                <input
                  :value="r.count"
                  type="number"
                  min="0"
                  step="1"
                  :class="$style.count"
                  :aria-label="`How many ${r.name}`"
                  @change="recount(r, $event)"
                />
                <item-art class="mr-1" :named="r.name" :size="1.6" quiet />
                {{ r.name }}
              </td>
              <td class="text-right text-gray-100">
                {{ r.total == null ? "no price" : fmtEx(r.total) }}
              </td>
              <td class="w-40 whitespace-nowrap text-right">
                <button v-if="juice(r)" class="btn mr-2" @click="spend(r)">
                  I use this
                </button>
                <button
                  title="Doesn't count"
                  class="text-gray-600 hover:text-gray-200"
                  @click="drop(r)"
                >
                  <i class="fas fa-times" />
                </button>
              </td>
            </tr>
          </tbody>
        </table>
        <stack-form @add="s.loot = put(s.loot, $event)" />
      </section>
    </div>
    <p class="text-gray-500">
      Loot counts at asking prices, not at what it sold for. Things you don't
      check or type in are not in it. For a session you didn't time, fill in the
      minutes, maps and loot, then press Finish.
    </p>
    <map-times />
    <recap-view />
  </div>
</template>

<script setup lang="ts">
import ItemArt from "@/web/ui/ItemArt.vue";
import { computed } from "vue";
import { AppConfig } from "../Config";
import FilterBar from "./FilterBar.vue";
import { typeOfItem } from "./item-type";
import { useFilter } from "./use-filter";
import { amend, perMap, put, type Row } from "./ledger";
import MapTimes from "./MapTimes.vue";
import RecapView from "./RecapView.vue";
import StackForm from "./StackForm.vue";
import { useLedger } from "./use-ledger";
import { useMoney } from "./useMoney";

const { book, loot, outcome, start, pause, reset } = useLedger();
const { fmtEx } = useMoney();
const s = computed(() => book.value.session);
const by = useFilter(
  "loot",
  () => loot.value.list,
  (r) => ({ name: r.name, type: typeOfItem(r.name, r.art) }),
);
const each = computed(() => perMap(s.value));
const readLog = computed(() => AppConfig().readClientLog);
const signed = (ex: number) => (ex < 0 ? `−${fmtEx(-ex)}` : fmtEx(ex));
const clock = computed(() => {
  const m = Math.floor(outcome.value.ms / 6e4);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
});

/** more or less than the clock says, while it runs too */
function setTime(e: Event) {
  const min = Number((e.target as HTMLInputElement).value);
  if (!(min >= 0)) return;
  s.value.ran = min * 6e4;
  if (s.value.since) s.value.since = Date.now();
}
function recount(r: Row, e: Event) {
  const count = Number((e.target as HTMLInputElement).value);
  if (count > 0) s.value.loot = amend(s.value.loot, r, { count });
  else drop(r);
}
const juice = (r: Row) => r.juice != null;
function spend(r: Row) {
  drop(r);
  if (r.juice === "waystone") s.value.way = r.ex ?? 0;
  else if (s.value.tablets.length < 3) {
    s.value.tablets.push({
      name: r.name,
      ex: r.ex ?? 0,
      uses: Number(r.juice) || 10,
    });
  }
}
function drop(r: Row) {
  s.value.loot = s.value.loot.filter((x) =>
    r.live ? x.name !== r.name : x.key !== r.key,
  );
}
</script>

<style lang="postcss" module>
.count {
  @apply mr-1 w-14 rounded border border-gray-700 bg-gray-900 py-0.5 text-center text-gray-100;
}
.line {
  @apply flex items-center gap-2 text-gray-300;
  input {
    @apply w-20 rounded border border-gray-700 bg-gray-900 py-0.5 text-center text-gray-100;
  }
}
</style>
