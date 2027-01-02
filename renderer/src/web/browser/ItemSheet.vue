<template>
  <div v-if="!state || (!state.item && !state.unreadable)" class="p-6">
    <p class="text-lg text-gray-100">Check an item in the game.</p>
    <p class="mt-1 text-gray-400">
      Point at it and press {{ startKey }}. The game shows a small tag at the
      cursor, and the full sheet opens here by itself.
    </p>
    <p class="mt-3 text-gray-400">
      Or copy an item on the trade site and press Ctrl + V on this page: you see
      what it is worth, whether it beats what you wear, and if its price is
      fair.
    </p>
  </div>
  <p v-else-if="!item || !fit" class="p-6 text-lg text-gray-300">
    <template v-if="state.unknown">
      The app doesn't know {{ state.unknown }}.
      <span class="mt-1 block text-sm text-gray-400" data-test="unknown-item">
        Most likely a patch added it after this version was made. Look for an
        update under Setup, and search for it by name on the trade site until
        then.
      </span>
    </template>
    <template v-else>Can't read this item.</template>
    <span
      v-if="state.pasted && !state.unknown"
      class="mt-1 block text-sm text-gray-400"
    >
      Paste the whole text, from "Item Class" or "Rarity" down. The app reads
      English only.
    </span>
  </p>
  <div v-else :class="$style.sheet" data-test="sheet">
    <header
      :class="$style.head"
      :data-tone="state.tone"
      :data-rarity="toneOf(item.rarity, item.category)"
    >
      <item-art
        :icon="item.info.icon"
        :category="item.category"
        :rarity="item.rarity"
        :size="6"
      />
      <div class="min-w-0 flex-1">
        <p :class="$style.name" class="font-poe-sc text-xl leading-tight">
          {{
            item.rarity === ItemRarity.Rare
              ? nameOf(item)
              : item.rarity === ItemRarity.Magic
                ? titleOf(item)
                : state.item!.name
          }}
        </p>
        <p class="mb-1 text-gray-400">{{ about }}</p>
        <p class="text-3xl font-semibold leading-tight">
          <span v-if="state.label" :class="$style.call">{{ state.label }}</span>
          <span v-else-if="state.busy" class="text-gray-400"
            ><i class="fas fa-circle-notch fa-spin mr-2 text-xl" />Looking
            up</span
          >
          <span v-else class="text-gray-100">{{ state.price || "Check" }}</span>
        </p>
        <p class="text-base leading-snug text-gray-200">{{ state.why }}</p>
        <p v-if="state.error" class="text-red-400">{{ state.error }}</p>
        <form
          v-if="state.pasted"
          class="mt-2 flex flex-wrap items-center gap-2 text-gray-400"
          data-test="asked"
          @submit.prevent="askedFor"
        >
          <label for="asked">The seller asks</label>
          <input
            id="asked"
            v-model="ask.amount"
            type="number"
            min="0"
            step="any"
            :class="$style.field"
            style="width: 6rem"
          />
          <select
            v-model="ask.coin"
            :class="$style.field"
            aria-label="Currency"
          >
            <option>exalted</option>
            <option>chaos</option>
            <option>divine</option>
          </select>
          <button class="btn">Is it a good buy?</button>
        </form>
        <p
          v-if="target"
          class="tnum mt-1 flex flex-wrap items-center gap-2 text-gray-400"
        >
          Not yours yet?
          <button class="btn" data-test="save-up" @click="saveUp">
            {{ has(target.name) ? "Saving up for it" : "Save up for it" }}
          </button>
          {{ away }}
        </p>
      </div>
      <dl v-if="deal" class="tnum flex gap-8">
        <div>
          <dt>
            {{
              deal.own
                ? "Your price"
                : deal.span
                  ? "Worth about"
                  : deal.listed
                    ? "List at"
                    : "Average"
            }}
          </dt>
          <dd class="text-gray-100">
            {{
              deal.listed && !deal.own && !deal.span
                ? listTag(deal.list)
                : state.price
            }}
          </dd>
        </div>
        <div v-if="deal.listed && !deal.own && !deal.span">
          <dt>Quick sale</dt>
          <dd class="text-gray-300">{{ listTag(deal.quick) }}</dd>
        </div>
        <div v-if="!deal.own">
          <dt>How sure</dt>
          <dd :class="TRUST[deal.trust].color">{{ TRUST[deal.trust].text }}</dd>
        </div>
      </dl>
      <p v-else-if="!state.busy" class="text-gray-400">
        {{ state.lookedUpAt ? "Nothing like it is up" : "No price yet" }}
      </p>
    </header>
    <p v-if="deal" class="tnum text-gray-400">
      {{
        [
          state.range && `${state.range}.`,
          state.trend && !forYou && `${state.trend}.`,
          ...(deal.listed ? deal.notes : []),
        ]
          .filter(Boolean)
          .join(" ")
      }}
    </p>

    <p
      v-if="coinName && needOf(coinName)"
      class="mt-2 text-green-400"
      data-test="need-it"
    >
      {{ sayNeed(coinName, item.stackSize?.value ?? 1) }}
      <button
        class="ml-1 underline hover:text-gray-100"
        @click="go({ tab: 'character', view: 'fix' })"
      >
        What to fix
      </button>
    </p>
    <p
      v-else-if="coinName && !ssf && partOf(coinName)"
      class="mt-2 text-green-400"
      data-test="combine-first"
    >
      {{ sayCombine(partOf(coinName)!, coinName) }}
    </p>
    <p v-if="goodFor" class="tnum mt-2 text-gray-300" data-test="good-for">
      {{ goodFor }}
    </p>
    <key-box v-if="coinName" class="mt-2" :name="coinName" />
    <coin-box
      v-if="coinName && !ssf"
      class="mt-2"
      :name="coinName"
      :count="item.stackSize?.value ?? 1"
    />

    <div v-if="!ssf" class="flex flex-wrap items-start gap-x-2">
      <my-price v-if="ownable" :target="ownable" />
      <wrong-price :state="state" />
    </div>

    <div class="flex flex-wrap items-start gap-x-8">
      <why-box
        v-if="callReason"
        :title="`Why ${state.label.toLowerCase()}`"
        data-test="why-call"
        >{{ callReason }}</why-box
      >
      <why-box v-if="deal" title="Why this price" data-test="why-price">
        <ol>
          <li v-for="line in priceReason" :key="line">{{ line }}</li>
        </ol>
      </why-box>
      <why-box title="What the words mean">
        <p v-for="[word, means] in WORDS" :key="word">
          <b class="text-gray-100">{{ word }}</b>. {{ means }}
        </p>
      </why-box>
    </div>

    <section v-if="wide" class="mt-4" data-test="wide">
      <h2>
        {{
          wide.wide === "week"
            ? "Nobody put one up today. These are older"
            : "Nothing close is up. The nearest beside yours"
        }}
      </h2>
      <p class="mb-2 text-gray-400">
        {{
          wide.wide === "week"
            ? "They are from the past week and only for comparison. Their prices are not counted, because prices move too fast."
            : "So the search went wider, for this item only. Take the price as a rough start."
        }}
      </p>
      <versus-table :versus="wide" />
    </section>

    <div :class="$style.columns">
      <div>
        <section v-if="rows.length">
          <h2>Mods and rolls</h2>
          <table class="tnum w-full" data-test="mods">
            <thead>
              <tr>
                <th>Mod</th>
                <th>Tier</th>
                <th>Roll in its tier</th>
                <th v-if="rated">To sell</th>
                <th v-if="fit.usable">For you</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(m, i) in rows" :key="i">
                <td>
                  <span class="text-gray-100">{{ m.text }}</span>
                  <span class="ml-2 text-gray-500">{{ m.side }}</span>
                  <span
                    v-if="m.dead"
                    class="block text-gray-500"
                    data-test="dead-mod"
                    >Does nothing for you: {{ m.dead }}</span
                  >
                  <span
                    v-else-if="m.helps"
                    class="block text-gray-400"
                    data-test="helps-mod"
                    >No number shows it, but it {{ helpsYou(m.helps) }}.</span
                  >
                </td>
                <td>{{ m.tier ? `T${m.tier}` : "" }}</td>
                <td>
                  <span v-if="m.range" class="flex items-center gap-2">
                    <span :class="$style.track"
                      ><i :style="{ left: `${m.range.at * 100}%` }"
                    /></span>
                    <span class="whitespace-nowrap text-gray-400"
                      >{{ num(m.range.min) }} to {{ num(m.range.max) }}</span
                    >
                  </span>
                </td>
                <!-- every one of the base has what is built in, so that is no flaw -->
                <td v-if="rated" :class="m.sell && RATE[m.sell]">
                  {{ m.side === "implicit" && m.sell === "bad" ? "" : m.sell }}
                </td>
                <td
                  v-if="fit.usable"
                  class="tnum"
                  :class="
                    RATE[
                      says[i]?.rating ??
                        (m.helps && m.you !== 'average' ? 'good' : m.you) ??
                        'average'
                    ]
                  "
                >
                  {{
                    says[i]
                      ? says[i]!.first
                        ? says[i]!.words
                        : ""
                      : m.dead
                        ? "no use"
                        : m.helps && (m.you === "bad" || !m.you)
                          ? "helps"
                          : m.you
                  }}
                </td>
              </tr>
            </tbody>
          </table>
          <p v-if="says.some(Boolean)" class="mt-2 text-gray-400">
            The numbers under "For you" are what that mod adds on this piece,
            worn as your {{ slotWords(fit.slot!) }}, with your whole build
            counted.
          </p>
          <p
            v-if="strange.length"
            class="mt-2 text-gray-300"
            data-test="unknown-mods"
          >
            Not known to the app, so not counted in the price:
            {{ strange.join(", ") }}.
          </p>
          <p class="mt-2 text-gray-300">
            {{ rollLine(rows) }}
            <template v-if="room">{{ roomLine }}</template>
          </p>
          <p v-if="low.length && !room?.locked" class="tnum text-gray-400">
            {{ low.map((m) => m.text).join(" and ") }} rolled low. A Divine Orb
            rerolls every number<template v-if="divine">
              for {{ fmtEx(divine) }}</template
            >, so that only pays on items worth much more than one.
          </p>
        </section>

        <section v-if="jewel" data-test="jewel-fit">
          <h2>On your build</h2>
          <p v-if="jewel.own" class="tnum text-gray-100">
            You wear this one. About {{ sayGain(jewel.gain) }}, off your panel
            and the weapons you read in.
          </p>
          <p v-else class="tnum text-gray-100">
            About {{ sayGain(jewel.gain) }},
            {{
              jewel.guess
                ? `${jewel.unread ? "with your whole build counted" : "off your panel and the weapons you read in"}.${jewel.weakest || jewel.blind ? "" : " Compare it with the weakest jewel you wear; read yours in on Character, What to fix, and the app does."}`
                : "with your whole build counted."
            }}
          </p>
          <p v-if="jewel.weakest" class="tnum text-gray-300">
            {{
              jewel.better
                ? "Better than your weakest jewel"
                : "Your weakest jewel"
            }}, {{ jewel.weakest.jewel.name
            }}{{ jewel.better ? ", which gives" : ", gives" }}
            {{ sayGain(jewel.weakest.gain) }}.
          </p>
          <p v-if="jewel.blind && !jewel.own" class="text-gray-400">
            {{
              jewel.blind === 1
                ? "One of your jewels has a mod without a number, so look at that one yourself."
                : `${jewel.blind} of your jewels have a mod without a number, so look at those yourself.`
            }}
          </p>
          <p v-if="jewel.empty" class="tnum text-gray-300">
            {{
              jewel.empty === 1
                ? "An empty jewel socket on your tree can take it."
                : `${jewel.empty} empty jewel sockets on your tree can take it.`
            }}
          </p>
        </section>
        <section v-if="belt.length" data-test="belt-facts">
          <h2>What it gives</h2>
          <p v-for="l in belt" :key="l" class="tnum text-gray-300">{{ l }}</p>
        </section>
        <waystone-fit
          v-if="isWaystone(item)"
          :item="item"
          :ex="deal?.own ? null : (deal?.list ?? null)"
        />
        <tablet-fit
          v-if="isTablet(item)"
          :item="item"
          :ex="deal?.own ? null : (deal?.list ?? null)"
        />
        <jewel-lines v-if="isPlainJewel(item)" :item="item" />
        <augment-fit :name="item.info.refName" />
        <masterwork-fit :name="item.info.refName" />
        <ore-fit :name="item.info.refName" />
        <jewel-sure :name="item.info.refName" />
        <corrupt-next :name="item.info.refName" />
        <material-fit :name="item.info.refName" />
        <orb-fit :name="item.info.refName" />
        <gem-orb-fit :name="item.info.refName" />
        <flux-fit :name="item.info.refName" />
        <support-fit :name="item.info.refName" :level="item.gemLevel" />
        <section v-if="(fit.usable && fit.own) || kept" data-test="yours">
          <h2>You wear this</h2>
          <p class="text-gray-300">
            As your {{ slotWords(kept?.slot ?? fit.slot!) }}. Everything on this
            page takes that into account.
          </p>
          <p v-if="brought" class="tnum text-gray-300">
            It changed since the app last saw it: {{ brought }}.
            <template v-if="kept"
              >If you checked it in the game, the app takes it over when the
              price window closes.
              <button class="btn" data-test="keep-up" @click="keepUp">
                Take it over now
              </button></template
            >
          </p>
        </section>
        <section v-if="fit.usable && !fit.own && !kept">
          <h2>
            Against your
            {{ fit.slot ? slotWords(fit.slot) : "gear" }}
            <span v-if="fit.wornName" class="text-gray-500">{{
              fit.wornName
            }}</span>
          </h2>
          <p v-if="fit.blind && !classNow(cfg)" data-test="no-class">
            The app doesn't know your class yet, so it can't say what this does
            for you. Press the key on your character panel in the game, or pick
            your class under
            <button
              class="underline hover:text-gray-100"
              @click="go({ tab: 'setup' })"
            >
              Setup</button
            >.
          </p>
          <p v-else>
            <b :class="fit.upgrade ? 'text-green-400' : 'text-gray-100'">{{
              !fit.upgrade
                ? fit.blind
                  ? "Little for your build"
                  : fit.unknown
                    ? "Up to you"
                    : "No upgrade"
                : fit.blind
                  ? "Suits your build"
                  : "Upgrade for you"
            }}</b><span class="tnum text-gray-400"
              >, fit {{ fit.score
              }}<template v-if="fit.wornScore != null">
                against {{ fit.wornScore }}</template
              ><template v-else-if="fit.blind"
                >. The app doesn't know what you wear there: read in your
                character, or save that piece, to compare</template
              ><template v-else>. You wear nothing there</template>.</span
            >
            <span
              v-if="engine.busy && !fit.whole"
              class="block text-gray-200"
              data-test="guess"
            >
              A first guess from the item alone. Your whole build is being
              worked out now, and that can change it.
            </span>
            <span v-if="fit.byNumbers" class="block text-gray-200">
              The score goes by its mods alone. What it does for your damage or
              survival comes out clearly ahead, and that decides.
            </span>
            <span
              v-if="fit.unknown"
              class="block text-gray-200"
              data-test="unknown-line"
            >
              By the numbers it is better. But they don't know this line of your
              {{ fit.wornName }}: “{{ fit.unknown }}”. Weigh that yourself.
            </span>
            <span v-if="fit.overUnique" class="block text-gray-200">
              You wear a unique there. What only it does isn't counted here, so
              weigh that yourself.
            </span>
            <span v-if="fit.weaker" class="block text-gray-200">
              {{
                fit.whole
                  ? "Its mods suit you better, but armour, damage and the rest of your build taken together, you would be weaker with it."
                  : "Its mods suit you better, but what you would lose in damage or survival weighs more."
              }}
            </span>
          </p>
          <table v-if="changes.length" class="tnum mt-1 w-full">
            <tr v-for="c in changes" :key="c.label">
              <td class="text-gray-400">
                {{ c.label
                }}<span v-if="c.dead" class="text-gray-500"
                  >, no use to you</span
                >
              </td>
              <td class="text-right text-gray-400">{{ c.was }}</td>
              <td class="w-24 text-right text-gray-100">{{ c.now }}</td>
              <td
                class="w-24 text-right"
                :class="
                  c.dead
                    ? 'text-gray-500'
                    : c.now > c.was
                      ? 'text-green-400'
                      : 'text-red-400'
                "
              >
                {{ c.now > c.was ? "+" : "−"
                }}{{ num(Math.abs(c.now - c.was)) }}
              </td>
            </tr>
          </table>
          <p v-if="fit.res.length" class="tnum mt-1 text-gray-300">
            {{
              fit.blind
                ? "Your resistances if the old one gave none:"
                : fit.wornScore == null
                  ? "Your resistances with it on:"
                  : "Your resistances after the swap:"
            }}
            {{
              fit.res
                .map((r) => `${r.el} ${r.now}% to ${Math.min(r.after, 75)}%`)
                .join(", ")
            }}.
          </p>
          <p v-for="l in grows" :key="l" class="tnum mt-1 text-gray-300">
            {{ l }}
          </p>
          <p v-if="brings" class="tnum mt-1 text-gray-300" data-test="brings">
            All of it together: {{ sayGain(brings)
            }}{{
              fit.slot?.startsWith("Set II ") ? " while you hold that set" : ""
            }}<template v-if="cost && both(brings) > 0"
              >. At {{ fmtEx(cost) }} that is
              {{ sayRate(brings, cost, itemEx("Divine Orb")) }}</template
            >.
          </p>
          <eclipse-swap
            v-if="item && fit.usable && !fit.own && fit.slot"
            :slot-name="fit.slot"
            :name="item.info.refName"
            :text="item.rawText"
          />
          <p
            v-if="other"
            class="tnum mt-1 text-gray-300"
            data-test="other-skill"
          >
            For {{ other.skill }}, your other strong skill:
            {{ sayGain({ damage: other.more, survival: null, whole: true }) }}.
          </p>
          <p
            v-for="l in lacks"
            :key="l"
            class="mt-1 text-ember-400"
            data-test="lacks"
          >
            {{ l }} The numbers here count it as if it worked.
          </p>
          <p v-if="foreign" class="mt-1 text-ember-400" data-test="foreign">
            {{ foreign }}
          </p>
          <p v-if="tooHigh" class="mt-1 text-ember-400" data-test="too-high">
            You can wear it from level {{ tooHigh }}.
          </p>
          <damage-lines :key="text" :item="item" :fit="fit" roomy />
          <why-box v-if="scored.length" title="Where the fit score comes from">
            <table class="tnum w-full" data-test="fit-rows">
              <tr v-for="(r, i) in scored" :key="i">
                <td class="text-gray-100">{{ r.text }}</td>
                <td class="text-gray-400">{{ r.note }}</td>
                <td class="whitespace-nowrap text-right text-gray-400">
                  wanted {{ r.weight }} of 5
                </td>
                <td class="text-right">{{ r.points }}</td>
              </tr>
            </table>
            <p class="mt-1 text-gray-400">
              Points are the roll, 0 to 1, times how much your build wants it.
              Change what it wants under Character, Priorities.
            </p>
          </why-box>
          <p class="mt-2 flex flex-wrap items-center gap-2 text-gray-400">
            I wear this as
            <button
              v-for="slot in fit.slots"
              :key="slot"
              class="btn"
              @click="wear(slot)"
            >
              {{ slot }}
            </button>
            <span v-if="saved" class="text-green-400">Saved.</span>
            <button class="btn" data-test="whatif" @click="tryIt">
              Try it with other swaps
            </button>
          </p>
        </section>

        <section v-if="state.rows.length || (state.canSearch && !ssf)">
          <h2 class="flex items-center gap-2">
            <span class="flex-1">{{
              state.rows.length
                ? "Listings like it"
                : state.lookedUpAt
                  ? "Nobody has one like it up"
                  : "No listings loaded"
            }}</span>
            <button
              class="btn"
              :disabled="state.busy"
              @click="emit('act', { do: 'search' })"
            >
              {{
                state.rows.length || state.lookedUpAt ? "Refresh" : "Look up"
              }}
            </button>
          </h2>
          <p v-if="state.basis.length" class="mb-1 text-gray-400">
            Compared on {{ state.basis.join(", ") }}.
          </p>
          <p v-if="state.total24 != null" class="tnum mb-1 text-gray-400">
            {{ state.total24.toLocaleString("en-US") }} put up in the past
            {{ wide?.wide === "week" ? "week" : "24 hours" }}. These are the
            cheapest.
          </p>
          <why-box
            v-if="state.versus && !wide"
            title="Side by side with yours"
            :open="!state.rows.some((r) => (r.like ?? 0) >= 0.75)"
            data-test="side-by-side"
          >
            <versus-table :versus="state.versus" />
          </why-box>
          <table class="tnum w-full">
            <tr v-if="state.rows.some((r) => r.like != null)">
              <th>Asks</th>
              <th>Like yours</th>
              <th>Seller</th>
              <th class="text-right">Listed</th>
            </tr>
            <tr
              v-for="(r, i) in state.rows"
              :key="i"
              :class="{ 'text-ember-400': r.mine, 'opacity-50': r.old }"
            >
              <td class="whitespace-nowrap">
                {{ r.price }}
                <span class="text-gray-500">{{ r.same }}</span>
              </td>
              <td
                v-if="state.rows.some((x) => x.like != null)"
                class="whitespace-nowrap"
                :class="r.better ? 'text-green-400' : 'text-gray-300'"
              >
                {{
                  r.like == null
                    ? ""
                    : r.better
                      ? "as good or better"
                      : `${Math.round(r.like * 100)}%`
                }}
              </td>
              <td class="max-w-0 truncate text-gray-500" style="width: 30%">
                {{ r.mine ? "Yours" : r.seller }}
              </td>
              <td class="whitespace-nowrap text-right text-gray-400">
                {{ r.age }}
              </td>
            </tr>
          </table>
        </section>
      </div>

      <div>
        <forge-unique :item="item" :fit="fit" />
        <section v-if="canCraft">
          <h2>Crafting</h2>
          <p v-if="tooWeak" class="mb-1 text-gray-100" data-test="craft-weak">
            {{ tooWeak }} Craft on it only once you have that, or to sell it.
          </p>
          <craft-card
            v-if="fit.usable"
            :item="item"
            :fit="fit"
            :worth="deal?.list ?? null"
            roomy
          />
          <vaal-orb :item="item" :fit="fit" />
          <corrupt-next :item="item" :fit="fit" />
          <forge-next :item="item" :fit="fit" />
          <craft-sale
            v-if="!ssf"
            :item="item"
            :worth="deal?.list ?? null"
            :slope="deal?.slope"
          />
          <jewel-next v-if="nextJewel" :item="item" />
          <p v-else-if="!anyCraft" class="text-gray-400">{{ noCraft }}</p>
          <button
            v-else-if="!room?.locked"
            class="btn mt-2"
            title="Keeps count of the orbs and what came of it"
            @click="logCraft"
          >
            Log a craft on this
          </button>
          <jewel-sure v-if="nextJewel" :item="item" />
          <jewel-vaal v-if="isPlainJewel(item)" :item="item" />
        </section>
      </div>
    </div>
  </div>

  <div v-if="state" :class="$style.columns" class="px-6 pb-6">
    <section v-if="state.checked.length" data-test="recent">
      <h2 class="flex items-center gap-2">
        <span class="flex-1"
          >Recent checks
          <span class="tnum text-gray-500">{{ state.total }}</span></span
        >
        <button class="btn" @click="emit('act', { do: 'clear' })">Clear</button>
      </h2>
      <button
        v-for="c in state.checked"
        :key="c.key"
        :class="[$style.pick, { [$style.current]: c.current }]"
        @click="emit('act', { do: 'pick', key: c.key })"
      >
        <span class="min-w-0 flex-1 truncate"
          >{{ c.name }}
          <span class="block truncate text-gray-500">{{ c.mods }}</span></span
        >
        <span class="text-gray-400">{{ c.call }}</span>
        <span class="tnum w-24 text-right text-gray-100">{{ c.price }}</span>
      </button>
    </section>
    <section v-if="state.selling.length" data-test="selling">
      <h2>On sale</h2>
      <p v-if="nameless" class="mb-1 text-ember-400" data-test="nameless">
        {{ sayNameless(nameless) }}
      </p>
      <div
        v-for="s in state.selling"
        :key="s.key"
        class="flex items-center gap-3 border-t border-gray-700 py-1"
      >
        <span class="min-w-0 flex-1">
          <span class="block truncate text-gray-100">{{ s.name }}</span>
          <span
            v-if="s.bare || s.mods"
            class="block truncate leading-tight text-gray-400"
            :title="s.mods"
            >{{
              s.bare ? `No name saved, first seen ${s.since}` : s.mods
            }}</span
          >
          <span
            class="block leading-tight"
            :class="s.act ? 'text-ember-400' : 'text-gray-500'"
            >{{ s.advice || `Listed for ${s.age}` }}</span
          >
        </span>
        <span class="tnum text-gray-100">{{ s.price }}</span>
        <button class="btn" @click="emit('act', { do: 'sold', key: s.key })">
          Sold
        </button>
      </div>
    </section>
  </div>
  <footer :class="$style.foot">
    <label
      ><input v-model="cfg.followChecks" type="checkbox" /> Turn to this page on
      every check</label
    >
    <label
      ><input v-model="cfg.overGame" type="checkbox" /> Show the small tag in
      the game</label
    >
    <label
      ><input v-model="cfg.tagsAreMine" type="checkbox" /> Items with a price
      tag are mine</label
    >
    <button class="btn" @click="cfg.glance = false">
      Back to the full card in the game
    </button>
    <span v-if="state?.rates" class="tnum text-gray-500">{{
      state.rates
    }}</span>
  </footer>
