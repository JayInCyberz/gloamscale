<template>
  <panes tab="character">
    <template #ask><ask-view /></template>
    <template #goal><goal-view /></template>
    <template #whatif><what-if-view /></template>
    <template #damage><damage-view /></template>
    <template #planner><build-planner /></template>
    <template #build><build-check /></template>
    <template #gems><gem-view /></template>
    <template #patch>
      <patch-view />
    </template>
    <template #craft><craft-bench /></template>
    <template #log><craft-log /></template>
    <template #ideas><ideas-view /></template>
    <template #why><why-view /></template>
    <template #rules><rules-view /></template>
    <template #play><coach-view /></template>
    <template #deaths><death-view /></template>
    <template #fix>
      <div class="flex flex-col gap-5">
        <sheet-box />
        <gear-box />
        <make-char />
        <section v-if="!hasCharacter || importing">
          <h3 class="font-poe-sc mb-1 text-lg text-gray-100">
            Bring in your character
          </h3>
          <p class="mb-1 text-gray-400">
            Paste the link of your character's page on poe.ninja. The page
            opens, you copy the Path of Building code there, and come back: your
            gear, gems, passives and resistances are read in. Your character
            shows up there once you sign in at
            <button
              class="text-ember-400 hover:underline"
              @click="open('https://poe.ninja/account')"
            >
              poe.ninja/account</button
            >.
          </p>
          <p class="mb-2 text-gray-400">
            Or use Path of Building (PoE2): open Import/Export Build, import
            your character, press Generate, Copy, and paste the code.
          </p>
          <textarea
            v-model="code"
            rows="3"
            spellcheck="false"
            :class="$style.code"
            placeholder="poe.ninja character link, Path of Building code or share link"
            data-test="pob"
          />
          <div class="mt-1 flex items-center gap-2">
            <button
              class="btn"
              :disabled="busy || !code.trim()"
              data-test="pob-read"
              @click="load(code)"
            >
              {{
                busy
                  ? "Reading…"
                  : ninjaCharacter(code)
                    ? "Open my page"
                    : "Read my character"
              }}
            </button>
            <button v-if="hasCharacter" class="btn" @click="importing = false">
              Cancel
            </button>
          </div>
          <p v-if="error" class="mt-1 text-red-400">{{ error }}</p>
          <copied-wait
            v-if="waiting"
            :says="says"
            @look="lookCopied"
            @stop="stop"
          />
          <p v-if="!hasCharacter" class="mt-2 text-gray-500">
            No Path of Building? Read your gear in from the game, just above.
          </p>
        </section>

        <template v-if="hasCharacter || plan.length">
          <section>
            <div class="mb-2 flex items-baseline gap-3">
              <h3 class="font-poe-sc text-lg text-gray-100">{{ heading }}</h3>
              <span v-if="who" class="text-gray-500"
                >read {{ ago(who.importedAt) }}</span
              >
              <div class="flex-1" />
              <button
                v-if="cfg.myLink && !importing"
                class="btn"
                :disabled="busy"
                title="Opens your page. Copy the Path of Building code there and come back"
                data-test="my-refresh"
                @click="load(cfg.myLink)"
              >
                {{ busy ? "Reading…" : "Update from poe.ninja" }}
              </button>
              <button
                v-if="hasCharacter && !importing"
                class="btn"
                @click="importing = true"
              >
                Paste a code
              </button>
            </div>
            <div class="grid grid-cols-4 gap-3">
              <div v-for="el in ELEMENTS" :key="el">
                <p class="flex items-baseline justify-between">
                  <span class="capitalize text-gray-400">{{ el }}</span>
                  <span
                    class="tnum text-lg leading-none"
                    :class="short(el) ? 'text-red-400' : 'text-gray-100'"
                    >{{ cfg.res[el] == null ? "?" : `${cfg.res[el]}%` }}</span
                  >
                </p>
                <div :class="$style.bar">
                  <span
                    :class="$style[el]"
                    :style="{ width: `${width(el)}%` }"
                  />
                </div>
              </div>
            </div>
            <progress-line />
            <p v-if="error && !importing" class="mt-2 text-red-400">
              {{ error }}
            </p>
            <copied-wait
              v-if="waiting && !importing"
              :says="says"
              @look="lookCopied"
              @stop="stop"
            />
            <p v-if="who?.noRes" class="mt-2 text-gray-400" data-test="no-res">
              The code names no resistances, so these are the ones from before.
              Read your character panel in with {{ sheetKey }}.
            </p>
            <p
              v-if="who?.bonuses"
              class="mt-2 text-gray-400"
              data-test="bonuses"
            >
              The code says you took none of the campaign's bonuses, which can't
              be at level {{ who.level }}. The app counts them: +10% to fire,
              cold and lightning resistance and 100 Spirit. To be exact, read
              your character panel in with {{ sheetKey }}.
            </p>
            <p
              v-if="who?.penalty != null"
              class="mt-2 text-gray-400"
              data-test="penalty"
            >
              The code names no resistance penalty, so Path of Building counted
              the endgame's 60%. At level {{ who.level }} the game takes
              {{ -who.penalty }}%, so the app counts that. To be exact, read
              your character panel in with {{ sheetKey }}.
            </p>
            <old-patch class="mt-2" :version="cfg.myTree?.spec.version" />
            <p v-if="who?.unread.length" class="mt-2 text-red-400">
              Could not read: {{ who.unread.join(", ") }}.
            </p>
          </section>

          <section>
            <div class="mb-1 flex items-baseline gap-3">
              <h3 class="font-poe-sc text-lg text-gray-100">Fix these first</h3>
              <span class="tnum text-gray-500"
                >up to {{ cfg.budgetEx }} exalted a piece</span
              >
              <span
                v-if="engine.busy && plan.length"
                class="text-ember-400"
                data-test="steps-busy"
                >still trying things on your build, the order can change</span
              >
            </div>
            <p v-if="!hasCharacter" class="mb-1 text-gray-300">
              This goes by your resistances alone. Read in your character or
              your gear above, and it names the piece to replace, your gems and
              your runes.
            </p>
            <p v-else-if="unseen" class="mb-1 text-gray-300" data-test="unseen">
              {{
                unseen > 1
                  ? `${unseen} pieces aren't read in, so for those`
                  : "One piece isn't read in, so for that one"
              }}
              this goes by your resistances alone. Hold the cursor on
              {{ unseen > 1 ? "each one" : "it" }} in the game and press
              {{ cfg.sheetKey ?? "the character panel's key" }}.
            </p>
            <p v-if="!plan.length" class="text-gray-400">
              Nothing stands out: no slot is far behind{{
                lacking ? "" : " and your resistances are on target"
              }}.
            </p>
            <p v-else-if="hasCharacter" class="mb-1 text-gray-400">
              Free fixes come first, then a weapon that at least doubles your
              damage, then cheap fixes, a gem or a weapon that adds a lot, the
              piece that helps most and other skills. Resistances count on the
              steps above being done; damage is what each step does by itself.
            </p>
            <p v-if="trip?.brings" class="mb-1 text-gray-200" data-test="trip">
              {{ tripTitle }}: together {{ trip.brings }}.
            </p>
            <ol v-if="plan.length">
              <li
                v-for="(s, i) in all ? plan : plan.slice(0, FIRST)"
                :key="s.id"
                :class="$style.step"
                data-test="step"
              >
                <span :class="$style.num" class="tnum">{{ i + 1 }}</span>
                <item-art v-if="s.buy" :named="s.buy" :size="2.25" quiet />
                <div class="min-w-0 flex-1">
                  <p class="text-gray-100">{{ s.title }}</p>
                  <p class="text-gray-400">{{ s.why }}</p>
                  <p
                    v-if="s.id === 'points' && spareBest"
                    class="tnum text-gray-300"
                    data-test="spare-best"
                  >
                    Close by, the most for you: {{ spareBest }}.
                  </p>
                  <why-box v-if="s.because" title="Why this">{{
                    s.because
                  }}</why-box>
                  <p v-if="s.want" class="text-gray-400">
                    Look for {{ wantText(s.want) }}.
                  </p>
                  <p
                    v-if="s.want && !ssf && uniqueSay(s.want.slot)"
                    class="tnum text-gray-300"
                    data-test="step-unique"
                  >
                    Or a unique: {{ uniqueSay(s.want.slot) }}.
                  </p>
                  <p
                    v-if="s.gains.length || Math.abs(lives[s.id] ?? 0) >= 0.005"
                    class="tnum flex flex-wrap gap-x-3"
                  >
                    <span v-for="g in s.gains" :key="g.el">
                      <span class="capitalize text-gray-400">{{ g.el }}</span>
                      {{ g.from }}% to
                      <b
                        :class="
                          g.to > g.from ? 'text-green-400' : 'text-red-400'
                        "
                        >{{ g.to }}%</b
                      ><span
                        v-if="g.to > RES_CAP && g.from < RES_CAP"
                        class="text-gray-500"
                      >
                        ({{ RES_CAP }}% counts)</span
                      >
                    </span>
                    <span
                      v-if="Math.abs(lives[s.id] ?? 0) >= 0.005"
                      class="text-gray-300"
                      >about {{ signed(lives[s.id]) }} survival</span
                    >
                  </p>
                  <template v-if="s.want && found[s.id]">
                    <p v-if="found[s.id].error" class="text-red-400">
                      {{ found[s.id].error }}
                    </p>
                    <template v-else-if="found[s.id].result">
                      <p
                        v-if="!found[s.id].result!.offers.length"
                        class="text-gray-300"
                      >
                        Nothing under {{ cfg.budgetEx }} exalted right now.
                        Raise the limit under Character, Priorities.
                      </p>
                      <ul v-else class="tnum mt-1">
                        <li
                          v-for="o in topOffers(found[s.id].result!)"
                          :key="o.id"
                          :class="$style.offer"
                          data-test="offer"
                        >
                          <span class="w-20 shrink-0 text-gray-100"
                            >{{ num(o.priceAmount) }}
                            {{ o.priceCurrency }}</span
                          >
                          <span class="min-w-0 flex-1 text-gray-400">{{
                            o.mods.join(", ")
                          }}</span>
                          <span
                            class="w-56 shrink-0 text-right"
                            :class="
                              both(o.brings) > 0
                                ? 'text-green-400'
                                : 'text-gray-500'
                            "
                            >{{ sayGain(o.brings)
                            }}<span
                              v-if="both(o.brings) > 0 && exOf(o)"
                              class="block text-gray-400"
                              >{{
                                sayRate(o.brings, exOf(o)!, rates().divine)
                              }}</span
                            ></span
                          >
                        </li>
                      </ul>
                      <button
                        class="btn mt-1"
                        @click="open(found[s.id].result!.link)"
                      >
                        See all {{ found[s.id].result!.total }} on the trade
                        site
                        <i class="fas fa-external-link-alt text-xs" />
                      </button>
                    </template>
                  </template>
                </div>
                <span
                  v-if="costOf(s, itemEx)"
                  class="tnum shrink-0 text-gray-400"
                  >about
                  {{
                    (s.count ?? 1) > 1
                      ? `${fmtEx(itemEx(s.buy!)!)} each, ${fmtEx(costOf(s, itemEx)!)} for ${s.count}`
                      : fmtEx(costOf(s, itemEx)!)
                  }}</span
                >
                <button
                  v-if="s.want && !ssf"
                  class="btn shrink-0 self-start"
                  :disabled="searching"
                  data-test="find"
                  @click="find(s)"
                >
                  {{ found[s.id]?.busy ? "Looking…" : "Find one" }}
                </button>
                <button
                  v-if="s.want && s.plain && !ssf"
                  class="btn shrink-0 self-start"
                  :disabled="searching"
                  data-test="find-plain"
                  title="The cheapest ones on that base, whatever mods they have"
                  @click="
                    find({
                      ...s,
                      want: { ...s.want, must: [], any: [], anyMin: 0 },
                    })
                  "
                >
                  Find the cheapest
                </button>
                <step-craft v-if="s.want" :piece="s.want.slot" :after="2 + i" />
                <button
                  v-if="!s.want && s.look && openItem && canLook(s.look)"
                  class="btn shrink-0 self-start"
                  data-test="step-look"
                  @click="look(s.look)"
                >
                  Look at it
                </button>
                <button
                  v-else-if="s.on"
                  class="btn shrink-0 self-start"
                  data-test="step-show"
                  @click="
                    go(
                      s.on === 'tree'
                        ? { tab: 'tree' }
                        : s.on === 'xp'
                          ? { tab: 'xp' }
                          : { tab: 'character', view: 'gems' },
                    )
                  "
                >
                  Show me
                </button>
              </li>
            </ol>
            <button
              v-if="plan.length > FIRST"
              class="mt-1 text-gray-400 underline hover:text-gray-100"
              data-test="steps-more"
              @click="all = !all"
            >
              {{ all ? "Show less" : `Show ${plan.length - FIRST} more` }}
            </button>
            <shop-list v-if="!ssf" :steps="affordable" />
            <p
              v-if="lacking && !plan.some((s) => s.group === 'gear')"
              class="mt-1 text-gray-300"
              data-test="no-cheap"
            >
              No gear on the list: you are short of {{ lacking }} resistance,
              but a piece with ordinary cheap rolls would cost you more in other
              mods than it gives. Look for one that keeps the mods you have and
              adds that resistance. Copy it, and the Item page says what it does
              for you.
            </p>
            <p
              v-if="plan.some((s) => s.group === 'gear')"
              class="mt-1 text-gray-500"
            >
              {{
                ssf
                  ? "Self-found: what it asks for is what to pick up, or to craft on the Craft bench."
                  : "A cheap piece bought today can cost more tomorrow."
              }}
            </p>
          </section>

          <template v-if="!ssf && hasCharacter">
            <gear-plan />
            <best-buys />
          </template>

          <details v-if="cfg.worn.length" :class="$style.fold">
            <summary>
              <span class="font-poe-sc text-lg text-gray-100">Your gear</span>
              <span class="ml-3 text-gray-500"
                >{{ gear.length }} piece{{ gear.length === 1 ? "" : "s" }}</span
              >
            </summary>
            <ul>
              <li
                v-for="w in gear"
                :key="w.slot"
                class="border-t border-gray-700 py-1"
                data-test="gear"
              >
                <div class="flex items-center gap-3">
                  <item-art
                    :named="w.rarity === 'Unique' ? w.name : w.base"
                    :glyph="glyphOfSlot(w.slot)"
                    :rarity="w.rarity"
                    :size="2.25"
                  />
                  <span class="w-24 shrink-0 text-gray-400">{{ w.slot }}</span>
                  <span class="min-w-0 flex-1 text-gray-100"
                    >{{ w.name }}
                    <span
                      v-if="w.base && w.base !== w.name"
                      class="text-gray-500"
                      >{{ w.base }}</span
                    ></span
                  >
                  <button
                    v-if="openItem && canLook(w.slot)"
                    class="text-gray-400 underline hover:text-gray-100"
                    title="Its mods, what it is worth, and whether to craft on it"
                    data-test="gear-open"
                    @click="look(w.slot)"
                  >
                    Look at it
                  </button>
                  <button
                    class="text-gray-500 hover:text-red-400"
                    @click="drop(w.slot)"
                  >
                    Remove
                  </button>
                </div>
                <ul v-if="w.mods.length" class="ml-32 pl-3">
                  <li v-for="(m, i) in w.mods" :key="i" class="flex gap-2">
                    <span class="flex-1 text-gray-300">{{ m.text }}</span>
                    <span
                      v-if="m.tier"
                      class="tnum"
                      :class="
                        m.quality >= 0.75
                          ? 'text-green-400'
                          : m.quality < 0.4
                            ? 'text-red-400'
                            : 'text-gray-400'
                      "
                      title="Share of the best roll this item type can have"
                      >T{{ m.tier }}, {{ Math.round(m.quality * 100) }}%</span
                    >
                  </li>
                </ul>
                <p v-if="roomIn(w)" class="ml-32 pl-3 text-gray-500">
                  {{ roomIn(w) }}
                </p>
              </li>
            </ul>
            <p class="mt-1 text-gray-500">
              T1 is the best tier. The percentage is how close the roll is to
              the best one that item type can have.
            </p>
          </details>

          <details v-if="who?.skills.length" :class="$style.fold">
            <summary>
              <span class="font-poe-sc text-lg text-gray-100">Your skills</span>
              <span class="ml-3 text-gray-500"
                >{{ who.skills.length }} skill{{
                  who.skills.length === 1 ? "" : "s"
                }}</span
              >
            </summary>
            <ul>
              <li
                v-for="(s, i) in who.skills"
                :key="i"
                class="flex gap-3 border-t border-gray-700 py-1"
                data-test="skill"
              >
                <span class="w-32 shrink-0 text-gray-100">{{ s.name }}</span>
                <span v-if="!s.level" class="w-32 shrink-0 text-gray-500"
                  >level not read in</span
                >
                <span
                  v-else
                  class="tnum w-32 shrink-0"
                  :class="
                    maxGemLevel(who.level) - s.level >= 2
                      ? 'text-red-400'
                      : 'text-gray-400'
                  "
                  >level {{ s.level
                  }}<template v-if="s.level < maxGemLevel(who.level)">
                    of {{ maxGemLevel(who.level) }}</template
                  ><template v-if="s.quality"
                    >, {{ s.quality }}%</template
                  ></span
                >
                <span class="min-w-0 flex-1 text-gray-400">{{
                  s.supports.join(", ") ||
                  (who.made == null
                    ? "no supports"
                    : "supports not named yet, see Gems and jewels")
                }}</span>
              </li>
            </ul>
          </details>
        </template>
      </div>
    </template>
  </panes>
