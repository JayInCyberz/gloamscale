<template>
  <div class="flex flex-col gap-4">
    <section class="flex items-start gap-6">
      <div>
        <p class="mb-1 text-gray-400">Drops to show</p>
        <div :class="$style.pick" role="group" aria-label="Drops to show">
          <button
            v-for="(b, i) in BASES"
            :key="b.file"
            :aria-pressed="strict === i"
            :class="{ [$style.on]: strict === i }"
            @click="set({ strict: i })"
          >
            {{ b.name }}
          </button>
        </div>
        <label class="mt-3 flex items-center gap-2">
          <input
            type="checkbox"
            :checked="loot.gear"
            @change="set({ gear: !loot.gear })"
          />
          Highlight rares your build can wear
        </label>
        <p v-if="loot.gear" class="mt-1 leading-snug text-gray-400">
          {{ weapons.join(", ") }}, evasion and energy shield pieces{{
            ringText
          }}.
        </p>
        <label class="mt-3 flex items-center gap-2">
          <input
            type="checkbox"
            :checked="own"
            data-test="loot-own"
            @change="set({ own: !own })"
          />
          Strict: only my class and what sells
        </label>
        <p v-if="own" class="mt-1 max-w-md leading-snug text-gray-400">
          Hides
          {{
            weapons.length > 1
              ? "weapons you and your build don't hold"
              : "every weapon but daggers"
          }}
          and pieces with armour, unless they could sell. Currency under
          {{ fmtEx(cfg.minSellEx / 2) }} is shown plain.
        </p>
      </div>
      <div class="flex-1" />
      <div class="w-80">
        <button
          class="btn-main w-full"
          :disabled="busy || !tiers || !drops.length"
          data-test="loot-save"
          @click="save"
        >
          {{ busy ? "Saving…" : "Save filter to the game" }}
        </button>
        <p v-if="error" class="mt-1 leading-snug text-red-400">{{ error }}</p>
        <p v-else-if="status" class="mt-1 leading-snug text-gray-300">
          {{ status }}
        </p>
        <div v-if="askFolder" class="mt-2">
          <input
            v-model="folder"
            :class="$style.path"
            spellcheck="false"
            placeholder="C:\Users\you\Documents\My Games\Path of Exile 2"
            aria-label="Filter folder"
          />
          <p class="mt-1 leading-snug text-gray-400">
            The game opens this folder with the folder button beside Item
            Filter.
          </p>
        </div>
      </div>
    </section>

    <section v-if="done" :class="$style.next">
      <p class="text-gray-100">Now switch it on in the game:</p>
      <ol class="list-decimal pl-5 text-gray-300">
        <li>Options, Game, then Item Filter.</li>
        <li>Press the reload button beside the list.</li>
        <li>Pick Gloamscale and save.</li>
      </ol>
      <p class="mt-1 text-gray-400">
        After a later save, the reload button is enough.
      </p>
    </section>

    <section v-if="!tiers || !drops.length" class="text-gray-400">
      Prices have not loaded yet. Check your connection and the league in
      Settings.
    </section>
    <section v-for="(t, i) in groups" v-else :key="t.name">
      <h3 class="mb-1 flex items-baseline gap-2">
        <span class="font-poe-sc text-lg text-gray-100">{{ t.name }}</span>
        <span class="tnum text-gray-500">{{ t.drops.length }}</span>
      </h3>
      <p v-if="!t.drops.length" class="text-gray-500">None right now.</p>
      <ul class="flex flex-wrap gap-1">
        <li
          v-for="d in t.drops.slice(0, open === i ? undefined : 10)"
          :key="d.name"
          class="tnum rounded-sm border px-1.5 leading-snug"
          :style="{
            color: t.text,
            background: t.back,
            borderColor: t.text,
          }"
        >
          {{ d.name }} <b>{{ fmtEx(d.ex) }}</b>
        </li>
        <li v-if="t.drops.length > 10">
          <button class="btn" @click="open = open === i ? null : i">
            {{ open === i ? "Fewer" : `${t.drops.length - 10} more` }}
          </button>
        </li>
      </ul>
    </section>

    <p class="leading-snug text-gray-500">
      Every other drop follows NeverSink's filter{{
        version ? ` ${version}` : ""
      }}, and drops neither knows stay visible. A filter can't tell what an
      unidentified item rolled, so check what it shows you.
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed, shallowRef } from "vue";
import { AppConfig, saveConfig } from "../Config";
import { Host } from "../background/IPC";
import { usePoeninja } from "../background/Prices";
import { ELEMENTS, LootConfig } from "./config";
import { goalOf } from "./suggest";
import {
  BASES,
  baseVersion,
  cheapDrops,
  isBase,
  knownBases,
  makeFilter,
  movedSince,
  rankDrops,
  strictFor,
  tiersFor,
  weaponsOf,
} from "./loot";
import { useMoney } from "./useMoney";

const cfg = computed(() => AppConfig().gloam);
const loot = computed(() => cfg.value.loot);
const level = computed(() => cfg.value.character?.level ?? cfg.value.level);
const strict = computed(() => loot.value.strict ?? strictFor(level.value));
const own = computed(() => loot.value.own !== false);
const weapons = computed(() =>
  weaponsOf([
    ...cfg.value.worn.map((x) => x.category),
    ...(cfg.value.guide?.gearSets[cfg.value.guide.gearPick]?.gear ?? []).map(
      (x) => x.category,
    ),
  ]),
);
const { listExchange, dbVersion, queuePricesFetch } = usePoeninja();
const { rates, divToEx, fmtEx } = useMoney();
queuePricesFetch();

