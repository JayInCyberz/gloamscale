<template>
  <div v-if="cfg.play.ssf" data-test="goals-ssf">
    <p class="text-lg text-gray-100">
      You play self-found, so there is nothing to save up for.
    </p>
    <p class="mb-2 text-gray-400">
      What to fix now names the next piece to find or craft.{{
        cfg.goals.length ? " Your goals are kept for when you trade again." : ""
      }}
    </p>
    <button class="btn" @click="go({ tab: 'character', view: 'fix' })">
      What to fix now
    </button>
  </div>
  <div v-else class="flex flex-col gap-6" data-test="goals">
    <section v-if="first" :class="$style.main">
      <item-art
        :named="first.goal.art"
        :glyph="glyphFor(first.goal)"
        :rarity="first.goal.rarity"
        :size="5"
      />
      <div class="min-w-0 flex-1">
        <p class="font-poe-sc text-xl leading-tight text-gray-100">
          {{ first.goal.name }}
        </p>
        <p v-if="first.goal.about" class="text-gray-400">
          {{ first.goal.about }}
        </p>
        <template v-if="first.ex != null">
          <div
            :class="$style.bar"
            role="progressbar"
            :aria-valuenow="percent(first)"
            aria-valuemin="0"
            aria-valuemax="100"
            aria-label="How much of it you have"
          >
            <span :style="{ width: `${percent(first)}%` }" />
          </div>
          <p class="tnum text-2xl leading-tight text-gray-100" data-test="left">
            {{
              first.left > 0
                ? `${fmtEx(first.left)} to go`
                : "You can pay for it now"
            }}
          </p>
          <p class="tnum text-gray-300">
            <template v-if="first.left > 0"
              >{{ percent(first) }}% of {{ fmtEx(first.ex)
              }}<template v-if="first.hours"
                >, {{ sayHours(first.hours) }} of farming</template
              >.</template
            >
            <template v-else
              >It costs {{ fmtEx(first.ex) }}. Check that it is still for sale
              at that price first.</template
            >
          </p>
        </template>
        <p v-else class="text-gray-400">
          Prices have not loaded, so its cost in exalted isn't known yet.
        </p>
        <p v-if="isOld(first.goal, now)" class="mt-1 text-ember-400">
          Its price is {{ howLong(now - first.goal.at) }} old. Look it up again
          before you pay, and change it here if it moved.
        </p>
      </div>
    </section>
    <p v-else class="text-lg text-gray-100">
      Pick what to save for. Then this page shows what is left to earn and about
      how long that takes.
    </p>

    <section v-if="steps.length">
      <h3 class="font-poe-sc mb-1 text-lg text-gray-100">Your goals</h3>
      <ol>
        <li
          v-for="(s, i) in steps"
          :key="s.goal.id"
          :class="$style.row"
          data-test="goal"
        >
          <item-art
            :named="s.goal.art"
            :glyph="glyphFor(s.goal)"
            :rarity="s.goal.rarity"
            :size="2.25"
          />
          <span class="min-w-0 flex-1">
            <span class="block truncate text-gray-100">{{ s.goal.name }}</span>
            <span class="tnum block text-gray-400">
              <template v-if="s.goal.about">{{ s.goal.about }}. </template
              ><template v-if="wears(s.goal)"
                >You wear it now, so press “Bought it”.</template
              ><template v-else>{{ sayStep(s, fmtEx) }}</template>
            </span>
          </span>
          <span v-if="s.goal.live" class="tnum text-gray-100">{{
            s.ex == null ? "" : fmtEx(s.ex)
          }}</span>
          <span v-else class="flex items-center gap-1">
            <input
              :value="s.goal.amount"
              type="number"
              min="0"
              step="any"
              :class="$style.num"
              :aria-label="`Price of ${s.goal.name}`"
              @change="price(s.goal, $event)"
            />
            {{ s.goal.coin }}
          </span>
          <button
            v-if="linkOf(s.goal)"
            class="btn"
            title="See it on the trade site"
            @click="open(linkOf(s.goal)!)"
          >
            Trade site
          </button>
          <button
            class="btn"
            :disabled="i === 0"
            title="Save for this one before the one above"
            aria-label="Move up"
            @click="shift(s.goal.id, -1)"
          >
            <i class="fas fa-arrow-up" />
          </button>
          <button class="btn" @click="bought(s.goal.id)">Bought it</button>
          <button
            title="Remove"
            class="text-gray-500 hover:text-gray-100"
            @click="drop(s.goal.id)"
          >
            <i class="fas fa-times" />
          </button>
        </li>
      </ol>
      <p v-if="steps.length > 1" class="mt-1 text-gray-500">
        Your money counts for the first goal, then what is left of it for the
        next. The hours include the goals above.
      </p>
    </section>

    <div class="grid gap-x-10 gap-y-6 md:grid-cols-2">
      <section class="flex flex-col gap-2">
        <h3 class="font-poe-sc text-lg text-gray-100">What you have</h3>
        <label :class="$style.line"
          ><span class="flex-1">In hand</span>
          <input
            v-model.lazy.number="cfg.purse.amount"
            type="number"
            min="0"
            step="any"
            :class="$style.num"
            data-test="purse"
            @change="saveConfig()"
          />
          <select
            v-model="cfg.purse.coin"
            aria-label="Currency"
            :class="$style.pick"
            @change="saveConfig()"
          >
            <option v-for="c in COINS" :key="c" :value="c">{{ c }}</option>
          </select>
        </label>
        <label :class="$style.line">
          <input
            v-model="cfg.purse.stash"
            type="checkbox"
            @change="saveConfig()"
          />
          <span class="flex-1">Currency in your counted tabs</span>
          <span class="tnum text-gray-100">{{ fmtEx(inStash) }}</span>
        </label>
        <p :class="$style.line" class="border-t border-gray-700 pt-2">
          <span class="flex-1 text-gray-100">Together</span>
          <b class="tnum text-gray-100" data-test="have">{{ fmtEx(have) }}</b>
        </p>
        <p v-if="!inStash" class="text-gray-500">
          <button
            class="underline hover:text-gray-100"
            @click="go({ tab: 'market', view: 'stash' })"
          >
            Count a stash tab
          </button>
          once and it follows the prices by itself.
        </p>
      </section>

      <section class="flex flex-col gap-2">
        <h3 class="font-poe-sc text-lg text-gray-100">How fast you earn</h3>
        <p class="tnum text-lg leading-snug text-gray-100" data-test="rate">
          {{
            rate.from === "you"
              ? `${fmtEx(rate.perHour)} an hour`
              : rate.from === "farm"
                ? `${fmtRange(rate.slow, rate.good)} an hour, a guess`
                : "Not known yet"
          }}
        </p>
        <p class="leading-snug text-gray-400">
          <template v-if="rate.from === 'you'"
            >From your own sessions of the past two weeks,
            {{ howLong(rate.ms) }} in all. Loot counts at asking prices, so it
            can take a bit longer.</template
          >
          <template v-else-if="rate.from === 'farm'"
            >A rule of thumb: a tenth to a third of what strong players report
            for {{ rate.name }}. Time one session of 20 minutes or more, and it
            uses your own number instead.</template
          >
          <template v-else-if="rate.why === 'loss'"
            >Your sessions of the past two weeks cost more than they brought in.
            Look at another farm before you save up.</template
          >
          <template v-else
            >Time one session of 20 minutes or more, or set your waystone tier
            under Farm.</template
          >
        </p>
        <p class="flex gap-2">
          <button class="btn" @click="go({ tab: 'farm', view: 'pace' })">
            Time a session
          </button>
          <button class="btn" @click="go({ tab: 'farm', view: 'where' })">
            Where to farm
          </button>
        </p>
      </section>
    </div>

    <section v-if="faster.length">
      <h3 class="font-poe-sc mb-1 text-lg text-gray-100">Get there sooner</h3>
      <button
        v-for="f in faster"
        :key="f.title"
        :class="$style.sooner"
        @click="f.run"
      >
        <span class="min-w-0 flex-1">
          <span class="block text-gray-100">{{ f.title }}</span>
          <span class="block text-gray-400">{{ f.why }}</span>
        </span>
        <span class="tnum text-gray-100">{{ f.value }}</span>
        <i class="fas fa-chevron-right text-xs text-gray-600" />
      </button>
    </section>

    <section>
      <h3 class="font-poe-sc mb-1 text-lg text-gray-100">Add a goal</h3>
      <ul v-if="ideas.length" class="mb-3">
        <li v-for="b in ideas" :key="b.id" :class="$style.row">
          <item-art
            :named="b.craft ?? (byThePiece(b.slot) ? b.name : '')"
            :glyph="glyphOfSlot(b.slot)"
            :size="2.25"
          />
          <span class="min-w-0 flex-1">
            <span class="block text-gray-100">{{ b.name }}</span>
            <span class="block text-gray-400"
              >{{ b.slot }}, {{ sayGain(b.gain) }}</span
            >
          </span>
          <span class="tnum text-gray-100">{{ fmtEx(b.ex) }}</span>
          <button class="btn" @click="take(b)">Save up for it</button>
        </li>
      </ul>
      <p v-if="best" class="mb-2 text-gray-300">
        Your next piece{{ best.more ? "" : " by the look of your gear" }}:
        {{ lower(best.title)
        }}{{ best.more ? `, about ${signed(best.more)} damage` : "" }}.
        <button class="btn ml-1" @click="go({ tab: 'character', view: 'fix' })">
          Find offers for it
        </button>
      </p>
      <form class="flex flex-wrap items-center gap-2" @submit.prevent="typed">
        <input
          v-model="name"
          maxlength="60"
          placeholder="Anything else, such as Mageblood"
          class="w-72 rounded border border-gray-700 bg-gray-900 px-2 py-1"
          data-test="goal-name"
          list="goal-names"
        />
        <datalist id="goal-names">
          <option v-for="n in names" :key="n" :value="n" />
        </datalist>
        <template v-if="known == null">
          <input
            v-model.number="amount"
            type="number"
            min="0"
            step="any"
            placeholder="Price"
            aria-label="Price"
            :class="$style.num"
            data-test="goal-price"
          />
          <select v-model="coin" aria-label="Currency" :class="$style.pick">
            <option v-for="c in COINS" :key="c" :value="c">{{ c }}</option>
          </select>
        </template>
        <span v-else class="tnum text-gray-300"
          >{{ fmtEx(known) }} on poe.ninja</span
        >
        <button
          class="btn"
          :disabled="!name.trim() || !(known ?? amount)"
          data-test="goal-add"
        >
          Add
        </button>
      </form>
      <p class="mt-2 text-gray-500">
        Or press "Save up for it" on an item you checked, in the search, or
        beside an offer under What to fix. Prices move fast, so look a piece up
        again before you pay.
      </p>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, shallowRef } from "vue";
