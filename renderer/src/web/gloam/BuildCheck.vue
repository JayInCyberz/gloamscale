<template>
  <div class="flex flex-col gap-4">
    <build-pick />
    <section v-if="!guide || changing">
      <h3 class="font-poe-sc mb-1 text-lg text-gray-100">
        {{ guide ? "Follow another build" : "Pick a build to compare with" }}
      </h3>
      <div v-if="shadow" class="mb-3 flex items-center gap-3">
        <button
          class="btn-main"
          :disabled="busy"
          data-test="guide-load"
          @click="load(GUIDE.link, GUIDE.name)"
        >
          Load SiahZ's build
        </button>
        <span class="text-gray-400">Their code from 22 December, pobb.in</span>
      </div>
      <p class="mb-1 text-gray-400">
        Paste a link and this keeps track of it: a character on poe.ninja, a
        guide page on poebuilds.cc or maxroll, a Path of Building share link, or
        the code itself. For poe.ninja the page opens, and you copy the code
        there.
      </p>
      <textarea
        v-model="code"
        rows="2"
        spellcheck="false"
        :class="$style.code"
        data-test="guide-code"
      />
      <div class="mt-1 flex items-center gap-2">
        <button
          class="btn"
          :disabled="busy || !code.trim()"
          data-test="guide-read"
          @click="load(code)"
        >
          Follow this build
        </button>
        <button v-if="guide" class="btn" @click="changing = false">
          Cancel
        </button>
        <span v-if="busy" class="text-gray-400">Reading…</span>
      </div>
      <div v-if="error" class="mt-2" data-test="guide-error">
        <p class="text-red-400">{{ error }}</p>
        <p v-if="link" class="mt-1 text-gray-300">
          <button class="btn mr-1" @click="open(link)">
            Open the page <i class="fas fa-external-link-alt text-xs" />
          </button>
          in your browser, press Copy there, and paste the code above. Nothing
          you had was changed.
        </p>
      </div>
      <copied-wait :copying="copying" />
      <p class="mt-2 text-gray-500">
        This also sets the build your passive tree follows.
      </p>
    </section>

    <old-patch v-if="guide" :version="target?.version" />
    <section v-if="follow && !changing" :class="$style.follow">
      <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span class="text-gray-400">Following</span>
        <button
          class="truncate text-ember-400 hover:underline"
          :title="follow.link"
          @click="open(follow.link)"
        >
          {{ follow.name }}
        </button>
        <span class="flex-1 text-gray-400" data-test="follow-state">{{
          followState
        }}</span>
        <button
          v-if="canChange(follow.link)"
          class="btn"
          :disabled="looking"
          data-test="follow-look"
          @click="check"
        >
          {{ looking ? "Looking…" : "Check now" }}
        </button>
      </div>
      <copied-wait :copying="copying" />
      <p v-if="lookError" class="text-red-400">{{ lookError }}</p>
      <div v-if="follow.news" class="mt-2" data-test="follow-news">
        <p class="text-gray-100">The build changed:</p>
        <ul class="list-disc pl-5 text-gray-300">
          <li v-for="l in follow.news.lines.slice(0, 12)" :key="l">{{ l }}</li>
        </ul>
        <p v-if="follow.news.lines.length > 12" class="text-gray-400">
          And {{ follow.news.lines.length - 12 }} more.
        </p>
        <div class="mt-1 flex gap-2">
          <button class="btn-main" data-test="follow-take" @click="takeNews">
            Follow the new version
          </button>
          <button class="btn" @click="skipNews">Keep the one I have</button>
        </div>
      </div>
      <div v-if="others.length" class="mt-2">
        <span class="text-gray-400">Also on that page: </span>
        <button
          v-for="o in others"
          :key="o"
          class="btn mb-1 mr-1"
          :disabled="busy"
          @click="load(o)"
        >
          {{ linkName(o) }}
        </button>
      </div>
    </section>

    <template v-if="guide">
      <header v-if="!changing" class="flex flex-wrap items-center gap-3">
        <span class="text-gray-100">{{ guide.name }}</span>
        <label v-if="guide.skillSets.length > 1" class="text-gray-400"
          >Skills
          <select
            v-model.number="guide.skillPick"
            :class="$style.pick"
            @change="saveConfig()"
          >
            <option v-for="(s, i) in guide.skillSets" :key="i" :value="i">
              {{ s.title }}
            </option>
          </select></label
        >
        <label v-if="guide.gearSets.length > 1" class="text-gray-400"
          >Gear
          <select
            v-model.number="guide.gearPick"
            :class="$style.pick"
            @change="saveConfig()"
          >
            <option v-for="(s, i) in guide.gearSets" :key="i" :value="i">
              {{ s.title }}
            </option>
          </select></label
        >
        <button class="btn" @click="changing = true">Change</button>
        <span v-if="total" class="tnum flex-1 text-right text-gray-400"
          >{{ total - found!.todo.length }} of {{ total }} match</span
        >
      </header>

      <section v-if="found?.unseen.length" data-test="unseen">
        <h3 class="font-poe-sc text-lg text-gray-100">What the build uses</h3>
        <p class="text-gray-400">
          Tick what you have. Read in your character under What to fix, or save
          a piece with "I wear this" on the Item page, and it is compared with
          yours instead.
        </p>
        <ol>
          <li
            v-for="c in found.unseen"
            :key="c.id"
            :class="[$style.line, { 'opacity-50': c.done }]"
            data-test="unseen-line"
          >
            <input
              type="checkbox"
              :checked="c.done"
              :aria-label="`I have it: ${c.todo}`"
              @change="tick(c.todo, !c.done)"
            />
            <item-art
              v-bind="c.buy ? { named: c.buy.name } : lookFor(c)"
              :size="2"
              quiet
            />
            <div class="min-w-0 flex-1">
              <p class="text-gray-100">{{ c.todo }}</p>
              <p v-if="c.why && !c.done" class="text-gray-400">{{ c.why }}</p>
            </div>
            <span
              v-if="c.buy && priceOf(c.buy.name)"
              class="tnum shrink-0 text-gray-400"
              >about {{ fmtEx(priceOf(c.buy.name)!)
              }}{{ c.overBudget ? ", over your budget" : "" }}</span
            >
          </li>
        </ol>
      </section>
      <template v-if="found && (cfg.character || cfg.worn.length)">
        <p v-if="found.otherClass" class="text-red-400">
          Your character is {{ aOrAn(cfg.character!.className) }} and this build
          is {{ aOrAn(guide.className) }}.
        </p>
        <p v-if="missingPart" class="text-ember-400">{{ missingPart }}</p>

        <section>
          <h3 class="font-poe-sc text-lg text-gray-100">
            Missing or different
          </h3>
          <p v-if="!found.todo.length" class="text-gray-300">
            {{
              total
                ? "Nothing. Your skills and gear match this stage of the build."
                : "There was nothing to compare."
            }}
          </p>
          <ol>
            <li
              v-for="c in found.todo"
              :key="c.id"
              :class="$style.line"
              data-test="check"
            >
              <input
                type="checkbox"
                :checked="false"
                :aria-label="`Done: ${c.todo}`"
                @change="tick(c.todo, true)"
              />
              <item-art v-if="c.buy" :named="c.buy.name" :size="2" quiet />
              <div class="min-w-0 flex-1">
                <p class="text-gray-100">{{ c.todo }}</p>
                <p v-if="c.why" class="text-gray-400">{{ c.why }}</p>
                <p
                  v-if="onYou.get(c.id)"
                  class="tnum text-gray-300"
                  data-test="on-you"
                >
                  The build's own one would be
                  {{ sayGain(onYou.get(c.id)!) }} on you.
                </p>
                <p v-if="c.sells" class="text-gray-400">
                  A {{ c.sells.name }} starts at about {{ fmtEx(c.sells.ex) }},
                  so selling yours pays for
                  {{ shareOf(c.sells.ex, priceOf(c.buy!.name)!) }} of it.
                </p>
              </div>
              <span
                v-if="c.buy && priceOf(c.buy.name)"
                class="tnum shrink-0 text-gray-400"
                >about {{ fmtEx(priceOf(c.buy.name)!)
                }}{{ c.overBudget ? ", over your budget" : "" }}</span
              >
            </li>
            <li
              v-for="c in found.ticked"
              :key="c.id"
              :class="$style.line"
              class="opacity-50"
            >
              <input
                type="checkbox"
                checked
                :aria-label="`Not done: ${c.todo}`"
                @change="tick(c.todo, false)"
              />
              <p class="flex-1">{{ c.todo }}</p>
            </li>
          </ol>
        </section>

        <section v-if="found.same.length">
          <h3 class="font-poe-sc text-lg text-gray-100">Already right</h3>
          <ul class="mt-1 flex flex-wrap gap-x-4 gap-y-1.5 text-gray-300">
            <li
              v-for="c in found.same"
              :key="c.id"
              class="flex items-center gap-1.5"
            >
              <item-art v-bind="lookFor(c)" :size="2" quiet />{{ c.name }}
            </li>
          </ul>
          <p v-for="c in found.same.filter((x) => x.why)" :key="c.id">
            <span class="text-gray-400">{{ c.name }}: {{ c.why }}</span>
          </p>
        </section>
        <p v-if="found.extra.length" class="text-gray-400">
          Not in this build: {{ found.extra.join(", ") }}.
        </p>
        <p v-if="unread.length" class="text-ember-400">
          Could not read from the build: {{ unread.join(", ") }}.
        </p>
        <p class="text-gray-500">
          The main skill comes first, the rest by your Priorities{{
            onYou.size
              ? ", gear by what it does on you. Among skills that order is a rule of thumb."
              : ". That order is a rule of thumb."
          }}
          A tick lasts until you read in your character again. Resistances you
          have enough of are not counted as missing.{{
            onYou.size
              ? ` "On you" is worked out for your whole build, one piece at a time, as if your level and attributes allowed it.`
              : ""
          }}
        </p>
      </template>
    </template>
  </div>