</template>

<script setup lang="ts">
import StepCraft from "./StepCraft.vue";
import { keyName } from "./health";
import { whyFailed } from "@/web/price-check/trade/common";
import { computed, inject, shallowRef, watch, watchEffect } from "vue";
import { OPEN_ITEM, wornText } from "./open-item";
import ItemArt from "../ui/ItemArt.vue";
import { glyphOfSlot } from "../ui/art";
import { AppConfig, saveConfig } from "../Config";
import { Host } from "../background/IPC";
import { useLeagues } from "../background/Leagues";
import { useClientLog } from "../client-log/client-log";
import { takenIn } from "./campaign";
import { Element, ELEMENTS, RES_CAP, TreeSpec, WornItem } from "./config";
import { wornFrom } from "./build";
import { baseClass, untouched } from "./kit";
import DamageView from "./DamageView.vue";
import OldPatch from "./OldPatch.vue";
import { codeFrom, ninjaCharacter, PobError, readCharacter } from "./pob";
import { useCopied } from "./use-copied";
import CopiedWait from "./CopiedWait.vue";
import { countPoints } from "./tree";
import { useTree } from "./use-tree";
import { classNow, titleOf } from "./profiles";
import { freshWeights, playOf, needRes } from "./style";
import { useProfiles } from "./use-profiles";
import ProgressLine from "./ProgressLine.vue";
import { keepReading, keepStart } from "./progress";
import GearBox from "./GearBox.vue";
import MakeChar from "./MakeChar.vue";
import SheetBox from "./SheetBox.vue";
import { runeTrip } from "./plan";
import {
  isFree,
  costOf,
  goalOf,
  maxGemLevel,
  Suggestion,
  unseenSlots,
  Want,
} from "./suggest";
import AskView from "./AskView.vue";
import BestBuys from "./BestBuys.vue";
import BuildCheck from "./BuildCheck.vue";
import BuildPlanner from "./BuildPlanner.vue";
import PatchView from "./PatchView.vue";
import CraftBench from "./CraftBench.vue";
import CraftLog from "./CraftLog.vue";
import GearPlan from "./GearPlan.vue";
import ShopList from "./ShopList.vue";
import IdeasView from "./IdeasView.vue";
import RulesView from "./RulesView.vue";
import WhyView from "./WhyView.vue";
import WhyBox from "./WhyBox.vue";
import Panes from "./Panes.vue";
import { useGearPlan } from "./use-gear-plan";
import { go } from "./nav";
import { useOffers } from "./use-offers";
import { useSparePoints } from "./use-spare-points";
import WhatIfView from "./WhatIfView.vue";
import GemView from "./GemView.vue";
import CoachView from "./CoachView.vue";
import DeathView from "./DeathView.vue";
import GoalView from "./GoalView.vue";
import { engine, skillsOf } from "./full-damage";
import { both, sayGain, sayRate, signed } from "./gains";
import { Offer, shop, ShopResult } from "./shop";
import { num, useMoney } from "./useMoney";
import { aOrAn } from "./words";