</template>

<script setup lang="ts">
import EclipseSwap from "../gloam/EclipseSwap.vue";
import { computed, onMounted, reactive, shallowRef, watch } from "vue";
import { loadLevels } from "../gloam/gem-levels";
import type { PanelAction, PanelState } from "@ipc/panel";
import { ItemCategory, ItemRarity, parseClipboard } from "@/parser";
import { AppConfig, saveConfig } from "../Config";
import type { PriceCheckWidget } from "../overlay/interfaces";
import {
  evaluateFit,
  nameOf,
  titleOf,
  scoreMods,
  slotWords,
  wornFrom,
} from "../gloam/build";
import {
  attributesOf,
  engine,
  gemGains,
  lacksWith,
  meOf,
  otherGain,
} from "../gloam/full-damage";
import { ownName, sayForeign, sayLack } from "../gloam/lacks";
import { both, gainOf, sayGain, sayRate } from "../gloam/gains";
import { keptUp } from "../gloam/gear-read";
import { isTablet, isWaystone } from "../gloam/maps";
import WaystoneFit from "../gloam/WaystoneFit.vue";
import TabletFit from "../gloam/TabletFit.vue";
import { emptySockets, isPlainJewel, jewelFit } from "../gloam/jewel-gains";
import ItemArt from "../ui/ItemArt.vue";
import { toneOf } from "../ui/art";
import { go } from "../gloam/nav";
import { modWorth, sayWorth } from "../gloam/mod-worth";
import { withNote } from "../gloam/pob";
import { sayHours } from "../gloam/goals";
import { tagFromNote } from "../gloam/reprice";
import { useWhatIf } from "../gloam/use-whatif";
import { sayNameless } from "../gloam/sales";
import { startCraft } from "../gloam/use-craft-log";
import { useGoals } from "../gloam/use-goals";
import CraftCard from "../gloam/CraftCard.vue";
import CraftSale from "../gloam/CraftSale.vue";
import VaalOrb from "../gloam/VaalOrb.vue";
import DamageLines from "../gloam/DamageLines.vue";
import {
  growsWith,
  lowRolls,
  modRows,
  rollLine,
  spots,
  versusWorn,
} from "../gloam/sheet";
import { useCraft } from "../gloam/use-craft";
import { fitRows, whyCall, whyPrice, WORDS } from "../gloam/why";
import { classNow } from "../gloam/profiles";
import { styleOf } from "../gloam/style";
import WhyBox from "../gloam/WhyBox.vue";
import VersusTable from "../gloam/VersusTable.vue";
import WrongPrice from "../gloam/WrongPrice.vue";
import AugmentFit from "../gloam/AugmentFit.vue";
import MasterworkFit from "../gloam/MasterworkFit.vue";
import MaterialFit from "../gloam/MaterialFit.vue";
import GemOrbFit from "../gloam/GemOrbFit.vue";
import OrbFit from "../gloam/OrbFit.vue";
import OreFit from "../gloam/OreFit.vue";
import FluxFit from "../gloam/FluxFit.vue";
import SupportFit from "../gloam/SupportFit.vue";
import CoinBox from "../gloam/CoinBox.vue";
import { whitePitch } from "../gloam/bases";
import { beltFacts, sayBelt } from "../gloam/belt";
import { gemBuys } from "../gloam/gems";
import { sayKeyOrGem } from "../gloam/keys-gems";
import { sayOmen, sayThing } from "../gloam/omens";
import { loadSays } from "../gloam/says";
import { bossBehind } from "../gloam/bosses";
import { sayUnidentified } from "../gloam/unidentified";
import JewelLines from "../gloam/JewelLines.vue";
import JewelNext from "../gloam/JewelNext.vue";
import JewelSure from "../gloam/JewelSure.vue";
import JewelVaal from "../gloam/JewelVaal.vue";
import CorruptNext from "../gloam/CorruptNext.vue";
import ForgeNext from "../gloam/ForgeNext.vue";
import ForgeUnique from "../gloam/ForgeUnique.vue";
import KeyBox from "../gloam/KeyBox.vue";
import { sayCombine } from "../gloam/combine";
import { useNeeds } from "../gloam/use-needs";
import { useCombos } from "../gloam/use-combos";
import { useTree } from "../gloam/use-tree";
import MyPrice from "../gloam/MyPrice.vue";
import { ownTarget } from "../gloam/own";
import { num, useMoney } from "../gloam/useMoney";

