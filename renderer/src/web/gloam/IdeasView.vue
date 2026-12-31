<template>
  <div class="flex flex-col gap-5" data-test="ideas-view">
    <section>
      <h3 class="font-poe-sc text-lg text-gray-100">
        Few people play these, and they work
      </h3>
      <p :class="$style.text">
        Each one was played to the endgame by the person named. Open one to see
        its gear, tree and gems, and why it works.
      </p>
      <div class="my-2 flex flex-wrap gap-2" role="group" aria-label="Class">
        <button
          v-for="c in classes"
          :key="c"
          :class="[$style.pick, { [$style.on]: c === picked }]"
          :aria-pressed="c === picked"
          :data-test="`ideas-${c}`"
          @click="picked = c"
        >
          {{ c || "All" }}
        </button>
      </div>
      <p v-if="full" class="text-ember-400">
        {{ SHELF + 1 }} builds is the most a character can have. Delete one in
        the planner to open another.
      </p>
      <article
        v-for="b in shown"
        :key="b.id"
        :class="$style.build"
        data-test="idea"
      >
        <item-art :named="b.art ?? b.main" category="Gem" :size="2.75" />
        <div class="min-w-0 flex-1" :class="$style.text">
          <p class="flex flex-wrap items-baseline gap-x-3">
            <b class="text-gray-100">{{ b.name }}</b>
            <span class="tnum text-gray-400"
              >{{ b.ascendancy }}, played by
              <span class="text-ember-400"
                >{{ Math.round(SHARES[b.ascendancy] * 10) / 10 }}%</span
              ></span
            >
          </p>
          <p v-for="t in b.how" :key="t">{{ t }}</p>
          <p>
            <span class="text-gray-400">Needs:</span>
            {{ b.needs }}
          </p>
          <p>
            <span class="text-gray-400">Weak spot:</span>
            {{ b.weak }}
          </p>
          <p class="tnum text-gray-400">
            Played to level {{ b.level }} by {{ b.by }}, seen {{ dayOf(b.day)
            }}{{
              b.cost ? `, ${/^self/.test(b.cost) ? "" : "cost "}${b.cost}` : ""
            }}. Path of Building gives it about {{ num(b.damage) }} damage a
            second against a pinnacle boss.
            {{ b.note }}
          </p>
          <div class="mt-1 flex flex-wrap items-center gap-2">
            <button
              class="btn"
              :disabled="full || !!busy"
              data-test="idea-open"
              @click="openIt(b)"
            >
              {{ busy === b.id ? "Opening" : "Open and explain it" }}
            </button>
            <button class="btn" @click="browse(b.link)">See its page</button>
            <span v-if="error?.id === b.id" class="text-red-400">{{
              error.text
            }}</span>
          </div>
        </div>
      </article>
    </section>

    <section data-test="own-ideas">
      <h3 class="font-poe-sc text-lg text-gray-100">
        Another skill on the gear you have
      </h3>
      <p v-if="!cfg.character?.code" :class="$style.text">
        Read in your character under
        <button
          class="text-ember-400 hover:underline"
          @click="go({ tab: 'character', view: 'fix' })"
        >
          What to fix</button
        >, and the app tries every skill your weapon can carry.
      </p>
      <p v-else-if="!opened || (!whyData && !whyFailed)" :class="$style.text">
        {{
          engine.error
            ? "Your build can't be worked out, so there is nothing to compare."
            : "Working out your build. The first time takes some seconds."
        }}
      </p>
      <p v-else-if="!base || !names.length" :class="$style.text">
        This works for attacks and spells. Your damage comes from
        {{ style.main ?? "something the app doesn't know" }}, which can't be
        swapped like that.
      </p>
      <template v-else>
        <p :class="$style.text">
          The app puts each of the {{ names.length }} skills your weapon can
          carry in the place of {{ style.main }}, with the same supports, gear
          and passives.
        </p>
        <button
          v-if="!trying"
          class="btn-main mt-2"
          data-test="own-try"
          @click="trying = true"
        >
          Try them all
        </button>
        <template v-else>
          <p v-if="left" class="tnum text-gray-400">{{ left }} to go.</p>
          <table class="mt-2 w-full" data-test="own-list">
            <tr v-for="o in others.slice(0, all ? 40 : 8)" :key="o.name">
              <td :class="$style.cell">
                <div class="flex gap-2">
                  <item-art :named="o.name" category="Gem" :size="2" />
                  <div class="min-w-0">
                    <p class="text-gray-100">{{ o.name }}</p>
                    <p class="text-gray-400">
                      {{ factsOf(o.name)?.text }}
                    </p>
                    <p v-if="o.notes" class="text-gray-400">{{ o.notes }}</p>
                  </div>
                </div>
              </td>
              <td
                :class="$style.cell"
                class="tnum whitespace-nowrap text-right"
              >
                <span
                  :class="o.more >= 0 ? 'text-green-400' : 'text-gray-300'"
                  >{{ signed(o.more) }}</span
                >
              </td>
            </tr>
          </table>
          <button v-if="others.length > 8" class="btn mt-2" @click="all = !all">
            {{ all ? "Fewer" : "More of them" }}
          </button>
          <p :class="$style.text" class="mt-2 text-gray-400">
            Damage only, beside {{ style.main }} at the same level. One that is
            a little behind can still win: your supports and points were picked
            for the skill you have now. Nobody has to have played these, so try
            one in an easy map first.
          </p>
        </template>
      </template>
    </section>

    <why-box title="Where these come from">
      <p>
        The shares are from {{ SHARES_FROM.site }},
        {{ dayOf(SHARES_FROM.day) }}: {{ num(SHARES_FROM.of) }} characters of
        level 90 and up in the trade league. They count the ascendancy and not
        the single build, which is rarer still.
      </p>
      <p>
        The builds were found on public build sites in the last weeks of
        December 2026. Costs are what the maker or the site said that day, and
        prices move fast. A later patch can change what a build does.
      </p>
    </why-box>
  </div>