/** as many steps as fit in your head; the rest unfolds */
const FIRST = 5;
const all = shallowRef(false);
const sheetKey = computed(() =>
  cfg.value.sheetKey ? keyName(cfg.value.sheetKey) : "a screenshot",
);
const cfg = computed(() => AppConfig().gloam);
const who = computed(() => cfg.value.character);
const hasCharacter = computed(
  () => who.value != null || cfg.value.worn.length > 0,
);
/** saved piece by piece: how many are still missing */
const unseen = computed(() => unseenSlots(cfg.value).length);
const heading = computed(() =>
  who.value
    ? `Level ${Math.max(who.value.level, cfg.value.level)} ${
        who.value.ascendancy && who.value.ascendancy !== "None"
          ? who.value.ascendancy
          : who.value.className
      }`
    : hasCharacter.value || cfg.value.level < 2
      ? "Your character"
      : `Level ${cfg.value.level}`,
);
const { found: results, steps: plan, lives, forget, uniqueSay } = useOffers();
const spareBest = useSparePoints(
  computed(() => plan.value.find((s) => s.id === "points")?.count ?? 0),
);
/** a gem level you can use can still cost more than you want to spend */
const affordable = computed(() =>
  plan.value.filter((s) => s.buy && (itemEx(s.buy) ?? 0) <= cfg.value.budgetEx),
);
// says which of your things are switched off, see attributesOf
watchEffect(() => who.value && skillsOf(cfg.value));
const { fmtEx, itemEx, toEx, rates } = useMoney();
/** by the numbers on this page, where a free step can stand before them */
const tripTitle = computed(() => {
  const from = plan.value.findIndex((s) => !isFree(s)) + 1;
  return trip.value?.title.replace(
    /your first (\d+) steps/,
    (_, n) => `steps ${from} to ${from + Number(n) - 1}`,
  );
});
/** the runes among the first steps, which you buy in one go */
const trip = computed(() =>
  ssf.value
    ? null
    : runeTrip(
        plan.value.filter((s) => !isFree(s)),
        itemEx,
        fmtEx,
        lives.value,
      ),
);
const exOf = (o: Offer) => toEx(o.priceAmount, o.priceCurrency);
/** the best for the money, and the best fit whatever it costs */
function topOffers({ offers }: ShopResult): Offer[] {
  const rate = (o: Offer) => both(o.brings) / Math.max(exOf(o) ?? 1e9, 0.5);
  const [first] = offers;
  const rest = offers
    .filter((o) => o !== first)
    .sort((a, b) => rate(b) - rate(a))
    .slice(0, 3);
  return [first, ...rest].sort((a, b) => rate(b) - rate(a));
}