const props = defineProps<{ state?: PanelState }>();
const { partOf } = useCombos();
const { needOf, say: sayNeed } = useNeeds();
const emit = defineEmits<(e: "act", what: PanelAction) => void>();

const TRUST = {
  good: { text: "Good", color: "text-green-400" },
  fair: { text: "Fair", color: "text-gray-100" },
  thin: { text: "Low", color: "text-red-400" },
};
const RATE = {
  good: "text-green-400",
  average: "text-gray-300",
  bad: "text-red-400",
};

const { fmtEx, listTag, itemEx, uniqueEx, toEx } = useMoney();
const { craftFor, saleFor } = useCraft();
const cfg = computed(() => AppConfig().gloam);
const startKey = computed(() => {
  const w = AppConfig<PriceCheckWidget>("price-check")!;
  return `${w.hotkeyHold} + ${w.hotkey === "Equal" ? "=" : w.hotkey}`;
});

const text = computed(() => props.state?.item?.text ?? "");
const item = computed(() => {
  const parsed = text.value ? parseClipboard(text.value) : null;
  return parsed?.isOk() ? parsed.value : null;
});
function logCraft() {
  startCraft({
    name: titleOf(item.value!),
    start: Math.round((dear.value ?? 0) * 10) / 10,
  });
  go({ tab: "character", view: "craft" });
}
const { tryOn } = useWhatIf();
function tryIt() {
  const ex = dear.value;
  tryOn(text.value, ex ?? null, ex ? fmtEx(ex) : "");
  go({ tab: "character", view: "whatif" });
}
const deal = computed(() => props.state?.deal ?? null);
/** what the exchange trades has one price for all of its kind */
const coinName = computed(() =>
  deal.value && !deal.value.listed && item.value?.rarity !== ItemRarity.Unique
    ? item.value!.info.refName
    : "",
);
const ownable = computed(() =>
  item.value ? ownTarget(item.value, props.state?.item?.name ?? "") : null,
);
/** nothing close was up, so the differences matter most */
const wide = computed(() =>
  props.state?.versus?.wide ? props.state.versus : null,
);
const nameless = computed(
  () => props.state?.selling.filter((s) => s.bare).length ?? 0,
);
const about = computed(() =>
  [
    // unidentified, its base already stands as its name
    (item.value?.rarity === ItemRarity.Rare ||
      item.value?.rarity === ItemRarity.Magic) &&
    !item.value.isUnidentified
      ? props.state?.item?.name
      : props.state?.item?.base,
    item.value?.itemLevel && `item level ${item.value.itemLevel}`,
    item.value?.isCorrupted && "corrupted",
  ]
    .filter(Boolean)
    .join(", "),
);

