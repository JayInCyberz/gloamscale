<template>
  <section data-test="gear-plan">
    <h3 class="font-poe-sc text-lg text-gray-100">Cheapest gear plan</h3>
    <p v-if="unknown.length" class="text-gray-400">
      It needs all four resistances. Fill in {{ unknown.join(" and ") }} under
      <button class="underline hover:text-gray-100" @click="cfg.tab = 'build'">
        Priorities</button
      >.
    </p>
    <p v-else-if="!cfg.worn.length" class="text-gray-400">
      It needs the pieces you wear.
    </p>
    <template v-else-if="shown">
      <p v-if="unseen" class="text-gray-400" data-test="plan-unseen">
        It plans with the {{ cfg.worn.length }}
        {{ cfg.worn.length > 1 ? "pieces" : "piece" }} read in so far, and
        leaves the other slots as they are.
      </p>
      <div class="mt-1 flex items-center gap-3">
        <label class="flex items-center gap-1 text-gray-400"
          >Spend at most
          <input
            v-model.lazy.number="budget"
            type="number"
            min="1"
            class="tnum w-20 rounded border border-gray-700 bg-gray-900 px-2 py-1 text-gray-100"
            aria-label="Most to spend on the whole plan, in exalted"
          />
          ex in all</label
        >
        <button
          v-if="!step"
          class="btn"
          data-test="plan-search"
          @click="search"
        >
          {{ at ? "Search again" : "Search the market" }}
        </button>
        <button v-else class="btn" @click="stop">Stop</button>
        <span v-if="step" class="tnum text-gray-400"
          ><i class="fas fa-circle-notch fa-spin mr-1" />{{
            step.slot === "Left ring" ? "Rings" : step.slot
          }}, {{ step.n }} of {{ step.of }}</span
        >
        <span v-else-if="at" class="text-gray-500"
          >Listings from {{ clock(at) }}</span
        >
        <span v-else class="text-gray-500"
          >{{ searches }} searches, one after the other</span
        >
      </div>
      <p v-if="error" class="mt-1 text-red-400">{{ error }}</p>
      <p v-if="stale" class="mt-1 text-ember-400">
        Read your character again first. Your gear was saved before this version
        counted the runes in it.
      </p>

      <p v-if="!shown.steps.length" class="mt-2 text-gray-300">
        {{ nothing }}
      </p>
      <template v-else>
        <div class="mt-2 flex flex-wrap items-baseline gap-x-4">
          <span class="tnum text-2xl leading-none text-gray-100"
            >about {{ fmtEx(shown.ex) }}</span
          >
          <span v-for="el in counted" :key="el" class="tnum">
            <span class="capitalize text-gray-400">{{ el }}</span>
            <template v-if="shown.after[el] !== cfg.res[el]"
              >{{ cfg.res[el] }}% to</template
            >
            <template v-else>stays at</template>
            <b
              :class="
                shown.after[el] > cfg.res[el]!
                  ? 'text-green-400'
                  : shown.after[el] < cfg.res[el]!
                    ? 'text-gray-300'
                    : 'text-gray-100'
              "
              >{{ shown.after[el] }}%</b
            >
          </span>
        </div>
        <p v-if="plans?.cheaper" class="mt-2 flex gap-2">
          <button
            v-for="v in [false, true]"
            :key="String(v)"
            :class="[$style.view, { [$style.on]: cheap === v }]"
            @click="cheap = v"
          >
            {{
              v
                ? `Most of it, ${fmtEx(plans.cheaper.ex)}`
                : `Full plan, ${fmtEx(plans.best.ex)}`
            }}
          </button>
        </p>
        <ol class="mt-2">
          <li
            v-for="s in shown.steps"
            :key="s.slot"
            :class="$style.step"
            data-test="plan-step"
          >
            <item-art
              :named="s.buy?.base"
              :glyph="glyphOfSlot(s.slot)"
              :size="2.25"
              class="mr-2"
            />
            <span class="w-24 shrink-0 text-gray-400">{{ s.slot }}</span>
            <div class="min-w-0 flex-1">
              <template v-if="s.buy">
                <p class="text-gray-100">
                  Buy {{ s.buy.name }}
                  <span
                    v-if="s.buy.base !== s.buy.name"
                    class="text-gray-500"
                    >{{ s.buy.base }}</span
                  >
                </p>
                <p class="text-gray-400">{{ s.buy.lines.join(", ") }}</p>
                <p v-if="s.lose.length" class="text-ember-400">
                  You give up
                  {{ s.lose.map((l) => l.label).join(", ") }}.<template
                    v-if="s.lose.some((l) => l.needed)"
                  >
                    Your gear or gems need that
                    {{
                      s.lose.find((l) => l.needed)!.label.replace("some ", "")
                    }}, so make up for it elsewhere.</template
                  >
                </p>
              </template>
              <p v-if="s.addSockets" class="text-gray-100">
                Add
                {{
                  s.addSockets === 1 ? "a socket" : `${s.addSockets} sockets`
                }}
                with an Artificer's Orb
              </p>
              <p v-if="s.runes.length" class="text-gray-100">
                Put in {{ runeText(s.runes) }}
              </p>
            </div>
            <div class="shrink-0 text-right">
              <p class="tnum text-gray-100">
                {{ s.buy ? s.buy.price : fmtEx(s.ex) }}
              </p>
              <template v-if="s.buy">
                <p class="text-gray-500">{{ s.buy.seller }}</p>
                <button
                  class="text-gray-400 underline hover:text-gray-100"
                  @click="open(s.buy.link)"
                >
                  Trade site
                </button>
              </template>
            </div>
          </li>
        </ol>
        <p v-if="shown.short.length" class="mt-1 text-gray-300">
          Still short: {{ shortText }}. {{ further }}
        </p>
        <p class="mt-1 text-gray-500">
          {{
            at
              ? "Picked from the 10 cheapest fitting listings per slot. They sell fast, so price check each piece before you pay."
              : "Runes only, at poe.ninja prices. Search the market to add gear."
          }}
        </p>
      </template>
    </template>
  </section>