const ORDER = [
  "Set I main hand",
  "Set I off hand",
  "Set II main hand",
  "Set II off hand",
  "Set III main hand",
  "Set III off hand",
  "Helmet",
  "Body armour",
  "Gloves",
  "Boots",
  "Amulet",
  "Left ring",
  "Right ring",
  "Belt",
];
const gear = computed(() =>
  [...cfg.value.worn].sort(
    (a, b) => ORDER.indexOf(a.slot) - ORDER.indexOf(b.slot),
  ),
);

/** resistances under your target, in words; "" also while no gear is known */
// a point or two is nothing to go shopping for
const lacking = computed(() =>
  cfg.value.worn.length
    ? ELEMENTS.filter((el) => short(el) && goalOf(el) - res.value[el]! >= 3)
        .join(", ")
        .replace(/, ([^,]*)$/, " and $1")
    : "",
);
const ssf = computed(() => playOf(cfg.value).ssf);

// ---------------------------------------------------------------- import
const code = shallowRef("");
const error = shallowRef("");
const busy = shallowRef(false);
const importing = shallowRef(false);
const { setPlayerLevel } = useClientLog();
const { reset: resetPlan } = useGearPlan();
const { me, edit } = useProfiles();
// what was found for one character says nothing about the next
watch(
  () => cfg.value.charId,
  () => {
    forget();
    resetPlan();
    importing.value = false;
    error.value = "";
    stop();
  },
);
const {
  waiting,
  says,
  start,
  stop,
  look: lookCopied,
} = useCopied(() => who.value?.code, load);

