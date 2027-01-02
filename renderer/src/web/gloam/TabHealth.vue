<template>
  <div style="max-width: 64rem" class="flex flex-col gap-5" data-test="health">
    <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
      <h2
        class="flex-1 text-xl leading-tight"
        :class="INK[now.state]"
        data-test="verdict"
      >
        {{ now.text }}
      </h2>
      <button
        :class="writing ? 'btn' : 'btn-main'"
        @click="writing ? close() : write()"
      >
        {{ writing ? "Back to the checks" : "Write a report" }}
      </button>
    </div>

    <section v-if="writing" class="flex flex-col gap-2">
      <label class="text-gray-400" for="gloam-note"
        >What went wrong? You can leave this empty.</label
      >
      <textarea
        id="gloam-note"
        v-model="note"
        rows="2"
        :class="$style.box"
        placeholder="The tag showed on the wrong screen"
      />
      <div class="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
        <p class="min-w-0 flex-1 text-gray-300">
          This is all of it. Names, whispers, links and folders are left out.
          Nothing is sent until you paste it somewhere.
        </p>
        <button class="btn-main" @click="copy">
          {{ copied ? "Copied" : "Copy report" }}
        </button>
      </div>
      <pre :class="$style.report" data-test="report">{{ report }}</pre>
    </section>

    <template v-else>
      <p v-if="!health" class="text-gray-400">
        {{ failed ? "Gloamscale does not answer." : "Looking." }}
      </p>
      <section v-for="g in groups" :key="g.id">
        <h3 class="font-poe-sc text-lg text-gray-100">{{ g.name }}</h3>
        <p v-if="g.hint" class="mb-1 text-gray-400">{{ g.hint }}</p>
        <ul>
          <li
            v-for="r in g.rows"
            :key="r.id"
            :class="$style.row"
            :data-row="r.id"
            :data-state="r.state"
          >
            <i class="fas w-4 text-center" :class="ICON[r.state]" />
            <div class="min-w-0 flex-1">
              <span class="block text-gray-100"
                >{{ r.title }}
                <span class="sr-only">{{ SAY[r.state] }}</span></span
              >
              <span class="tnum block leading-snug text-gray-400">{{
                r.text
              }}</span>
            </div>
            <button
              v-if="r.act"
              class="btn"
              :disabled="busy === r.act.do"
              @click="run(r.act.do)"
            >
              {{ r.act.name }}
            </button>
            <div v-if="r.ask" class="flex items-center gap-2">
              <span class="text-gray-300">{{ r.ask }}</span>
              <button
                v-for="yes in [true, false]"
                :key="String(yes)"
                class="btn"
                :class="{ '!border-ember-500': answers[r.id] === yes }"
                :aria-pressed="answers[r.id] === yes"
                @click="answers = { ...answers, [r.id]: yes }"
              >
                {{ yes ? "Yes" : "No" }}
              </button>
            </div>
          </li>
        </ul>
      </section>
      <section v-if="cfg.wrong.length">
        <h3 class="font-poe-sc text-lg text-gray-100">Wrong prices</h3>
        <wrong-price />
      </section>
      <backup-box />
    </template>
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
import { Host } from "../background/IPC";
import { useLeagues } from "../background/Leagues";
import { usePoeninja } from "../background/Prices";
import { PriceCheckWidget } from "../overlay/widgets";
import { clashing } from "../settings/clashing";
import { CRAFT_OMENS } from "./bench";
import { statsNow } from "./char-sheet";
import { ELEMENTS } from "./config";
import { loadFlips } from "./flips";
import {
  checkUp,
  GROUPS,
  keyName,
  PageFacts,
  reportText,
  Row,
  State,
  verdict,
} from "./health";
import { useMoney } from "./useMoney";
import BackupBox from "./BackupBox.vue";
import WrongPrice from "./WrongPrice.vue";

const ICON: Record<State, string> = {
  ok: "fa-check text-green-400",
  bad: "fa-exclamation-triangle text-red-400",
  wait: "fa-ellipsis-h text-gray-500",
  off: "fa-minus text-gray-600",
};
const INK: Record<State, string> = {
  ok: "text-green-400",
  bad: "text-red-400",
  wait: "text-gray-100",
  off: "text-gray-100",
};
const SAY: Record<State, string> = {
  ok: "works",
  bad: "has a problem",
  wait: "not tried yet",
  off: "is off",
};

const cfg = computed(() => AppConfig().gloam);
const leagues = useLeagues();
const prices = usePoeninja();
const { itemEx } = useMoney();

const health = shallowRef<Health>();
const failed = shallowRef(false);
const filter = shallowRef<PageFacts["filter"]>(null);
const flips = shallowRef<PageFacts["flips"]>(null);
const answers = shallowRef<Record<string, boolean>>({});
const busy = shallowRef("");
const time = shallowRef(Date.now());

async function look() {
  time.value = Date.now();
  try {
    health.value = (await (await fetch("/status/health")).json()) as Health;
    failed.value = false;
  } catch {
    failed.value = true;
  }
}
async function lookFilter() {
  const at = encodeURIComponent(cfg.value.loot.folder);
  try {
    const res = await fetch(`/loot-filter?folder=${at}`, {
      headers: { "x-gloamscale": "1" },
    });
    filter.value = (await res.json()) as PageFacts["filter"];
  } catch {}
}
async function askFlips() {
  flips.value = "busy";
  try {
    const { hours, asOf } = await loadFlips(leagues.selectedId.value ?? "");
    flips.value = { hours, asOf };
  } catch (e) {
    flips.value = { error: (e as Error).message };
  }
}