const fit = computed(() => item.value && evaluateFit(item.value, cfg.value));
const grows = computed(() =>
  item.value && fit.value
    ? growsWith(item.value, cfg.value, fit.value.slot)
    : [],
);
const tree = useTree();
watch(
  () => item.value && isPlainJewel(item.value),
  (yes) => {
    if (yes) void tree.open();
  },
  { immediate: true },
);
const jewel = computed(() =>
  item.value && isPlainJewel(item.value)
    ? jewelFit(cfg.value, item.value, emptySockets(cfg.value, tree.data.value))
    : undefined,
);
/** what it does for you next to what you wear there */
onMounted(loadLevels);
/** a base can do a lot for one of your skills and little for the other */
const TELLS = 0.05;
const other = computed(() => {
  const f = fit.value;
  if (!item.value || !f?.slot || !f.whole || f.own) return undefined;
  const o = otherGain(cfg.value, f.slot, item.value.rawText);
  return o && Math.abs(o.more - (f.damage ?? 0)) >= TELLS ? o : undefined;
});
const brings = computed(() => {
  const f = fit.value;
  if (!item.value || !f?.usable || !f.wornName || !f.slot) return null;
  return gainOf(
    meOf(cfg.value),
    f.slot,
    scoreMods(item.value),
    f.damage,
    item.value.rawText,
  );
});
loadSays().catch((e) => console.warn("No words on what things do", e));
const gemsWanted = computed(() =>
  coinName.value?.startsWith("Uncut Support Gem")
    ? gemBuys(cfg.value, itemEx, gemGains(cfg.value))
    : [],
);
/** what a flask, charm, uncut gem or trial key is good for */
const goodFor = computed(() => {
  const at = cfg.value.character?.level || cfg.value.level;
  const i = item.value;
  const unid = i && sayUnidentified(i, uniqueEx, fmtEx);
  if (unid) return unid;
  if (!i || at <= 1 || (coinName.value && needOf(coinName.value))) return "";
  const price = (name: string) => {
    const ex = itemEx(name);
    return ex ? fmtEx(ex) : "";
  };
  return (
    sayBelt(i, cfg.value, at) ||
    sayKeyOrGem(
      i,
      cfg.value,
      at,
      price,
      gemsWanted.value,
      gemGains(cfg.value),
    ) ||
    sayOmen(i.info.refName, cfg.value, itemEx(i.info.refName), fmtEx) ||
    // a way in to a boss, or a part of something, says so further down
    (bossBehind(i.info.refName) || partOf(i.info.refName)
      ? ""
      : sayThing(i.info.refName, cfg.value, itemEx(i.info.refName), fmtEx))
  );
});
/** you need it yourself, so when to sell it is no question */
const forYou = computed(
  () =>
    /^Keep (it|them) for yourself/.test(goodFor.value) ||
    (!!coinName.value &&
      needOf(coinName.value) >= (item.value?.stackSize?.value ?? 1)),
);
const belt = computed(() => {
  const stats = meOf(cfg.value).stats;
  return item.value
    ? beltFacts(item.value, { Life: stats?.Life, Mana: stats?.Mana })
    : [];
});
/** the level it asks for, when you aren't there yet */
const tooHigh = computed(() => {
  const asks = item.value?.requires?.level ?? 0;
  const mine = Math.max(cfg.value.level, cfg.value.character?.level ?? 0);
  return fit.value?.usable && mine > 1 && asks > mine ? asks : null;
});
/** attributes it would leave you short of */
const lacks = computed(() => {
  const f = fit.value;
  if (!item.value || !f?.usable || f.own || !f.slot) return [];
  const { rawText } = item.value;
  return (lacksWith(cfg.value, f.slot, rawText) ?? []).map((l) =>
    sayLack(l, ownName(rawText)),
  );
});
const tooWeak = computed(
  () => lacks.value.find((l) => l.startsWith("You can't use")) ?? "",
);
/** the same as a guess by your class, while your attributes aren't known */
const foreign = computed(() => {
  const f = fit.value;
  if (!f?.usable || f.own || attributesOf(cfg.value)) return "";
  return sayForeign(item.value?.requires, classNow(cfg.value));
});
const dear = computed(() => (deal.value?.listed ? deal.value.list : null));
/** what it costs you: what the seller asks, or else what it goes for */
const cost = computed(() =>
  props.state?.pasted
    ? (tagFromNote(item.value?.note, toEx)?.ex ?? dear.value)
    : dear.value,
);
const rows = computed(() =>
  item.value && fit.value ? modRows(item.value, cfg.value, fit.value) : [],
);
/** what each mod does on this very piece, for your whole build */
const worth = computed(() => {
  const f = fit.value;
  return item.value && f?.usable && f.slot && !isPlainJewel(item.value)
    ? modWorth(cfg.value, { slot: f.slot, text: item.value.rawText })
    : null;
});
/** "more Darkness to spend" needs a verb of its own */
const helpsYou = (s: string) =>
  /^(more|one more) /.test(s) ? `gives ${s}` : s;
