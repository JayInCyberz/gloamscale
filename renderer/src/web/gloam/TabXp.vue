<template>
  <div class="page-cols flex flex-col gap-4">
    <div class="flex flex-col gap-4">
      <div class="flex items-center gap-4">
        <label class="flex flex-col gap-1 text-gray-400">
          Your level
          <span class="flex">
            <button class="btn rounded-r-none px-3" @click="set(level - 1)">
              −
            </button>
            <input
              type="number"
              min="1"
              max="100"
              class="tnum w-14 border-y border-gray-700 bg-gray-900 py-1 text-center text-lg text-gray-100"
              :value="level"
              @change="set(+($event.target as HTMLInputElement).value)"
            />
            <button class="btn rounded-l-none px-3" @click="set(level + 1)">
              +
            </button>
          </span>
        </label>
        <div class="flex-1">
          <p class="text-xl leading-tight text-gray-100" data-test="xp-advice">
            {{ xp.text }}
          </p>
          <p class="text-gray-400">
            Full XP in areas of level {{ xp.low }} to {{ xp.high }}.
          </p>
        </div>
      </div>

      <zone-note v-if="level >= 65" />

      <div>
        <div :class="$style.tiers">
          <div
            v-for="t in xp.tiers"
            :key="t.tier"
            :class="[$style.tier, { [$style.full]: t.share === 1 }]"
            :title="`Tier ${t.tier}, area level ${t.area}: ${pct(t.share)} XP`"
          >
            <span :class="$style.track"
              ><span :style="{ height: pct(t.share) }"
            /></span>
            <span class="tnum">{{ t.tier }}</span>
          </div>
        </div>
        <p class="mt-1 text-gray-500">
          Share of XP you keep per waystone tier. {{ xp.why }}
        </p>
      </div>

      <p v-if="readLog && areaLevel > 1" class="tnum">
        You are in a level {{ areaLevel }} area:
        <b :class="here === 1 ? 'text-green-400' : 'text-red-400'"
          >{{ pct(here) }} XP</b
        >.
      </p>
      <p v-else-if="!readLog" class="text-gray-500">
        The app can follow your level and area by itself.
        <log-button />
      </p>
      <section data-test="death-cost">
        <h3 class="font-poe-sc text-lg text-gray-100">What a death costs</h3>
        <p v-if="hard" class="text-gray-300">
          In hardcore one death ends it: the character moves to softcore for
          good.
        </p>
        <template v-else>
          <p class="text-gray-300">
            {{
              inMaps
                ? `A tenth of level ${level}, so 10% off your XP bar. You never drop a level, so right after levelling there is nothing to lose.`
                : "Nothing in the campaign. From area level 65 on, every waystone, it is 10% of your XP bar."
            }}
          </p>
          <p v-if="inMaps" class="text-gray-400">
            An {{ DEATH.omen }} in your inventory cuts that to 2.5% and is used
            up<template v-if="omen">. One is about {{ fmtEx(omen) }}</template
            >. Carry one for a risky map or when your bar is nearly full.
          </p>
        </template>
      </section>
      <ui-toggle v-model="pill">Small XP bar while playing</ui-toggle>
    </div>

    <section>
      <div class="mb-1 flex items-baseline gap-3">
        <h3 class="font-poe-sc text-lg text-gray-100">Campaign bonuses</h3>
        <span class="tnum text-gray-500"
          >{{ CAMPAIGN.filter((c) => isDone(c.id)).length }} of
          {{ CAMPAIGN.length }}</span
        >
        <div class="flex-1" />
        <button class="btn" data-test="tick-all" @click="tickAll">
          {{ allDone ? "Untick all" : "Tick all" }}
        </button>
        <ui-toggle v-model="resOnly">Resistances only</ui-toggle>
      </div>
      <p v-if="inMaps && !allDone" class="mb-1 text-gray-400">
        Through the campaign already? Tick all, then untick what you skipped.
        What stays open is still there to fetch, and it is free.
      </p>
      <ul>
        <li v-for="c in shown" :key="c.id">
          <label :class="[$style.bonus, { [$style.done]: isDone(c.id) }]">
            <input
              type="checkbox"
              :checked="isDone(c.id)"
              @change="toggle(c.id)"
            />
            <span class="tnum w-10 text-gray-500">Act {{ c.act }}</span>
            <span class="flex-1"
              >{{ c.what }}
              <span class="text-gray-500">{{ c.where }}</span></span
            >
            <span
              class="text-right"
              :class="c.res ? 'text-ember-400' : 'text-gray-300'"
              >{{ c.gives }}</span
            >
          </label>
        </li>
      </ul>
      <h3 class="font-poe-sc mt-4 text-lg text-gray-100">
        Permanent bonuses in the endgame
      </h3>
      <p class="mb-1 text-gray-400">
        Each once per character. A Remnant that offers a Boon is rare, and a
        Boon can't be bought, so take it over a few divines. Only Aldur's
        Legacy, which the same Remnants can offer, is worth far more: about 280
        divine on January 1, and it buys you better gear than any Boon. The
        Martyr's point needs the league's first level 100 Martyr: softcore has
        had it since mid-December, hardcore and self-found leagues need their
        own.
      </p>
      <ul data-test="after-campaign">
        <li v-for="c in later" :key="c.id">
          <label :class="[$style.bonus, { [$style.done]: isDone(c.id) }]">
            <input
              type="checkbox"
              :checked="isDone(c.id)"
              @change="toggle(c.id)"
            />
            <span class="flex-1"
              >{{ c.what }}
              <span class="text-gray-500">{{ c.where }}</span></span
            >
            <span
              class="text-right"
              :class="c.res ? 'text-ember-400' : 'text-gray-300'"
              >{{ c.gives }}</span
            >
          </label>
        </li>
      </ul>
    </section>
  </div>