import ItemArt from "../ui/ItemArt.vue";
import { glyphOfSlot } from "../ui/art";
import { AppConfig, saveConfig } from "../Config";
import { usePoeninja } from "../background/Prices";
import { worth } from "./checked";
import { Bid, byThePiece, sayGain, signed } from "./gains";
import { Coin, Goal, isOld, sayHours, sayStep, Step } from "./goals";
import { go } from "./nav";
import { howLong } from "./sales";
import { useGoals } from "./use-goals";
import { useLedger } from "./use-ledger";
import { useOffers } from "./use-offers";
import { uniqueLink } from "./trade-link";
import { useLeagues } from "@/web/background/Leagues";
import { useSales } from "./use-sales";
import { useMoney } from "./useMoney";

const COINS: Coin[] = ["exalted", "chaos", "divine"];
const cfg = computed(() => AppConfig().gloam);
const { fmtEx, fmtRange, itemEx, divToEx } = useMoney();
const { listPriced, dbVersion } = usePoeninja();
const { now } = useLedger();
const goals = useGoals();
const { steps, have, inStash, gearInStash, onSale, rate } = goals;
const { bought, drop, shift } = goals;
const { bids, steps: fixes } = useOffers();
const { open: sales } = useSales();

const first = computed(() => steps.value.at(0));
const percent = (s: Step) => Math.floor(s.share * 100);
const glyphFor = (g: Goal) =>
  g.art ? undefined : glyphOfSlot(`${g.about} ${g.name}`);
