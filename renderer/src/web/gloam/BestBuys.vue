<template>
  <section data-test="best-buys">
    <h3 class="font-poe-sc text-lg text-gray-100">Most for your money</h3>
    <p v-if="canTry" class="mb-1">
      <button
        v-if="!trying"
        class="btn-main"
        data-test="try-small"
        @click="trySmall"
      >
        Try runes, catalysts, sure mods, uniques, crafts and the point on my
        amulet
      </button>
      <span v-else-if="engine.error" class="text-gray-400">{{
        sayTrouble()
      }}</span>
      <span v-else-if="left" class="tnum text-gray-400"
        >Trying runes, soul cores, sure mods, uniques, crafts, supports and
        amulet points on your build, {{ left }} to go. This can take a
        minute.</span
      >
      <span v-else class="text-gray-400"
        >Runes, catalysts, essences, Alloys, the Verisium Anvil, uniques,
        crafts, gem levels, gem quality, the next support and the amulet point
        are in the list. More of them under Build, Gems and jewels.</span
      >
    </p>
    <switched-off v-if="trying && !left" />
    <p v-if="unseen.length" class="text-gray-400" data-test="unseen">
      No unique is tried for your {{ unseenWords }}: the app doesn't know what
      you wear there. “Read your gear in” at the top of this page takes them
      from the game.
    </p>
    <buy-together v-if="canTry && trying && !left" />
    <p v-if="!bids.length" class="text-gray-400">
      {{
        offers
          ? "Nothing found so far makes you clearly stronger for its price."
          : "Search the market above, or press Find one on a step further up. What it finds is ranked here by damage and survival for its price."
      }}
    </p>
    <table v-else class="tnum mt-1 w-full" :class="$style.table">
      <tr>
        <th>Slot</th>
        <th>What</th>
        <th>You gain, about</th>
        <th class="text-right">Price</th>
        <th class="text-right">For your money</th>
      </tr>
      <tr v-for="(b, i) in bids" :key="b.id + b.slot" data-test="best-buy">
        <td class="whitespace-nowrap text-gray-400">{{ b.slot }}</td>
        <td class="text-gray-100">
          <item-art
            class="float-left mr-2"
            :named="b.craft ?? b.item ?? b.name"
            :glyph="glyphOfSlot(b.slot)"
            :size="2.25"
          />
          {{ b.name }}
          <span v-if="b.about" class="block text-gray-400">{{ b.about }}</span>
          <span v-if="b.lack" class="block text-ember-400">{{ b.lack }}</span>
        </td>
        <td class="text-gray-100">{{ sayGain(b.gain) }}</td>
        <td class="whitespace-nowrap text-right text-gray-100">
          {{ b.price }}
          <button
            v-if="b.link"
            class="block w-full text-right text-gray-400 underline hover:text-gray-100"
            @click="open(b.link)"
          >
            Trade site
          </button>
          <button
            v-if="b.craft"
            class="block w-full text-right text-gray-400 underline hover:text-gray-100"
            data-test="how-craft"
            @click="show({ tab: 'character', view: 'craft' }, b.slot)"
          >
            How to craft it
          </button>
          <!-- what you can pay today needs no saving -->
          <button
            v-else-if="b.ex > AppConfig().gloam.budgetEx || has(b.name, b.slot)"
            class="block w-full text-right text-gray-400 underline hover:text-gray-100"
            data-test="save-up"
            @click="save(b)"
          >
            {{ has(b.name, b.slot) ? "Saving up" : "Save up for it" }}
          </button>
        </td>
        <td class="text-right" :class="i ? 'text-gray-300' : 'text-green-400'">
          {{ sayRate(b.gain, b.ex, divine) }}
        </td>
      </tr>
    </table>
    <p v-if="bids.length" class="mt-1 text-gray-500">
      Damage and survival added up, divided by the price. Each counts alone, so
      two of the same kind can give less together. Offers sell fast and prices
      shift, so check a piece before you pay.
    </p>
    <why-box title="How damage and survival are worked out">
      <p>
        <b class="text-gray-100">Survival</b> is how much raw damage it takes to
        kill you:
        {{
          life
            ? `your ${num(life)} life${es ? ` and ${num(es)} energy shield` : ""}`
            : "your life and energy shield"
        }}
        over what your resistances let through, for equal parts physical, fire,
        cold, lightning and chaos.
        <template v-if="whole"
          >With your whole build known, armour, evasion, block and energy shield
          of the piece itself count too.</template
        >
        <template v-if="!life">
          Your life isn't known yet, so for now it counts resistances only. Read
          in your character, or its panel with your life in sight, to add
          it.</template
        >
      </p>
      <p>
        That is why a resistance helps more the closer it gets to its cap: from
        65% to 75% you take 35% of a hit, then 25%, which is almost a third
        less.
      </p>
      <p>
        <b class="text-gray-100">Damage</b> is
        <template v-if="whole"
          >that of your whole build with the new piece on, worked out with Path
          of Building's rules: tree, gems, supports, jewels and minions
          included.</template
        >
        <template v-else
          >your weapon's hits, with the flat damage, attack speed, crit and
          melee levels of the new piece in place of the old one's.
          <template v-if="!armed">
            {{
              holds
                ? "What you hold has no hits of its own, so damage isn't counted until your whole build is worked out."
                : "Your weapons aren't saved yet, so it isn't counted."
            }}</template
          ></template
        >
      </p>
      <p>
        <template v-if="whole"
          >A piece with empty sockets is counted with the runes you have in the
          old one.</template
        >
        <template v-else
          >Both are estimates to compare pieces with. Armour counts against
          physical hits and evasion against all of them, at the level you are.
          Special effects are left out.</template
        >
      </p>
    </why-box>
  </section>