/** your page on poe.ninja, which you copy the code from */
function openMine(link: string, name: string) {
  const c = cfg.value;
  c.myLink = link;
  if (!me.value.name) edit(c.charId, { name });
  saveConfig();
  error.value = "";
  start(link);
}
async function load(text: string) {
  const page = ninjaCharacter(text);
  if (page) return openMine(text.trim(), page.name);
  stop();
  busy.value = true;
  error.value = "";
  try {
    const read = await codeFrom(text, (url) => Host.proxy(url));
    const found = await readCharacter(read);
    const c = cfg.value;
    const now = classNow(c);
    const own = !untouched(c, now);
    const cls = baseClass(found.info.className);
    if (c.character && now && cls && cls !== now) {
      throw new PobError(
        `This is ${aOrAn(found.info.className)}, and ${titleOf(me.value)} is ${aOrAn(now)}. Pick or add the right character at the top first. Nothing was changed.`,
      );
    }
    keepStart(c);
    edit(c.charId, { className: cls });
    c.character = {
      ...found.info,
      code: read.trim(),
      geared: found.gear.map((g) => g.slot),
      ...(await treePoints(found.tree)),
    };
    c.worn = found.gear.map((g) => {
      const worn = wornFrom(g.item, g.slot, g);
      delete worn.text;
      return worn;
    });
    // pieces read in off the game before this can't be put back over it
    c.gearRead = null;
    for (const el of ELEMENTS) {
      if (found.res[el] != null) c.res[el] = Math.round(found.res[el]!);
    }
    if (c.guide) c.guide.done = [];
    c.campaignDone = [
      ...new Set([...c.campaignDone, ...takenIn(found.tree?.nodes ?? [])]),
    ];
    if (found.tree) c.myTree = { spec: found.tree, at: Date.now() };
    c.level = found.info.level;
    freshWeights(c, !own);
    keepReading(c);
    setPlayerLevel(found.info.level);
    saveConfig();
    forget();
    resetPlan();
    code.value = "";
    importing.value = false;
  } catch (e) {
    if (!(e instanceof PobError)) console.error(e);
    error.value =
      e instanceof PobError
        ? e.message
        : "Something in this build could not be read. Nothing was changed.";
  } finally {
    busy.value = false;
  }
}

