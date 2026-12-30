<template>
  <div class="flex flex-col gap-4" data-test="bench">
    <div class="flex gap-1" role="radiogroup" aria-label="Crafting">
      <button
        v-for="p in PARTS"
        :key="p.id"
        role="radio"
        :aria-checked="part === p.id"
        :class="[$style.pick, { [$style.on]: part === p.id }]"
        :data-test="`part-${p.id}`"
        @click="part = p.id"
      >
        {{ p.name }}
      </button>
    </div>
    <craft-log v-if="part === 'log'" />
    <p v-else-if="!bench.ready.value" class="text-gray-400">
      Loading the crafting tables.
    </p>
    <template v-else>
      <div class="flex flex-wrap items-end gap-x-5 gap-y-2">
        <label :class="$style.field"
          >Slot
          <select v-model="slot" data-test="bench-slot">
            <option v-for="s in slots" :key="s" :value="s">{{ s }}</option>
          </select>
        </label>
        <label :class="$style.field"
          >Base
          <select v-model="base" data-test="bench-base">
            <option v-for="b in bases" :key="b" :value="b">{{ b }}</option>
          </select>
        </label>
        <label :class="$style.field"
          >Item level
          <input v-model.number="level" type="number" min="1" max="100" />
        </label>
        <label :class="$style.field"
          >A white one costs
          <span
            ><input v-model.number="basePrice" type="number" min="0" /> ex</span
          >
        </label>
      </div>

      <p v-if="slot.startsWith('Set')" class="text-gray-400">
        The base decides most of a weapon's damage, and the fit below only
        counts its mods. Take the best base your level allows.
      </p>

      <template v-if="plan">
        <p class="tnum text-gray-300">
          Goal: a fit of {{ plan.goal
          }}<template v-if="plan.worn != null"
            >, because your {{ slotWords(slot) }} has
            {{ round(plan.worn) }}</template
          ><template v-else
            >, a decent first piece. Import your character or save what you
            wear, and the goal is to beat that</template
          >.
          <template v-if="!plan.ways.length"
            >None of the ways gets there more than 1 in 100 times. Buy this
            one.</template
          >
        </p>
        <section v-if="best" :class="$style.sides">
          <div data-test="bench-craft">
            <h3>Craft it</h3>
            <p class="tnum text-2xl text-gray-100">
              about {{ fmtEx(best.total) }}
            </p>
            <p class="tnum text-gray-400">
              Until one works, bases included. One try costs
              {{ fmtEx(best.cost + price) }} and works
              {{ roughly(best.chance) }} times.
            </p>
          </div>
          <div data-test="bench-buy">
            <h3>Buy it finished</h3>
            <template v-if="offer">
              <p class="tnum text-2xl text-gray-100">
                {{ num(offer.priceAmount) }} {{ offer.priceCurrency }}
              </p>
              <p class="tnum text-gray-400">
                Fit {{ offer.fit.score }}: {{ offer.mods.join(", ") }}
              </p>
            </template>
            <p v-else-if="said" class="text-gray-300">{{ said }}</p>
            <button
              v-if="want"
              class="btn mt-1"
              :disabled="busy"
              data-test="bench-find"
              @click="find"
            >
              {{ busy ? "Looking" : offer || said ? "Look again" : "Find one" }}
            </button>
            <button v-if="link" class="btn ml-2 mt-1" @click="openLink">
              Trade site
            </button>
          </div>
        </section>
        <p
          v-if="answer"
          class="text-lg"
          :class="answer.craft ? 'text-ember-400' : 'text-green-400'"
          data-test="bench-answer"
        >
          {{ answer.text }}
        </p>

        <section v-if="best">
          <h3 class="flex items-center gap-3">
            How to craft it
            <button
              class="btn"
              data-test="craft-start"
              @click="
                startCraft({ name: base, start: price, planned: best.total })
              "
            >
              I'm crafting this, count what it costs
            </button>
          </h3>
          <craft-steps
            :steps="best.steps"
            roomy
            :route="plan.route"
            :plan="best"
          >
            Check it with {{ startKey }} after each step to see its fit.
            Starting over before the dear orbs is what keeps this cheap.
          </craft-steps>
          <craft-ways
            :ways="plan.ways.slice(1).map((w) => ({ ...w, end: w.total }))"
            last="Until one works"
          >
            “Until one works” counts the bases and the orbs of the tries that
            fail. The cheapest by that count is the one above.
          </craft-ways>
        </section>
        <section v-if="plan.wanted.length">
          <h3>Mods to hope for</h3>
          <table class="tnum w-full">
            <tr
              v-for="w in plan.wanted"
              :key="w.best"
              class="border-t border-gray-700"
            >
              <td class="py-1 pr-4 text-gray-100">{{ w.label }}</td>
              <td class="pr-4 text-gray-400">
                {{ w.side === "p" ? "prefix" : "suffix" }}
              </td>
              <td class="text-gray-400">
                best at item level {{ level }}: {{ w.best }}
              </td>
            </tr>
          </table>
        </section>
        <p class="text-gray-500">
          Rough odds, and still luck: the game doesn't publish the real ones.
          Orb prices are poe.ninja's and shift fast. What the base has built in
          isn't counted.
        </p>
      </template>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, shallowRef, toRef, watch } from "vue";