</template>

<script setup lang="ts">
// Builds off the beaten path: ones that others have shown to work, and what
// other skills would do on your own gear.
import { computed, onMounted, shallowRef } from "vue";
import { AppConfig, saveConfig } from "../Config";
import ItemArt from "../ui/ItemArt.vue";
import { SHELF } from "./builds";
import { engine, nameOf, otherSkill, pickSkill, skillsOf } from "./full-damage";
import { signed } from "./gains";
import { go } from "./nav";
import {
  OFF_META,
  type OffMeta,
  ordered,
  othersFor,
  SHARES,
  SHARES_FROM,
} from "./offmeta";
import { classNow } from "./profiles";
import { factsOf, styleOf } from "./style";
import { num } from "./useMoney";
import { useTree } from "./use-tree";
import { loadWhyData, whyData, whyFailed } from "./why-data";
import { whose } from "./why-whose";
import WhyBox from "./WhyBox.vue";

const cfg = computed(() => AppConfig().gloam);
const mine = computed(() => classNow(cfg.value) || "");
const list = computed(() => ordered(OFF_META, mine.value));
const classes = computed(() => [
  "",
  ...new Set(list.value.map((b) => b.className)),
]);
const picked = shallowRef("");
const shown = computed(() =>
  list.value.filter((b) => !picked.value || b.className === picked.value),
);
const dayOf = (day: string) =>
  new Date(`${day}T12:00:00`).toLocaleDateString("en-US", {
    day: "numeric",
    month: "long",
  });

const browse = (link: string) => window.open(link);
const { read } = useTree();
const busy = shallowRef("");
const error = shallowRef<{ id: string; text: string } | null>(null);
const full = computed(
  () => cfg.value.guide != null && cfg.value.planner.shelf.length >= SHELF,
);
async function openIt(b: OffMeta) {
  busy.value = b.id;
  error.value = null;
  try {
    await read(b.link, "guide", b.name);
    // many a code doesn't say which skill it is about
    for (const set of cfg.value.guide?.skillSets ?? [])
      if (set.skills.some((x) => x.name === b.main)) set.main = [b.main];
    saveConfig();
    whose.value = "guide";
    go({ tab: "character", view: "why" });
  } catch (e) {
    error.value = { id: b.id, text: (e as Error).message };
  } finally {
    busy.value = "";
  }
}

// ------------------------------------------------------ on your own gear
const style = computed(() => styleOf(cfg.value));
const opened = computed(() => skillsOf(cfg.value));
const base = computed(() => {
  const s = opened.value && pickSkill(opened.value.skills, cfg.value);
  return s && !s.once && s.own > 0 && (s.gem ?? nameOf(s)) === style.value.main
    ? s
    : null;
});
const names = computed(() =>
  othersFor(cfg.value, style.value, whyData.value?.gems ?? []),
);
onMounted(loadWhyData);
const trying = shallowRef(false);
const all = shallowRef(false);
const tried = computed(() =>
  trying.value && base.value
    ? names.value.map((n) => otherSkill(cfg.value, base.value!, n))
    : [],
);
const left = computed(() => tried.value.filter((x) => x === undefined).length);
const others = computed(() => {
  const now = base.value?.own ?? 1;
  const sockets = base.value?.supports.length ?? 0;
  return tried.value
    .flatMap((x) => x ?? [])
    .sort((a, b) => b.own - a.own)
    .map((x) => ({
      name: x.name,
      more: x.own / now - 1,
      notes: [
        x.fits < sockets &&
          `${x.fits} of your ${sockets} supports work with it.`,
        x.cooldown >= 1 &&
          `It has a cooldown of ${Math.round(x.cooldown * 10) / 10} seconds, so you need a second skill between.`,
      ]
        .filter(Boolean)
        .join(" "),
    }));
});
</script>

<style lang="postcss" module>
.text {
  max-width: 44rem;
  @apply text-gray-300;
}
.build {
  @apply flex gap-3 border-t border-gray-700 py-3;
}
.cell {
  @apply border-t border-gray-700 py-2 align-top;
}
.pick {
  @apply rounded border border-gray-700 px-3 py-1 text-gray-400;
  &:hover {
    @apply text-gray-100;
  }
}
.on {
  @apply border-ember-400 text-gray-100;
}
</style>