const says = computed(() =>
  rows.value.map((m) => worth.value && sayWorth(worth.value, m.text)),
);
/** a waystone shows these once more, added up, at its top */
const IN_SUMMARY =
  /^\d+% more (Waystones found|Pack size|Rarity of Items|Magic and Rare)|^(Rare )?Monsters have \d+% more (Effectiveness|chance of)/;
const strange = computed(() =>
  (item.value?.unknownModifiers ?? []).flatMap((m) =>
    m.type === "explicit" && !IN_SUMMARY.test(m.text) ? m.text : [],
  ),
);
const rated = computed(() => rows.value.some((m) => m.sell));
const room = computed(() => item.value && spots(item.value));
const roomLine = computed(() => {
  const r = room.value!;
  const say = (n: number, what: string) => `${n} ${what}${n === 1 ? "" : "es"}`;
  if (r.locked) return "It can't be changed any more.";
  return r.prefixes + r.suffixes
    ? `Room for ${[r.prefixes && say(r.prefixes, "prefix"), r.suffixes && say(r.suffixes, "suffix")].filter(Boolean).join(" and ")}.`
    : item.value?.rarity === ItemRarity.Magic && !belt.value.length
      ? "Full for a magic item. As a rare it can hold more."
      : "No room for more mods.";
});
const low = computed(() => lowRolls(rows.value));
const divine = computed(() => itemEx("Divine Orb"));
const ssf = computed(() => styleOf(cfg.value).ssf);
const changes = computed(() =>
  item.value && fit.value ? versusWorn(item.value, cfg.value, fit.value) : [],
);