const lower = (s: string) => s[0].toLowerCase() + s.slice(1);
const open = (link: string) => window.open(link);
const leagues = useLeagues();
const linkOf = (g: Goal) =>
  g.link ?? uniqueLink(g.name, leagues.selectedId.value);

function price(g: Goal, e: Event) {
  const n = Number((e.target as HTMLInputElement).value);
  if (!(n > 0)) return;
  const at = cfg.value.goals.find((x) => x.id === g.id);
  if (at) Object.assign(at, { amount: n, at: Date.now() });
  saveConfig();
}

// ---- money you already have, in another shape
const faster = computed(() => {
  const s = first.value;
  if (!s || s.left <= 0) return [];
  const due = sales.value.filter((x) => x.nudge.act).length;
  return [
    worth.value.ex > 0 && {
      title: "Put up what you checked",
      why: `${worth.value.count} item${worth.value.count === 1 ? "" : "s"} you checked since the app started would sell.`,
      value: fmtEx(worth.value.ex),
      run: () => go({ tab: "market", view: "checked" }),
    },
    gearInStash.value > 0 && {
      title: "Sell the gear in your counted tabs",
      why: "At the prices from when you checked it.",
      value: fmtEx(gearInStash.value),
      run: () => go({ tab: "market", view: "stash" }),
    },
    onSale.value > 0 && {
      title: due
        ? `Reprice ${due} listing${due === 1 ? "" : "s"}`
        : "What you have on sale",
      why: due
        ? "They sat for a while. A lower price gets you the money sooner."
        : "It counts once it sells.",
      value: fmtEx(onSale.value),
      run: () => go({ tab: "market", view: "selling" }),
    },
  ].filter((x) => !!x);
});