</template>

<script setup lang="ts">
import ItemArt from "@/web/ui/ItemArt.vue";
import { glyphOfSlot } from "@/web/ui/art";
import { computed } from "vue";
import { Bid, byThePiece, sayGain, sayRate } from "./gains";
import { AppConfig } from "../Config";
import BuyTogether from "./BuyTogether.vue";
import SwitchedOff from "./SwitchedOff.vue";
import { attributesOf, engine, sayTrouble } from "./full-damage";
import { slotWords } from "./build";
import { playOf } from "./style";
import { show } from "./nav";
import { useGoals } from "./use-goals";
import { useOffers } from "./use-offers";
import { num, useMoney } from "./useMoney";
import WhyBox from "./WhyBox.vue";

const { rates } = useMoney();
const { me, offers, bids, trying, left, trySmall, unseen } = useOffers();
const unseenWords = computed(() =>
  unseen.value
    .map((s) => slotWords(s))
    .join(", ")
    .replace(/, ([^,]*)$/, " and $1"),
);
const canTry = computed(() => {
  const cfg = AppConfig().gloam;
  return Boolean(cfg.character?.code) && !playOf(cfg).ssf;
});
const divine = computed(() => rates().divine);
const life = computed(() => me.value.stats?.Life);
const es = computed(() => me.value.stats?.EnergyShield);
const whole = computed(
  () =>
    bids.value.some((b) => b.gain.whole) ||
    attributesOf(AppConfig().gloam) != null,
);
const holds = computed(() =>
  me.value.worn.some((w) => w.slot.startsWith("Set I ")),
);
const armed = computed(() =>
  me.value.worn.some((w) => w.slot.startsWith("Set I ") && w.damage),
);

const { add, has } = useGoals();
function save(b: Bid) {
  add({
    name: b.name,
    about: b.slot,
    ex: b.ex,
    link: b.link,
    ...(b.item && { art: b.item }),
    ...(byThePiece(b.slot) && { live: b.name, art: b.name }),
  });
}
const open = (link: string) => window.open(link);
</script>

<style lang="postcss" module>
.table {
  th {
    @apply pr-4 font-normal text-gray-500;
    &:not(:global(.text-right)) {
      @apply text-left;
    }
  }
  td {
    @apply border-t border-gray-700 py-1 pr-4 align-top;
  }
  th:last-child,
  td:last-child {
    @apply pr-0;
  }
}
</style>