const gear = computed(
  () =>
    item.value?.rarity === ItemRarity.Rare ||
    item.value?.rarity === ItemRarity.Magic,
);
const NO_CRAFT = new Set<ItemCategory | undefined>([
  ItemCategory.Flask,
  ItemCategory.Charm,
  ItemCategory.Waystone,
  ItemCategory.Map,
  ItemCategory.Relic,
  ItemCategory.Tablet,
]);
const canCraft = computed(
  () =>
    // what these do for you is said above
    !NO_CRAFT.has(item.value?.category) &&
    (gear.value || item.value?.rarity === ItemRarity.Normal) &&
    item.value?.itemLevel &&
    !item.value.isUnidentified &&
    !item.value.stackSize,
);
const anyCraft = computed(() => {
  const worth = deal.value?.list ?? null;
  return (
    craftFor(item.value!, fit.value!, worth) != null ||
    saleFor(item.value!, worth, deal.value?.slope) != null
  );
});
const nextJewel = computed(
  () =>
    item.value != null &&
    isPlainJewel(item.value) &&
    !item.value.isCorrupted &&
    !item.value.isMirrored,
);
const noCraft = computed(() =>
  room.value?.locked
    ? item.value?.isCorrupted
      ? "Ordinary orbs don't work on it any more."
      : "It can't be changed any more."
    : // a magic one can still be made rare, which only charms and flasks can't
      room.value &&
        !(room.value.prefixes + room.value.suffixes) &&
        (item.value?.rarity !== ItemRarity.Magic || !rated.value)
      ? "It is full, so there is nothing to add."
      : item.value && whitePitch(item.value)
        ? "Sell it as it is. Who buys it wants to do the crafting."
        : "Leave it. Too little on it that a buyer or your build wants.",
);