import { AppConfig } from "../Config";
import { useLeagues } from "../background/Leagues";
import type { PriceCheckWidget } from "../overlay/interfaces";
import { slotWords } from "./build";
import { roughly } from "./craft";
import CraftLog from "./CraftLog.vue";
import { views } from "./nav";
import { startCraft } from "./use-craft-log";
import CraftSteps from "./CraftSteps.vue";
import CraftWays from "./CraftWays.vue";
import { Offer, shop } from "./shop";
import { suggest, wantIn } from "./suggest";
import { useCraft } from "./use-craft";
import { num, useMoney } from "./useMoney";

const PARTS = [
  { id: "plan", name: "Plan a craft" },
  { id: "log", name: "Crafting log" },
] as const;
const part = toRef(views, "craft");

/** From a white base to something you would wear, next to the price of buying it */
const KINDS: Record<string, [kind: string, itemClass: string]> = {
  "Set I main hand": ["Dagger", "Daggers"],
  "Set I off hand": ["Dagger", "Daggers"],
  "Helmet": ["Helmet", "Helmets"],
  "Body armour": ["Body Armour", "Body Armours"],
  "Gloves": ["Gloves", "Gloves"],
  "Boots": ["Boots", "Boots"],
  "Amulet": ["Amulet", "Amulets"],
  "Left ring": ["Ring", "Rings"],
  "Right ring": ["Ring", "Rings"],
  "Belt": ["Belt", "Belts"],
};

/** what to start with when nothing is worn there */
const COMMON: Record<string, string> = {
  Ring: "Sapphire Ring",
  Amulet: "Crimson Amulet",
};

const { fmtEx, toEx } = useMoney();
const bench = useCraft();
const leagues = useLeagues();
const cfg = computed(() => AppConfig().gloam);
const startKey = computed(() => {
  const w = AppConfig<PriceCheckWidget>("price-check")!;
  return `${w.hotkeyHold} + ${w.hotkey === "Equal" ? "=" : w.hotkey}`;
});
const round = (n: number) => Math.round(n * 10) / 10;

const worn = (at: string) => cfg.value.worn.find((w) => w.slot === at);
/** other weapons than daggers have no wish list here */
const slots = computed(() =>
  Object.keys(KINDS).filter((s) => {
    const base = worn(s)?.base;
    const kind = base ? bench.kind(base) : null;
    return !kind || kind === KINDS[s][0];
  }),
);
/** the piece that would help most, as on What to fix */
const weakest = () =>
  suggest(cfg.value).find((s) => s.want && slots.value.includes(s.want.slot))
    ?.want?.slot ?? "Left ring";