// ------------------------------------------------------------- searches
const found = results;
const searching = computed(() => Object.values(results).some((r) => r.busy));
const leagues = useLeagues();

async function find(s: Suggestion) {
  const league = leagues.selectedId.value;
  if (!league) {
    results[s.id] = {
      busy: false,
      error: "The league list has not loaded. Check your connection.",
    };
    return;
  }
  results[s.id] = { busy: true };
  try {
    results[s.id] = {
      busy: false,
      result: await shop(s.want!, cfg.value, league),
    };
  } catch (e) {
    results[s.id] = {
      busy: false,
      error: whyFailed(e),
    };
  }
}

// -------------------------------------------------------------- display
const RES = /Res|res/;
function wantText(w: Want) {
  const one = (s: Want["must"][number]) =>
    `${s.label.toLowerCase()} ${s.min}${RES.test(s.label) || /Pct|Speed|crit/.test(s.key) ? "%" : ""}+`;
  const any = w.any.map(one);
  const some = any.length ? any.join(w.anyMin > 1 ? ", " : " or ") : "";
  const on = w.base ? `${aOrAn(w.base)} with ` : "";
  if (!w.must.length) return `${on}any ${w.anyMin} of ${some}`;
  return on + w.must.map(one).join(" and ") + (some ? `, with ${some}` : "");
}
const res = computed(() => needRes(cfg.value));
const short = (el: Element) =>
  res.value[el] != null && res.value[el]! < goalOf(el);