const callReason = computed(() =>
  fit.value && props.state?.label
    ? whyCall(
        props.state.label,
        fit.value,
        deal.value,
        cfg.value.minSellEx,
        fmtEx,
      )
    : "",
);
const priceReason = computed(() =>
  deal.value ? whyPrice(deal.value, props.state!, fmtEx) : [],
);
const scored = computed(() =>
  item.value && fit.value?.usable
    ? fitRows(item.value, cfg.value, fit.value)
    : [],
);

// ---- somebody else's, and worth having: something to save for
const { add, has, hoursFor } = useGoals();
const target = computed(() => {
  const i = item.value;
  if (!i || cfg.value.goals == null) return null;
  const tag = tagFromNote(i.note, toEx);
  if (tag && cfg.value.tagsAreMine && props.state?.rows.some((r) => r.mine))
    return null;
  const listed = deal.value?.listed;
  const ex = tag?.ex ?? (listed ? deal.value!.list : deal.value?.mid);
  const wanted =
    tag ||
    i.rarity === ItemRarity.Unique ||
    fit.value?.upgrade ||
    (deal.value && !listed);
  if (!ex || !wanted) return null;
  const name =
    i.rarity === ItemRarity.Rare
      ? nameOf(i)
      : i.rarity === ItemRarity.Magic
        ? titleOf(i)
        : props.state!.item!.name;
  return { name, ex, live: !tag && !listed && itemEx(name) ? name : undefined };
});
const away = computed(() => {
  if (!target.value) return "";
  const s = hoursFor(target.value.ex);
  if (s.left <= 0) return "You have the money for it.";
  return s.hours ? `${fmtEx(s.left)} away, ${sayHours(s.hours)}.` : "";
});
function saveUp() {
  const { name, ex, live } = target.value!;
  add({
    name,
    about: "",
    ex,
    live,
    art: item.value!.info.refName,
    rarity: item.value!.rarity,
  });
  go({ tab: "character", view: "goal" });
}

