<template>
  <div class="flex flex-wrap gap-x-10 gap-y-5" data-test="setup">
    <ol class="flex w-44 shrink-0 flex-col">
      <li v-for="(s, i) in STEPS" :key="s.id">
        <button
          :class="[$style.step, { [$style.on]: i === at }]"
          :aria-current="i === at ? 'step' : undefined"
          @click="at = i"
        >
          <i
            v-if="ready[s.id]"
            class="fas fa-check w-4 text-xs text-green-400"
            title="Done"
          />
          <span v-else class="tnum w-4">{{ i + 1 }}</span>
          {{ s.name }}
        </button>
      </li>
    </ol>

    <div class="flex min-w-0 max-w-2xl flex-1 basis-96 flex-col gap-4">
      <h2 class="font-poe-sc text-2xl leading-tight text-gray-100">
        {{ step.title }}
      </h2>

      <template v-if="step.id === 'league'">
        <p class="text-gray-300">
          Every price follows it. You can change it at the top of any page.
        </p>
        <p
          v-if="!leagues.list.value.length"
          :class="leagues.error.value ? 'text-red-400' : 'text-gray-400'"
        >
          <template v-if="leagues.error.value">
            The trade site did not send its leagues.
            <button class="btn ml-1" @click="leagues.load()">Try again</button>
          </template>
          <template v-else>Asking the trade site.</template>
        </p>
        <div class="flex flex-col" role="radiogroup" aria-label="League">
          <label
            v-for="l in leagues.list.value"
            :key="l.id"
            :class="$style.choice"
          >
            <input v-model="league" type="radio" name="league" :value="l.id" />
            {{ l.text }}
          </label>
        </div>
      </template>

      <template v-else-if="step.id === 'character'">
        <div class="flex flex-wrap gap-4">
          <label :class="$style.field"
            >Class
            <select v-model="cls" data-test="setup-class">
              <option value="" disabled>Pick one</option>
              <option v-for="c in CLASSES" :key="c">{{ c }}</option>
            </select></label
          >
          <label :class="$style.field"
            >Level
            <input
              :value="cfg.level"
              type="number"
              min="1"
              max="100"
              class="tnum w-20"
              data-test="setup-level"
              @change="setLevel"
          /></label>
          <label :class="$style.field"
            >Name in the game, if you like
            <input v-model.lazy.trim="name" data-test="setup-name"
          /></label>
        </div>
        <div>
          <p class="mb-1 text-gray-100">Resistances</p>
          <div class="flex flex-wrap gap-4">
            <label v-for="el in ELEMENTS" :key="el" :class="$style.field"
              >{{ el[0].toUpperCase() + el.slice(1) }}, %
              <input
                :value="cfg.res[el] ?? ''"
                type="number"
                class="tnum w-20"
                :data-test="`setup-${el}`"
                @change="setRes(el, $event)"
            /></label>
          </div>
          <p class="mt-1 text-gray-400">Type them, or let the app read them:</p>
        </div>
        <sheet-box />
        <play-box />
        <label class="flex items-start gap-2">
          <input v-model="log" type="checkbox" class="mt-1" />
          <span class="text-gray-300"
            >Follow my level, maps and trade whispers. For this it reads the log
            file the game writes, and nothing of it leaves your PC.</span
          >
        </label>
      </template>

      <template v-else-if="step.id === 'keys'">
        <p class="text-gray-300">
          Click a key and press the new one. They work only while the game is in
          front.
        </p>
        <div class="flex max-w-lg flex-col gap-2">
          <settings-hotkey v-for="k in keys" :key="k.name" :schema="k.schema" />
        </div>
        <p v-for="c in clashes" :key="c" class="text-red-400" role="alert">
          {{ c }}
        </p>
        <p
          class="flex items-baseline gap-2"
          :class="tried.ok ? 'text-green-400' : 'text-gray-100'"
          data-test="setup-try"
        >
          <i
            class="fas"
            :class="
              tried.ok ? 'fa-check' : tried.bad ? 'fa-times' : 'fa-angle-right'
            "
          />{{ tried.text }}
        </p>
      </template>

      <template v-else>
        <p class="text-gray-300">
          It marks drops by what they sell for now, and hides gear a
          {{ cls || "class like yours" }} can't use unless it could sell.
        </p>
        <filter-save class="max-w-sm" />
        <p class="text-gray-400">
          It is written again when your level or character changes. How strict
          it is and more is under Loot.
        </p>
      </template>

      <div class="flex items-center gap-3 border-t border-gray-700 pt-4">
        <button v-if="at" class="btn" @click="at--">Back</button>
        <button
          class="btn-main"
          data-test="setup-next"
          @click="last ? finish('done') : at++"
        >
          {{ last ? "Done, test everything" : "Next" }}
        </button>
        <span class="flex-1" />
        <button
          v-if="cfg.setup !== 'done'"
          class="text-gray-400 hover:text-gray-100"
          @click="finish('later')"
        >
          Do this later
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import {
  computed,
  onActivated,
  onDeactivated,
  onMounted,
  onUnmounted,
  shallowRef,
  watch,
} from "vue";
import type { Health } from "@ipc/health";
import { AppConfig, saveConfig } from "../Config";
import { useLeagues } from "../background/Leagues";
import { usePoeninja } from "../background/Prices";
import { PriceCheckWidget } from "../overlay/widgets";
import { clashing } from "../settings/clashing";
import SettingsHotkey from "../settings/SettingsHotkey.vue";
import { Element, ELEMENTS, Setup } from "./config";
import FilterSave from "./FilterSave.vue";
import { keyName, tryKey } from "./health";
import { CLASSES } from "./kit";
import { go } from "./nav";
import { active, classNow } from "./profiles";
import PlayBox from "./PlayBox.vue";
import SheetBox from "./SheetBox.vue";
import { useProfiles } from "./use-profiles";