const width = (el: Element) =>
  Math.max(0, Math.min(100, ((cfg.value.res[el] ?? 0) / 75) * 100));

function roomIn(w: WornItem) {
  const out: string[] = [];
  const n = (count: number, what: string) =>
    `${count} open ${what}${count > 1 ? "es" : ""}`;
  if (w.sockets?.empty) {
    out.push(
      `${w.sockets.empty} empty socket${w.sockets.empty > 1 ? "s" : ""}`,
    );
  }
  if (w.open?.prefixes) out.push(n(w.open.prefixes, "prefix"));
  if (w.open?.suffixes) out.push(n(w.open.suffixes, "suffix"));
  const text = out.join(", ");
  return text && text[0].toUpperCase() + text.slice(1);
}

function ago(at: number) {
  const min = Math.round((Date.now() - at) / 6e4);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  if (min < 2880) return `${Math.round(min / 60)} h ago`;
  return `${Math.round(min / 1440)} days ago`;
}
const open = (link: string) => window.open(link);
const openItem = inject(OPEN_ITEM, null);
const canLook = (slot: string) =>
  Boolean(who.value?.code || gear.value.find((w) => w.slot === slot)?.text);
async function look(slot: string) {
  const text = await wornText(cfg.value, slot).catch(() => null);
  if (text) openItem?.(text);
}
function drop(slot: string) {
  cfg.value.worn = cfg.value.worn.filter((w) => w.slot !== slot);
  saveConfig();
}