// ---- pasted from the trade site: what the seller wants for it
const ask = reactive({ amount: "" as number | "", coin: "exalted" });
watch(
  item,
  (i) => {
    const m = /^~(?:b\/o|price) ([\d.]+) (exalted|chaos|divine)$/.exec(
      i?.note?.trim() ?? "",
    );
    ask.amount = m ? Number(m[1]) : "";
    if (m) ask.coin = m[2];
  },
  { immediate: true },
);
function askedFor() {
  if (!item.value || !ask.amount) return;
  emit("act", {
    do: "paste",
    text: withNote(text.value, `~b/o ${ask.amount} ${ask.coin}`),
  });
}

/** a piece you wear, crafted on since; the gain stays once it is taken over */
const kept = computed(() => item.value && keptUp(item.value, cfg.value));
const brought = shallowRef("");
watch(text, () => {
  brought.value = "";
});
watch(
  kept,
  (k) => {
    if (k) brought.value = sayGain(k.gain);
  },
  { immediate: true },
);
function keepUp() {
  if (!kept.value) return;
  const { worn, res } = kept.value;
  cfg.value.worn = worn;
  cfg.value.res = res;
  saveConfig();
}

const saved = shallowRef(false);
watch(text, () => {
  saved.value = false;
});
function wear(slot: string) {
  cfg.value.worn = [
    ...cfg.value.worn.filter((w) => w.slot !== slot),
    wornFrom(item.value!, slot),
  ];
  saveConfig();
  saved.value = true;
}
</script>

<style lang="postcss" module>
.field {
  @apply rounded border border-gray-700 bg-gray-900 px-2 py-1 leading-none text-gray-200;
}
.sheet {
  @apply p-6 pb-2;

  th {
    @apply pb-1 pr-4 text-left font-normal text-gray-500;
  }
  td {
    @apply py-1 pr-4 align-middle;
  }
  tr + tr td,
  tbody tr td {
    @apply border-t border-gray-700;
  }
}
.sheet h2,
.columns h2 {
  font-family: Metamorphous, AlegreyaSC, serif;
  @apply mb-1 text-base text-gray-100;
}
.head {
  --tone: theme("colors.ember.500");
  --line: var(--r-normal);
  @apply -mx-6 -mt-6 mb-3 flex flex-wrap items-center gap-x-5 gap-y-3 px-6 py-5;
  border-bottom: 1px solid;
  border-image: linear-gradient(to right, var(--line), transparent 80%) 1;
  background: radial-gradient(
    ellipse 40rem 100% at 5rem 50%,
    color-mix(in srgb, var(--line) 15%, transparent),
    transparent
  );

  &[data-rarity="magic"] {
    --line: var(--r-magic);
  }
  &[data-rarity="rare"] {
    --line: var(--r-rare);
  }
  &[data-rarity="unique"] {
    --line: var(--r-unique);
  }
  &[data-rarity="coin"] {
    --line: var(--r-coin);
  }
  &[data-rarity="gem"] {
    --line: var(--r-gem);
  }

  &[data-tone="good"] {
    --tone: theme("colors.green.400");
  }
  &[data-tone="low"] {
    --tone: theme("colors.red.400");
  }
  dt {
    @apply text-gray-400;
  }
  dd {
    @apply text-2xl leading-tight;
  }
}
.name {
  color: var(--line);
}
.call {
  color: var(--tone);
}
.columns {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 30rem), 1fr));
  @apply mt-4 gap-x-10;

  section {
    @apply mb-6;
  }
}
.track {
  position: relative;
  width: 5rem;
  height: 0.25rem;
  @apply rounded bg-gray-700;

  i {
    position: absolute;
    top: -0.2rem;
    width: 0.25rem;
    height: 0.65rem;
    margin-left: -0.125rem;
    @apply rounded bg-gray-100;
  }
}
.pick {
  @apply flex w-full items-baseline gap-3 border-t border-gray-700 px-1 py-1 text-left;

  &:hover {
    @apply bg-gray-700;
  }
  &.current {
    @apply text-ember-400;
  }
}
.foot {
  @apply flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-gray-700 px-6 py-3 text-gray-400;

  input {
    accent-color: theme("colors.ember.500");
    vertical-align: -0.1em;
  }
}
</style>