</template>

<script setup lang="ts">
import { needRes } from "./style";
import { computed, shallowRef } from "vue";
import ItemArt from "../ui/ItemArt.vue";
import { glyphOfSlot } from "../ui/art";
import { AppConfig, saveConfig } from "../Config";
import { ELEMENTS } from "./config";
import { goalOf, unseenSlots } from "./suggest";
import { useGearPlan } from "./use-gear-plan";
import { useMoney } from "./useMoney";
import { aOrAn } from "./words";

const cfg = computed(() => AppConfig().gloam);
const unseen = computed(() => unseenSlots(cfg.value).length);
const { fmtEx } = useMoney();
const { plans, unknown, stale, at, step, error, search, stop, searches } =
  useGearPlan();

const cheap = shallowRef(false);
const shown = computed(
  () => (cheap.value && plans.value?.cheaper) || plans.value?.best,
);
const budget = computed({
  get: () => cfg.value.planEx,
  set: (n: number) => {
    if (!(n > 0)) return;
    cfg.value.planEx = n;
    saveConfig();
  },
});
const counted = computed(() =>
  ELEMENTS.filter((el) => needRes(cfg.value)[el] != null),
);
const nothing = computed(() => {
  if (counted.value.every((el) => cfg.value.res[el]! >= goalOf(el))) {
    return "Your resistances are on target. Nothing to buy.";
  }
  return at.value
    ? "No mix in this price range helps right now. Allow more to spend."
    : "No free rune sockets help here. Search the market to find gear, or try other runes in what you wear under Build, Gems and jewels.";
});
const further = computed(() => {
  if (!at.value) return "Runes alone don't get further.";
  if (cheap.value) return "";
  return shown.value!.ex > budget.value * 0.7
    ? "Allow more to spend to get further."
    : "These listings don't get further for a fair price. Search again later.";
});
const shortText = computed(() =>
  shown.value!.short.map((s) => `${s.el} by ${s.by}%`).join(", "),
);

function runeText(runes: Array<{ name: string }>) {
  const count = new Map<string, number>();
  for (const r of runes) count.set(r.name, (count.get(r.name) ?? 0) + 1);
  return [...count]
    .map(([name, n]) => (n > 1 ? `${n} × ${name}` : aOrAn(name)))
    .join(" and ");
}
const clock = (t: number) =>
  new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const open = (link: string) => window.open(link);
</script>

<style lang="postcss" module>
.step {
  @apply flex gap-3 border-t border-gray-700 py-2;
}
.view {
  @apply rounded px-3 py-1.5 leading-none text-gray-400;
  &:hover {
    @apply text-gray-100;
  }
  &.on {
    @apply bg-gray-700 text-gray-100;
  }
}
</style>