/** the passive points the code's tree uses, when the tree can be counted */
async function treePoints(spec: TreeSpec | null) {
  const tree = useTree();
  if (!spec) return {};
  await tree.open();
  const data = tree.data.value;
  if (!data) return {};
  const n = countPoints(data, spec);
  if (n.unknown) return {};
  return {
    treePoints: n.main + Math.max(...n.sets),
    setPoints: [n.sets[1], n.sets[2]] as [number, number],
  };
}
</script>

<style lang="postcss" module>
.fold summary {
  @apply w-max cursor-pointer;
}
.code {
  @apply w-full rounded border border-gray-700 bg-gray-900 px-2 py-1 text-sm;
  resize: vertical;
  word-break: break-all;
}
.bar {
  @apply mt-1 h-1 overflow-hidden rounded bg-gray-900;
  span {
    @apply block h-1;
  }
}
.cold {
  background: theme("colors.cold");
}
.chaos {
  background: theme("colors.chaos");
}
.lightning {
  background: theme("colors.yellow.500");
}
.fire {
  background: theme("colors.red.500");
}
.step {
  @apply flex gap-3 border-t border-gray-700 py-2;
}
.num {
  @apply w-4 shrink-0 text-right text-ember-400;
}
.offer {
  @apply flex gap-2 py-0.5;
}
</style>