const tiers = computed(() => {
  // eslint-disable-next-line @typescript-eslint/no-unused-expressions
  dbVersion.value;
  return tiersFor(rates(), cfg.value.minSellEx);
});
const drops = computed(() => {
  // eslint-disable-next-line @typescript-eslint/no-unused-expressions
  dbVersion.value;
  const div = divToEx(1);
  return tiers.value && div ? rankDrops(listExchange(), div, tiers.value) : [];
});
const open = shallowRef<number | null>(null);
const groups = computed(() =>
  (tiers.value ?? []).map((t, i) => ({
    ...t,
    drops: drops.value.filter((d) => d.tier === i),
  })),
);

const short = computed(() =>
  ELEMENTS.filter((el) => {
    const now = cfg.value.res[el];
    return now != null && now < goalOf(el);
  }),
);
const ringText = computed(() =>
  short.value.length
    ? `, and rings with ${short.value.join(" or ")} resistance`
    : "",
);

function set(change: Partial<LootConfig>) {
  Object.assign(loot.value, change);
  saveConfig();
}
/** everything besides prices that changes the file */
const choices = computed(() =>
  JSON.stringify([
    own.value,
    own.value && [weapons.value, cfg.value.minSellEx],
    strict.value,
    loot.value.gear,
    loot.value.gear ? short.value : [],
    loot.value.gear && Math.min(65, level.value),
  ]),
);

// ----------------------------------------------------------------- saving
const busy = shallowRef(false);
const error = shallowRef("");
const done = shallowRef(false);
const askFolder = shallowRef(Boolean(loot.value.folder));
const folder = shallowRef(loot.value.folder);
const version = shallowRef<string | null>(null);

const status = computed(() => {
  const s = loot.value.saved;
  if (!s) return "";
  const when = new Date(s.at).toLocaleString([], {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
  const moved = drops.value.length
    ? movedSince(s.tiers, drops.value).length
    : 0;
  const why =
    s.choices !== choices.value
      ? "Your choices changed since, so save it again."
      : moved
        ? `${moved} drop${moved > 1 ? "s" : ""} changed value since, so save it again.`
        : "Still up to date.";
  return `Saved ${when}. ${why}`;
});

async function loadBase() {
  const { file } = BASES[strict.value];
  try {
    const res = await Host.proxy(
      `raw.githubusercontent.com/NeverSinkDev/NeverSink-Filter-for-PoE2/main/NeverSink%27s%20filter%202%20-%20${file}.filter`,
      { signal: AbortSignal.timeout(15_000) },
    );
    const text = res.ok ? await res.text() : "";
    if (isBase(text)) return text;
  } catch (e) {
    console.warn("Using the filter that came with the app", e);
  }
  const own = await fetch(
    `${import.meta.env.BASE_URL}data/gloam/filter/${file}.filter`,
  );
  const text = await own.text();
  if (!isBase(text)) throw new Error("base filter missing");
  return text;
}

async function save() {
  if (!tiers.value) return;
  busy.value = true;
  error.value = "";
  done.value = false;
  try {
    const now = drops.value;
    const base = await loadBase();
    version.value = baseVersion(base);
    const text = makeFilter(
      base,
      now,
      tiers.value,
      {
        level: level.value,
        gear: loot.value.gear,
        short: short.value,
        own: own.value,
        weapons: weapons.value,
        cheap: cheapDrops(
          listExchange(),
          divToEx(1) ?? 0,
          cfg.value.minSellEx / 2,
        ),
      },
      new Date(),
    );
    const at = folder.value.trim();
    const res = await fetch(
      `/loot-filter${at ? `?folder=${encodeURIComponent(at)}` : ""}`,
      { method: "POST", headers: { "x-gloamscale": "1" }, body: text },
    );
    const said = (await res.json()) as {
      folder: string;
      found: boolean;
      ours: boolean;
      error?: string;
    };
    if (!res.ok) {
      askFolder.value = askFolder.value || !said.found;
      error.value = !said.found
        ? `The game's folder was not found at ${said.folder}. Paste where it is.`
        : !said.ours
          ? "There is already a Gloamscale.filter this app did not make. Rename it first."
          : `The file could not be saved: ${said.error ?? res.status}.`;
      return;
    }
    // names the game's filter list doesn't know yet are not in the file
    const known = knownBases(base);
    const left = now.filter((d) => !known.has(d.name));
    if (left.length) {
      console.warn("Not in the filter:", left.map((d) => d.name).join(", "));
    }
    set({
      folder: at,
      saved: {
        at: Date.now(),
        tiers: Object.fromEntries(now.map((d) => [d.name, d.tier])),
        choices: choices.value,
      },
    });
    askFolder.value = at !== "";
    done.value = true;
  } catch (e) {
    console.error(e);
    error.value = `The filter was not saved: ${(e as Error).message}`;
  } finally {
    busy.value = false;
  }
}
</script>

<style lang="postcss" module>
.pick {
  @apply inline-flex overflow-hidden rounded border border-gray-700;
  button {
    @apply px-3 py-1.5 leading-none text-gray-400;
    &:hover {
      @apply text-gray-100;
    }
    &.on {
      @apply bg-gray-700 text-gray-100;
    }
  }
}
.path {
  @apply w-full rounded border border-gray-700 bg-gray-900 px-2 py-1 text-gray-200;
}
.next {
  border-left: 3px solid theme("colors.ember.500");
  @apply bg-gray-900 px-3 py-2;
}
</style>
