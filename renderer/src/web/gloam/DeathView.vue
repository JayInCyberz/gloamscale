<template>
  <div class="flex flex-col gap-5" data-test="deaths">
    <section v-if="pattern">
      <h3 class="font-poe-sc text-lg text-gray-100" data-test="death-pattern">
        {{ sayPattern(pattern) }}
      </h3>
      <p v-if="pattern.timed >= 2" class="text-gray-400">
        {{
          pattern.burst > pattern.timed / 2
            ? `${pattern.burst} of ${pattern.timed} were over in a blink, so there was no time to react.`
            : `Most took longer than a second, so there was time to get out.`
        }}
      </p>
      <div v-if="fix" :class="$style.fix" data-test="death-fix">
        <p class="text-gray-400">
          {{ fix.ex != null && fix.ex > 0 ? "Cheapest fix" : "What to do" }}
        </p>
        <p class="text-lg leading-tight text-gray-100">
          {{ fix.title
          }}<span v-if="fix.ex" class="tnum text-ember-400"
            >, {{ fmtEx(fix.ex) }}</span
          >
        </p>
        <p class="text-gray-400">{{ fix.why }}</p>
        <p class="mt-1 flex gap-2">
          <button v-if="fix.link" class="btn" @click="open(fix.link)">
            Trade site
          </button>
          <button
            v-if="fix.action === 'search'"
            class="btn"
            @click="go({ tab: 'character', view: 'fix' })"
          >
            Find one
          </button>
          <button
            v-if="fix.action === 'bosses'"
            class="btn"
            @click="go({ tab: 'farm', view: 'bosses' })"
          >
            What each boss does
          </button>
        </p>
      </div>
      <p v-if="pattern.known < pattern.all" class="mt-1 text-gray-500">
        {{ pattern.all - pattern.known }} of the last {{ pattern.all }} don't
        say what hit you, so they don't count here.
      </p>
    </section>

    <section>
      <h3 class="font-poe-sc text-lg text-gray-100">After you die</h3>
      <ol class="ml-5 list-decimal text-gray-300">
        <li>
          Press the bar chart button beside "Resurrect at Checkpoint". That
          opens the game's Death Summary.
        </li>
        <li>
          Press
          <kbd v-if="cfg.sheetKey">{{ cfg.sheetKey }}</kbd><template v-else
            >the panel key you set in Settings</template
          >, or paste a screenshot of it here. Do it before you resurrect.
        </li>
      </ol>
      <p class="mt-1 text-gray-500">
        The game's log says that you died and where, but never what killed you.
        So it isn't guessed: it comes from the summary, or from you.
      </p>
      <p v-if="!AppConfig().readClientLog" class="mt-1 text-gray-300">
        The app can note each death by itself, with the map and the time.
        <button class="btn ml-1" @click="AppConfig().readClientLog = true">
          Read the log
        </button>
      </p>
      <p v-else-if="!named" class="mt-1 text-gray-300">
        Give your character its name in the menu at the top right. The log lists
        your party's deaths too, and the name tells yours apart.
      </p>
      <p v-if="busy" class="mt-1 text-gray-100">Reading the picture…</p>
      <p v-else-if="error" class="mt-1 text-red-400">{{ error }}</p>
      <p class="mt-2 flex flex-wrap items-center gap-2">
        <span class="text-gray-400">Or say what hit you:</span>
        <button
          v-for="k in KINDS"
          :key="k"
          class="btn capitalize"
          :data-test="`died-${k}`"
          @click="add({ kind: k })"
        >
          {{ k }}
        </button>
      </p>
    </section>

    <section v-if="mine.length">
      <h3 class="font-poe-sc text-lg text-gray-100">Your deaths</h3>
      <ul>
        <li v-for="d in mine" :key="d.id" :class="$style.row" data-test="death">
          <div class="w-36 shrink-0">
            <p class="tnum text-gray-300">{{ when(d.at) }}</p>
            <p class="text-gray-500">level {{ d.level }}</p>
          </div>
          <div class="min-w-0 flex-1">
            <p v-if="Object.keys(d.took).length" class="tnum text-gray-100">
              {{ sayTook(d) }}
            </p>
            <p v-else class="flex flex-wrap items-center gap-1">
              <span class="text-gray-400">{{
                d.kind ? "You said" : "What hit you?"
              }}</span>
              <button
                v-for="k in KINDS"
                :key="k"
                :class="[$style.pick, { [$style.on]: d.kind === k }]"
                @click="change(d.id, { kind: d.kind === k ? null : k })"
              >
                {{ k }}
              </button>
            </p>
            <p class="tnum text-gray-500">
              {{ about(d) }}
            </p>
          </div>
          <input
            :value="d.who"
            class="w-40 shrink-0"
            :class="$style.field"
            placeholder="Who, if you know"
            aria-label="Who killed you"
            @change="
              change(d.id, {
                who: ($event.target as HTMLInputElement).value.trim(),
              })
            "
          />
          <button
            class="shrink-0 text-gray-500 hover:text-red-400"
            @click="drop(d.id)"
          >
            Remove
          </button>
        </li>
      </ul>
    </section>
    <p v-if="again" class="text-gray-300">{{ again }}</p>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useEventListener } from "@vueuse/core";