const STEPS = [
  { id: "league", name: "League", title: "Which league do you play?" },
  { id: "character", name: "Character", title: "Who do you play?" },
  { id: "keys", name: "Keys", title: "Your keys" },
  { id: "filter", name: "Loot filter", title: "A loot filter for you" },
] as const;

const at = shallowRef(0);
const step = computed(() => STEPS[at.value]);
const last = computed(() => at.value === STEPS.length - 1);

const cfg = computed(() => AppConfig().gloam);
const pc = computed(() => AppConfig<PriceCheckWidget>("price-check")!);

// ---- league
const leagues = useLeagues();
const { queuePricesFetch } = usePoeninja();
const league = computed({
  get: () => leagues.selectedId.value,
  set(id) {
    leagues.selectedId.value = id;
    saveConfig();
    queuePricesFetch();
  },
});

// ---- character
const { edit } = useProfiles();
const cls = computed({
  get: () => classNow(cfg.value),
  set: (className) => edit(cfg.value.charId, { className }),
});
const name = computed({
  get: () => active(cfg.value).name,
  set: (to) => edit(cfg.value.charId, { name: to }),
});
const numberOf = (e: Event) => {
  const text = (e.target as HTMLInputElement).value.trim();
  return text === "" || !Number.isFinite(Number(text)) ? null : Number(text);
};
function setLevel(e: Event) {
  const n = numberOf(e);
  if (n) cfg.value.level = Math.max(1, Math.min(100, Math.round(n)));
  saveConfig();
}
function setRes(el: Element, e: Event) {
  cfg.value.res = { ...cfg.value.res, [el]: numberOf(e) };
  saveConfig();
}
const log = computed({
  get: () => AppConfig().readClientLog,
  set(on) {
    AppConfig().readClientLog = on;
    saveConfig();
  },
});

// ---- keys
const field = <T extends object, K extends keyof T>(of: () => T, key: K) =>
  computed<string | null>({
    get: () => of()[key] as string | null,
    set(to) {
      of()[key] = to as T[K];
      saveConfig();
    },
  });
const hold = field(() => pc.value, "hotkeyHold");
const check = field(() => pc.value, "hotkey");
const menu = field(() => AppConfig(), "overlayKey");
const screen = field(() => cfg.value, "screenKey");
const sheet = field(() => cfg.value, "sheetKey");
const find = field(() => cfg.value, "findKey");
const keys = [
  {
    name: "check",
    schema: {
      translationKey: "price_check.hotkey_glance",
      config: { modKey: hold, nonModKey: check },
      required: true,
    },
  },
  {
    name: "screen",
    schema: {
      translationKey: "price_check.hotkey_screen",
      config: screen,
    },
  },
  {
    name: "sheet",
    schema: { translationKey: "price_check.hotkey_sheet", config: sheet },
  },
  {
    name: "find",
    schema: { translationKey: "price_check.hotkey_find", config: find },
  },
  {
    name: "menu",
    schema: {
      translationKey: "price_check.hotkey_menu",
      config: menu,
      required: true,
    },
  },
];
const checkKey = computed(() =>
  [hold.value, check.value].filter(Boolean).join(" + "),
);
const clashes = computed(() =>
  clashing([
    { name: "Price check", key: checkKey.value },
    { name: "Rewards and favours", key: screen.value },
    { name: "Character panel", key: sheet.value },
    { name: "Search everything", key: find.value },
    { name: "Menu", key: menu.value },
  ]),
);
const health = shallowRef<Health>();
const tried = computed(() => tryKey(health.value, keyName(checkKey.value)));

const ready = computed<Record<(typeof STEPS)[number]["id"], boolean>>(() => ({
  league: at.value > 0 && Boolean(league.value),
  character:
    Boolean(cls.value) && ELEMENTS.some((el) => cfg.value.res[el] != null),
  keys: tried.value.ok,
  filter: cfg.value.loot.saved != null,
}));

// a changed key goes on trial again
let timer: ReturnType<typeof setInterval> | undefined;
async function look() {
  try {
    health.value = (await (await fetch("/status/health")).json()) as Health;
  } catch {}
}
function stop() {
  clearInterval(timer);
  timer = undefined;
}
const seen = shallowRef(false);
watch(
  [step, seen],
  () => {
    stop();
    if (seen.value && step.value.id === "keys") {
      look();
      timer = setInterval(look, 1000);
    }
  },
  { immediate: true },
);
onMounted(() => (seen.value = true));
onActivated(() => (seen.value = true));
onDeactivated(() => (seen.value = false));
onUnmounted(stop);

function finish(how: Setup) {
  cfg.value.setup = how;
  saveConfig();
  at.value = 0;
  go(how === "done" ? { tab: "health" } : { tab: "home" });
}
</script>

<style lang="postcss" module>
.step {
  @apply flex w-full items-baseline gap-2 border-l-2 border-gray-700 px-3 py-2 text-left text-gray-400;
  &:hover {
    @apply text-gray-100;
  }
  &.on {
    @apply border-ember-500 text-gray-100;
  }
}
.choice {
  @apply flex cursor-pointer items-center gap-2 border-t border-gray-700 py-2 text-gray-100;
  input {
    accent-color: theme("colors.ember.500");
  }
}
.field {
  @apply flex flex-col gap-1 text-gray-400;
  input,
  select {
    @apply rounded border border-gray-700 bg-gray-900 px-2 py-1 text-gray-100;
  }
}
</style>