const slot = shallowRef(weakest());
const bases = computed(() => bench.bases(KINDS[slot.value][0]));
const base = shallowRef("");
watch(
  [slot, bases],
  () => {
    const own = worn(slot.value)?.base;
    base.value =
      [own, COMMON[KINDS[slot.value][0]]].find(
        (b) => b && bases.value.includes(b),
      ) ??
      bases.value[0] ??
      "";
  },
  { immediate: true },
);
const level = shallowRef(75);
const basePrice = shallowRef(1);
const price = computed(() => Math.max(0, Number(basePrice.value) || 0));

const plan = computed(() =>
  base.value
    ? bench.scratchFor(
        base.value,
        KINDS[slot.value][1],
        Math.min(100, Math.max(1, Math.round(Number(level.value)) || 1)),
        slot.value,
        price.value,
      )
    : null,
);
const best = computed(() => plan.value?.ways[0]);

// ---- the finished one
const want = computed(() => wantIn(slot.value, cfg.value));
const busy = shallowRef(false);
const said = shallowRef("");
const link = shallowRef("");
const offer = shallowRef<Offer | null>(null);
let turn = 0;
watch([slot, () => cfg.value.charId], () => {
  turn += 1;
  busy.value = false;
  said.value = "";
  link.value = "";
  offer.value = null;
});

async function find() {
  const league = leagues.selectedId.value;
  if (!want.value || !league || busy.value || !plan.value) return;
  const at = ++turn;
  const { goal } = plan.value;
  busy.value = true;
  said.value = "";
  offer.value = null;
  // dearer than crafting it is no help
  const most = Math.max(cfg.value.budgetEx, Math.ceil(best.value?.total ?? 0));
  try {
    const got = await shop(
      want.value,
      { ...cfg.value, budgetEx: most },
      league,
    );
    if (at !== turn) return;
    link.value = got.link;
    const ex = (o: Offer) => toEx(o.priceAmount, o.priceCurrency) ?? Infinity;
    offer.value =
      got.offers
        .filter((o) => o.fit.score >= goal)
        .sort((a, b) => ex(a) - ex(b))[0] ?? null;
    if (!offer.value) {
      said.value = got.total
        ? `None of the ${got.offers.length} cheapest listings up to ${fmtEx(most)} is that good.`
        : `Nothing like it up to ${fmtEx(most)}.`;
    }
  } catch (e) {
    if (at !== turn) return;
    const pause = /Retry after (\d+)/.exec((e as Error).message)?.[1];
    said.value = pause
      ? `The trade site wants a ${pause} s break.`
      : "The trade site did not answer.";
  } finally {
    if (at === turn) busy.value = false;
  }
}
const openLink = () => window.open(link.value);

const answer = computed(() => {
  if (!offer.value || !best.value) return null;
  const buy = toEx(offer.value.priceAmount, offer.value.priceCurrency);
  if (buy == null) return null;
  // crafting can run dry long before the average, so it has to be clearly cheaper
  const craft = best.value.total < buy * 0.7;
  return {
    craft,
    text: craft
      ? `Craft it. Buying costs about ${fmtEx(buy - best.value.total)} more.`
      : "Buy it. Crafting is not clearly cheaper, and a bought one is certain.",
  };
});
</script>

<style lang="postcss" module>
.pick {
  @apply rounded border border-gray-700 px-3 py-1 text-gray-400;
  &:hover {
    @apply text-gray-100;
  }
}
.on {
  @apply border-ember-500 bg-gray-700 text-gray-100;
}
.field {
  @apply flex flex-col text-gray-400;

  select,
  input {
    @apply rounded border border-gray-700 bg-gray-900 px-2 py-1 text-gray-100;
  }
  input {
    width: 5rem;
  }
}
.sides {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 18rem), 1fr));
  @apply gap-x-10 gap-y-3;
}
</style>