import { AppConfig } from "../Config";
import { Host } from "../background/IPC";
import { cap, Death, Kind, KINDS, placeName, sayPattern } from "./deaths";
import { go } from "./nav";
import { useDeaths } from "./use-deaths";
import { useSheet } from "./use-sheet";
import { useZones } from "./use-where";
import { zoneName } from "./where";
import { num, useMoney } from "./useMoney";

const cfg = computed(() => AppConfig().gloam);
const { fmtEx } = useMoney();
const zones = useZones();
const { named, mine, pattern, fix, add, change, drop } = useDeaths();
const { busy, error, paste } = useSheet();
if (!Host.isBrowserTab) useEventListener(window, "paste", paste);

const when = (at: number) =>
  new Date(at).toLocaleString([], {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
const sayTook = (d: Death) =>
  (Object.entries(d.took) as Array<[Kind, number]>)
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1])
    .map(
      ([k, n]) =>
        `${num(n)} ${k}${d.kept[k] == null ? "" : ` (${d.kept[k]}% mitigated)`}`,
    )
    .join(", ");
const about = (d: Death) =>
  [
    placeName(d, zoneName(d.zone, zones.value)),
    d.seconds != null && `over ${d.seconds} seconds`,
    d.hits != null && `${d.hits} ${d.hits === 1 ? "hit" : "hits"}`,
  ]
    .filter(Boolean)
    .map((s, i) => (i ? s : cap(s as string)))
    .join(", ");
/** the same name more than once is worth knowing */
const again = computed(() => {
  const by = new Map<string, { name: string; n: number }>();
  for (const { who } of mine.value) {
    if (!who) continue;
    const x = by.get(who.toLowerCase()) ?? { name: who, n: 0 };
    x.n += 1;
    by.set(who.toLowerCase(), x);
  }
  const [top] = [...by.values()].sort((a, b) => b.n - a.n);
  return top?.n > 1 ? `${top.name} got you ${top.n} times.` : "";
});
const open = (link: string) => window.open(link);
</script>

<style lang="postcss" module>
.fix {
  @apply mt-2 border-l-2 border-ember-500 pl-3;
}
.row {
  @apply flex items-start gap-4 border-t border-gray-700 py-2 leading-snug;
}
.pick {
  @apply rounded border border-gray-700 px-2 text-sm capitalize text-gray-400;
  &:hover {
    @apply text-gray-100;
  }
}
.on {
  @apply border-ember-500 bg-gray-700 text-gray-100;
}
.field {
  @apply rounded border border-gray-700 bg-gray-900 px-2 py-0.5 text-gray-100;
}
</style>