</template>

<script setup lang="ts">
import ItemArt from "@/web/ui/ItemArt.vue";
import BuildPick from "./BuildPick.vue";
import OldPatch from "./OldPatch.vue";
import { computed, shallowRef, watch } from "vue";
import { AppConfig, saveConfig } from "../Config";
import type { Check } from "./guide";
import { sayGain } from "./gains";
import { useBuildCheck } from "./use-build-check";
import { byCopy, canChange, CopyFirst, linkName } from "./pob";
import { useCopied } from "./use-copied";
import CopiedWait from "./CopiedWait.vue";
import { classNow } from "./profiles";
import { useMoney } from "./useMoney";
import { GUIDE, useTree } from "./use-tree";
import { aOrAn } from "./words";

const cfg = computed(() => AppConfig().gloam);
const guide = computed(() => cfg.value.guide);
const { found, onYou, priceOf } = useBuildCheck();
const { fmtEx } = useMoney();
const total = computed(() =>
  found.value
    ? found.value.todo.length +
      found.value.ticked.length +
      found.value.same.length
    : 0,
);
const unread = computed(
  () => guide.value?.gearSets[guide.value.gearPick]?.unread ?? [],
);
/** a skill by its own name, a slot by what the build wears there */
function lookFor(c: Check) {
  if (c.kind === "skill") return { named: c.name };
  const g = guide.value;
  const piece = g?.gearSets[g.gearPick]?.gear.find((x) => x.slot === c.name);
  if (!piece) return {};
  return {
    named: piece.rarity === "Unique" ? piece.name : piece.base,
    rarity: piece.rarity,
  };
}
const missingPart = computed(() => {
  const g = guide.value!;
  if (!g.skillSets.length)
    return "This build has no skills in it, so only gear is compared.";
  if (!g.gearSets.length)
    return "This build has no gear in it, so only skills are compared.";
  // the list above says so already
  if (!cfg.value.character) return "";
  if (!cfg.value.worn.length)
    return "Your gear is not known. Read in your character to compare it.";
  return "";
});