// ---- what to save for
const ideas = computed(() =>
  bids.value.filter((b) => !goals.has(b.name, b.slot)).slice(0, 4),
);
const best = computed(() =>
  ideas.value.some((b) => !byThePiece(b.slot))
    ? null
    : fixes.value.find((f) => f.group === "gear"),
);
function take(b: Bid) {
  const rune = byThePiece(b.slot);
  goals.add({
    name: b.name,
    about: b.slot,
    ex: b.ex,
    link: b.link,
    ...(rune && { live: b.name, art: b.name }),
  });
}

/** it is among the gear you read in since */
const wears = (g: Goal) =>
  cfg.value.worn.some((w) => w.rarity === "Unique" && w.name === g.name);

const name = shallowRef("");
const amount = shallowRef<number>();
const coin = shallowRef<Coin>("exalted");
const priced = computed(
  () =>
    new Map(
      (dbVersion.value ? listPriced() : []).map((p) => [
        p.name.toLowerCase(),
        p,
      ]),
    ),
);
const names = computed(() => {
  const q = name.value.trim().toLowerCase();
  return q.length < 2
    ? []
    : [...priced.value.values()]
        .filter((p) => p.name.toLowerCase().includes(q))
        .slice(0, 12)
        .map((p) => p.name);
});
const hit = computed(() => priced.value.get(name.value.trim().toLowerCase()));
const known = computed(() => (hit.value ? divToEx(hit.value.value) : null));
function typed() {
  const p = hit.value;
  if (p && known.value) {
    goals.add({
      name: p.name,
      about: "",
      ex: known.value,
      art: p.name,
      ...(itemEx(p.name) && { live: p.name }),
    });
  } else {
    goals.addTyped({
      name: name.value.trim(),
      about: "",
      amount: amount.value!,
      coin: coin.value,
    });
  }
  name.value = "";
  amount.value = undefined;
}
</script>

<style lang="postcss" module>
.main {
  @apply flex items-start gap-5;
}
.bar {
  height: 0.6rem;
  border: 1px solid rgb(var(--g-700));
  @apply my-2 overflow-hidden rounded bg-gray-900;

  span {
    display: block;
    height: 100%;
    background: linear-gradient(to right, rgb(var(--e-600)), rgb(var(--e-400)));
    transition: width 0.4s ease;
  }
}
.row {
  @apply flex items-center gap-3 border-t border-gray-700 py-2 leading-snug;

  button:disabled {
    @apply opacity-40;
  }
}
.line {
  @apply flex items-center gap-2 text-gray-300;

  input[type="checkbox"] {
    accent-color: theme("colors.ember.500");
  }
}
.num {
  width: 6rem;
  @apply rounded border border-gray-700 bg-gray-900 px-2 py-1 text-right text-gray-100;
}
.pick {
  @apply rounded border border-gray-700 bg-gray-900 px-1 py-1 text-gray-100;
}
.sooner {
  @apply flex w-full items-center gap-3 border-t border-gray-700 px-1 py-2 text-left leading-snug;
  &:hover {
    @apply bg-gray-900;
  }
}
</style>