const counted = computed(() => {
  // eslint-disable-next-line @typescript-eslint/no-unused-expressions
  prices.dbVersion.value;
  const names = prices.listPriced().map((r) => r.name);
  return {
    count: names.length,
    omens: names.filter((n) => n.startsWith("Omen of ")).length,
    bones: names.filter((n) => / (Rib|Jawbone|Collarbone|Cranium)$/.test(n))
      .length,
    missing: CRAFT_OMENS.filter((n) => itemEx(n) == null),
  };
});

const attributes = computed(() => {
  const { Str, Dex, Int } = statsNow(cfg.value);
  return !cfg.value.sheet?.attrs || Dex == null ? undefined : [Str, Dex, Int];
});
const rows = computed<Row[]>(() => {
  if (!health.value) return [];
  const pc = AppConfig<PriceCheckWidget>("price-check")!;
  const check = [pc.hotkeyHold, pc.hotkey].filter(Boolean).join(" + ");
  const { trade, sheet, screenKey, sheetKey, charId } = cfg.value;
  const facts: PageFacts = {
    league: leagues.selectedId.value ?? "",
    leagues: {
      busy: leagues.isLoading.value,
      error: leagues.error.value,
      count: leagues.list.value.length,
    },
    prices: { busy: prices.isLoading.value, ...counted.value },
    fromExchange: prices.fromExchange.value,
    noPrice: counted.value.missing,
    flips: flips.value,
    filter: filter.value,
    sheet:
      sheet && sheet.char === charId
        ? {
            at: sheet.at,
            read: ELEMENTS.length - sheet.unclear.length,
            unclear: sheet.unclear,
          }
        : null,
    gear: cfg.value.gearSeen,
    attributes: attributes.value,
    keys: {
      check: keyName(check),
      quick: cfg.value.quickKey && keyName(cfg.value.quickKey),
      screen: screenKey && keyName(screenKey),
      sheet: sheetKey && keyName(sheetKey),
    },
    popup: trade.popup && AppConfig().readClientLog,
    clashes: clashing([
      { name: "Price check", key: check },
      { name: "Menu", key: AppConfig().overlayKey },
      { name: "Rewards and favours", key: screenKey },
      { name: "Character panel", key: sheetKey },
      { name: "Search everything", key: cfg.value.findKey },
      { name: "Reload the loot filter", key: cfg.value.reloadKey },
      { name: "Invite", key: trade.inviteKey },
      { name: "Trade", key: trade.tradeKey },
      { name: "Thanks", key: trade.thanksKey },
      { name: "Wait", key: trade.waitKey },
      { name: "Hideout", key: trade.hideoutKey },
      { name: "Close whisper", key: trade.dismissKey },
    ]),
    update: Host.updateInfo.value,
    answers: answers.value,
  };
  return checkUp(health.value, facts, time.value);
});
const groups = computed(() =>
  GROUPS.map((g) => ({
    ...g,
    rows: rows.value.filter((r) => r.group === g.id),
  })).filter((g) => g.rows.length),
);
const now = computed(() =>
  rows.value.length
    ? verdict(rows.value)
    : { state: "wait" as State, text: "Check-up" },
);

async function run(what: NonNullable<Row["act"]>["do"]) {
  if (what === "flips") askFlips();
  else if (what === "prices") {
    prices.queuePricesFetch();
  } else if (what === "log") {
    AppConfig().readClientLog = true;
    saveConfig();
  } else {
    busy.value = what;
    const { popup: _, ...rest } = answers.value;
    answers.value = rest;
    await fetch("/status/sample", {
      method: "POST",
      headers: { "x-gloamscale": "1" },
    }).catch(() => {});
    busy.value = "";
  }
}

// ---- the report holds still while you read it
const writing = shallowRef<{ rows: Row[]; health: Health } | null>(null);
const note = shallowRef("");
const copied = shallowRef(false);
async function write() {
  await look();
  if (health.value) writing.value = { rows: rows.value, health: health.value };
}
function close() {
  writing.value = null;
}
const names = computed(() => [
  ...cfg.value.chars.map((c) => c.name),
  ...cfg.value.notMine,
  // the account in the link to your poe.ninja page
  ...cfg.value.myLink.split(/[/?=&]/).slice(3),
]);
const report = computed(() =>
  writing.value
    ? reportText(
        writing.value.rows,
        writing.value.health,
        answers.value,
        note.value,
        names.value,
      )
    : "",
);
async function copy() {
  await navigator.clipboard.writeText(report.value);
  copied.value = true;
  setTimeout(() => (copied.value = false), 1500);
}

// the leagues come in a moment after the page
watch(
  leagues.selectedId,
  (id) => {
    if (id) askFlips();
  },
  { immediate: true },
);

let timer: ReturnType<typeof setInterval> | undefined;
function start() {
  if (timer) return;
  timer = setInterval(look, 1000);
  look();
  lookFilter();
  prices.queuePricesFetch();
}
function stop() {
  clearInterval(timer);
  timer = undefined;
}
onMounted(start);
onActivated(start);
onDeactivated(stop);
onUnmounted(stop);
</script>

<style lang="postcss" module>
.row {
  @apply flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-gray-700 py-2;
}
.box {
  @apply w-full resize-y rounded border border-gray-700 bg-gray-900 px-2 py-1 text-gray-100;
}
.report {
  max-height: 60vh;
  user-select: text;
  @apply overflow-auto whitespace-pre-wrap break-words rounded border border-gray-700 bg-gray-900 p-3 text-xs leading-relaxed text-gray-200;
}
</style>
