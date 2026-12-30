<template>
  <section class="flex flex-col gap-2" data-test="backup">
    <h3 class="font-poe-sc text-lg text-gray-100">Backup</h3>
    <p class="text-gray-400">
      One file with your characters, builds, goals, prices, listings, sales,
      stash, crafts, deaths and settings. For another PC, or before you
      reinstall.
    </p>
    <p v-if="!Host.isBrowserTab" class="text-gray-300">
      Open the browser page for this. Files can't be picked over the game.
    </p>
    <template v-else>
      <div class="flex flex-wrap items-center gap-2">
        <button class="btn" :disabled="busy" @click="save">
          Save a backup
        </button>
        <button class="btn" :disabled="busy" @click="picker?.click()">
          Restore from a file
        </button>
        <input
          ref="picker"
          type="file"
          accept=".json,application/json"
          class="hidden"
          data-test="backup-file"
          @change="pick"
        />
        <span class="text-gray-500"
          >It holds your account name if you typed it in, so keep it to
          yourself.</span
        >
      </div>
      <div
        v-if="found"
        class="rounded border border-gray-700 p-3 text-gray-300"
        data-test="backup-found"
      >
        <p class="text-gray-100">
          From {{ day(found.at) }}: {{ inside(found) }}.
        </p>
        <p>
          It takes the place of everything the app keeps now, which is
          {{ hereNow }}.
        </p>
        <p class="mt-2 flex gap-2">
          <button class="btn-main" :disabled="busy" @click="restore">
            Restore it
          </button>
          <button class="btn" @click="found = null">Cancel</button>
        </p>
      </div>
      <p v-if="said" class="text-gray-100" data-test="backup-said">
        {{ said }}
        <button v-if="before" class="btn ml-1" :disabled="busy" @click="undo">
          Undo
        </button>
      </p>
      <p v-if="error" class="text-red-400" data-test="backup-error">
        {{ error }}
      </p>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, shallowRef } from "vue";
import { AppConfig, CONFIG_VERSION, replaceConfig } from "../Config";
import { Host } from "../background/IPC";
import { Backup, inside, makeBackup, onThisPc, readBackup } from "./backup";
import { useSales } from "./use-sales";

const { list } = useSales();
const picker = shallowRef<HTMLInputElement | null>(null);
const busy = shallowRef(false);
const said = shallowRef("");
const error = shallowRef("");
const found = shallowRef<Backup | null>(null);
/** what was here before the restore, until the page is closed */
const before = shallowRef<Backup | null>(null);
const hereNow = computed(() =>
  inside({ config: AppConfig(), sales: list.value }),
);
const day = (at: number) =>
  at
    ? new Date(at).toLocaleString([], {
        day: "numeric",
        month: "long",
        hour: "numeric",
        minute: "2-digit",
      })
    : "an unknown day";

async function saved(url: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} ${res.status}`);
  return await res.json();
}
async function gather() {
  const text = makeBackup({
    app: Host.version.value,
    at: Date.now(),
    config: JSON.parse(JSON.stringify(AppConfig())),
    sales: await saved("/sales"),
    history: await saved("/history"),
  });
  // read back the way a restore does, so a bad file is never handed out
  const back = readBackup(text, CONFIG_VERSION);
  if ("error" in back) throw new Error(back.error);
  return { text, backup: back.backup };
}
async function run(what: () => Promise<void>, failed: string) {
  busy.value = true;
  error.value = said.value = "";
  try {
    await what();
  } catch (e) {
    console.error(e);
    error.value = failed;
  } finally {
    busy.value = false;
  }
}

const save = () =>
  run(async () => {
    const { text, backup } = await gather();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([text], { type: "application/json" }),
    );
    a.download = `gloamscale-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    before.value = null;
    said.value = `Saved to your downloads: ${inside(backup)}.`;
  }, "The backup could not be made. Is the app still running?");

async function pick(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  found.value = null;
  error.value = said.value = "";
  const read =
    file.size > 50e6
      ? { error: "This is not a Gloamscale backup." }
      : readBackup(await file.text(), CONFIG_VERSION);
  if ("error" in read) error.value = read.error;
  else found.value = read.backup;
}

async function put(url: string, body: unknown) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "x-gloamscale": "1" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${url} ${res.status}`);
}
async function takeOver(b: Backup) {
  await put("/sales", b.sales);
  await put("/history", b.history);
  replaceConfig(onThisPc(b.config, AppConfig()));
}
const restore = () =>
  run(async () => {
    const b = found.value!;
    const old = (await gather()).backup;
    await takeOver(b);
    before.value = old;
    found.value = null;
    said.value = `Restored: ${inside(b)}. Save the loot filter again to match.`;
  }, "Not everything could be restored. Try the file once more.");
const undo = () =>
  run(async () => {
    await takeOver(before.value!);
    before.value = null;
    said.value = "Everything is back as it was.";
  }, "That did not work. Try once more.");
</script>