</template>

<script setup lang="ts">
import LogButton from "./LogButton.vue";
import ZoneNote from "./ZoneNote.vue";
import { computed, ref } from "vue";
import UiToggle from "@/web/ui/UiToggle.vue";
import { AppConfig } from "../Config";
import { useClientLog } from "../client-log/client-log";
import type { XpWidget } from "../leveling/widget";
import { bestTier, xpLimit } from "./farms";
import { needRes, playOf } from "./style";
import { advise, DEATH, tierLevel, xpShare } from "./xp";
import { useMoney } from "./useMoney";
import { AFTER, CAMPAIGN } from "./campaign";

const cfg = computed(() => AppConfig().gloam);
const { playerLevel: level, areaLevel, setPlayerLevel } = useClientLog();
const readLog = computed(() => AppConfig().readClientLog);
const xp = computed(() =>
  advise(
    level.value,
    bestTier({ level: level.value, farmTier: cfg.value.farmTier }) || 16,
    xpLimit(needRes(cfg.value)),
  ),
);
const { itemEx, fmtEx } = useMoney();
const hard = computed(() => playOf(cfg.value).hard);
/** the campaign ends around here, and the log says so sooner */
const inMaps = computed(
  () => level.value >= tierLevel(1) - 3 || areaLevel.value >= DEATH.from,
);
const omen = computed(() =>
  playOf(cfg.value).ssf ? null : itemEx(DEATH.omen),
);
const here = computed(() => xpShare(level.value, areaLevel.value));
const pct = (n: number) => `${Math.floor(n * 100)}%`;

function set(n: number) {
  if (Number.isFinite(n)) {
    const to = Math.max(1, Math.min(100, Math.round(n)));
    cfg.value.level = to;
    setPlayerLevel(to);
  }
}

const pill = computed({
  get: () => AppConfig<XpWidget>("experience-tracker")!.wmWants === "show",
  set(on) {
    AppConfig<XpWidget>("experience-tracker")!.wmWants = on ? "show" : "hide";
  },
});

const resOnly = ref(false);
const shown = computed(() =>
  resOnly.value ? CAMPAIGN.filter((c) => c.res) : CAMPAIGN,
);
const later = computed(() =>
  resOnly.value ? AFTER.filter((c) => c.res) : AFTER,
);
const isDone = (id: string) => cfg.value.campaignDone.includes(id);
const allDone = computed(() => shown.value.every((c) => isDone(c.id)));
function tickAll() {
  const ids = shown.value.map((c) => c.id);
  cfg.value.campaignDone = allDone.value
    ? cfg.value.campaignDone.filter((x) => !ids.includes(x))
    : [...new Set([...cfg.value.campaignDone, ...ids])];
}
function toggle(id: string) {
  cfg.value.campaignDone = isDone(id)
    ? cfg.value.campaignDone.filter((x) => x !== id)
    : [...cfg.value.campaignDone, id];
}
</script>

<style lang="postcss" module>
.tiers {
  @apply flex gap-1;
}
.tier {
  @apply flex flex-1 flex-col items-center gap-1 text-gray-500;
}
.track {
  @apply relative block h-14 w-full overflow-hidden rounded-sm bg-gray-900;

  & > span {
    @apply absolute inset-x-0 bottom-0 bg-gray-700;
  }
}
.full {
  @apply font-semibold text-gray-100;
  .track > span {
    @apply bg-ember-500;
  }
}
.bonus {
  @apply flex cursor-pointer items-baseline gap-2 border-t border-gray-700 px-1 py-1;

  &:hover {
    @apply bg-gray-900;
  }
  input {
    accent-color: theme("colors.ember.500");
    transform: translateY(2px);
  }
}
.done {
  @apply opacity-50;
}
</style>