const { target, read, look, looking, takeNews, skipNews, PobError } = useTree();
const follow = computed(() => cfg.value.follow);
const shadow = computed(() => ["", "Shadow"].includes(classNow(cfg.value)));
const others = shallowRef<string[]>([]);
const lookError = shallowRef("");
watch(
  () => cfg.value.charId,
  () => {
    others.value = [];
    lookError.value = "";
    changing.value = false;
  },
);
const followState = computed(() => {
  const f = follow.value!;
  if (!canChange(f.link)) {
    return "A share link always holds the same build, so it can't change.";
  }
  const at = new Date(f.checkedAt).toLocaleString([], {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
  const next =
    f.copied || byCopy(f.link)
      ? "Check now opens the page, and you copy the code there."
      : "Looks once a day.";
  return f.news ? "" : `No change as of ${at}. ${next}`;
});
const copying = useCopied();
async function check() {
  await lookAgain();
}
async function lookAgain(copied?: string) {
  lookError.value = "";
  try {
    await look(copied);
  } catch (e) {
    if (e instanceof CopyFirst) return copying.start(e.link, lookAgain);
    lookError.value =
      e instanceof PobError ? e.message : "This build could not be read.";
  }
}
const code = shallowRef("");
const changing = shallowRef(false);
const busy = shallowRef(false);
const error = shallowRef("");
const link = shallowRef("");
async function load(
  text: string,
  name?: string,
  from?: { link: string; others: string[] },
): Promise<void> {
  copying.stop();
  busy.value = true;
  error.value = "";
  link.value = "";
  try {
    const also = await read(text, "guide", name, from?.link);
    others.value = from?.others ?? also;
    code.value = "";
    changing.value = false;
  } catch (e) {
    if (e instanceof CopyFirst) {
      const next = { link: text.trim(), others: e.others };
      return copying.start(e.link, (copied) => load(copied, name, next));
    }
    if (!(e instanceof PobError)) console.error(e);
    error.value =
      e instanceof PobError ? e.message : "This build could not be read.";
    link.value = /^https:\/\/\S+$/.exec(text.trim())?.[0] ?? "";
  } finally {
    busy.value = false;
  }
}
const shareOf = (have: number, price: number) =>
  have >= price ? "all" : have >= price / 2 ? "most" : "part";
const open = (url: string) => window.open(url);

function tick(todo: string, on: boolean) {
  const g = guide.value!;
  g.done = on ? [...g.done, todo] : g.done.filter((x) => x !== todo);
  saveConfig();
}
</script>

<style lang="postcss" module>
.code {
  @apply w-full rounded border border-gray-700 bg-gray-900 px-2 py-1 text-sm;
  resize: vertical;
  word-break: break-all;
}
.follow {
  @apply rounded border border-gray-700 bg-gray-900 px-3 py-2 leading-snug;
}
.pick {
  @apply ml-1 rounded border border-gray-700 bg-gray-900 px-2 py-1 text-gray-100;
}
.line {
  @apply flex items-start gap-3 border-t border-gray-700 py-2;
  input {
    accent-color: theme("colors.ember.500");
    margin-top: 0.25rem;
  }
}
</style>
