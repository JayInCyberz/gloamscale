<template>
  <div
    :class="[$style.window, { [$style.inPage]: inPage }]"
    class="font-exo2 text-sm text-gray-200"
  >
    <header
      v-if="!inPage"
      class="gs-bar"
      :class="$style.bar"
      @pointerdown.left="grab"
    >
      <wordmark class="flex-1 text-base" />
      <span
        v-if="state?.checkMode"
        class="h-2 w-2 rounded-full bg-ember-500"
        title="Check mode is on"
      />
      <label
        class="flex items-center gap-2"
        title="Transparency"
        @pointerdown.stop
      >
        <i class="fas fa-adjust text-gray-500" />
        <input
          v-model.number="opacity"
          type="range"
          min="0.3"
          max="1"
          step="0.05"
          aria-label="Transparency"
          @input="send({ type: 'opacity', value: opacity })"
        />
      </label>
      <button
        :class="{ [$style.on]: onTop }"
        :title="
          onTop ? 'Stays above other windows' : 'Can go behind other windows'
        "
        @pointerdown.stop
        @click="send({ type: 'on-top', on: !onTop })"
      >
        <i class="fas fa-thumbtack" />
      </button>
      <button title="Close" @pointerdown.stop @click="send({ type: 'close' })">
        <i class="fas fa-times" />
      </button>
    </header>

    <main
      v-if="!state || (!state.item && !state.unreadable)"
      :class="$style.body"
    >
      <div class="p-4">
        <p class="text-base text-gray-100">Check an item in the game.</p>
        <p class="mt-1 text-gray-400">
          Its price, stats and listings show up here and stay until the next
          one.
        </p>
      </div>
    </main>
    <main v-else :class="$style.body">
      <p v-if="!state.item" class="p-3 text-gray-300">
        {{
          state.unknown
            ? `The app doesn't know ${state.unknown}. Most likely a patch added it.`
            : "Can't read this item."
        }}
      </p>
      <section v-else :class="$style.item" :data-tone="state.tone">
        <div class="flex items-center gap-3">
          <item-art
            :icon="state.item.icon"
            :category="state.item.category"
            :rarity="state.item.rarity"
            :size="3.5"
          />
          <p class="min-w-0 flex-1 text-base leading-tight text-gray-100">
            {{ state.item.name }}
            <span v-if="state.item.base" class="block text-sm text-gray-500">{{
              state.item.base
            }}</span>
          </p>
        </div>
        <p v-if="state.label" :class="$style.call" class="mt-1">
          {{ state.label }}
        </p>
        <p v-if="state.why" class="leading-tight text-gray-300">
          {{ state.why }}
        </p>
        <p class="tnum mt-2 text-3xl leading-none text-gray-100">
          <template v-if="state.price">{{ state.price }}</template>
          <span v-else-if="state.busy" class="text-xl text-gray-400"
            ><i class="fas fa-circle-notch fa-spin mr-1 text-base" />Looking
            up</span
          >
          <span v-else class="text-xl text-gray-500">No price yet</span>
        </p>
        <p class="tnum mt-1 leading-tight text-gray-400">
          {{ [state.range, state.quick].filter(Boolean).join(". ") }}
        </p>
        <p v-if="state.trend" class="tnum leading-tight text-gray-300">
          {{ state.trend }}
        </p>
        <p v-if="state.craft" class="tnum mt-2 leading-tight text-gray-300">
          <span class="text-gray-500">Craft on it?</span> {{ state.craft }}
        </p>
        <p v-if="state.error" class="text-red-400">{{ state.error }}</p>
        <p v-if="state.item.res.length" class="tnum mt-2 flex flex-wrap gap-3">
          <span v-for="r in state.item.res" :key="r.el"
            >{{ r.el }}
            <b :class="r.gain > 0 ? 'text-green-400' : 'text-red-400'"
              >{{ r.gain > 0 ? "+" : "−" }}{{ Math.abs(r.gain) }}%</b
            >
            <span class="text-gray-500"> to {{ r.after }}%</span></span
          >
        </p>
        <ul v-if="state.item.stats.length" class="mt-2">
          <li
            v-for="(m, i) in state.item.stats"
            :key="i"
            class="flex gap-2 leading-snug"
            :class="m.strong ? 'text-gray-100' : 'text-gray-500'"
          >
            <span class="min-w-0 flex-1">{{ m.text }}</span>
            <span v-if="m.tier" class="tnum">T{{ m.tier }}</span>
          </li>
        </ul>
      </section>

      <section v-if="state.item && (state.rows.length || state.canSearch)">
        <div class="flex items-center gap-2 px-3 pb-1 pt-3">
          <h2 class="flex-1 text-gray-400">
            {{
              state.rows.length
                ? "Listings like it"
                : state.lookedUpAt
                  ? "Nobody has one like it up"
                  : "No listings loaded"
            }}
            <span v-if="state.lookedUpAt" class="text-gray-500">{{
              ago(state.lookedUpAt)
            }}</span>
          </h2>
          <button
            class="btn"
            :disabled="state.busy"
            @click="act({ do: 'search' })"
          >
            {{ state.rows.length ? "Refresh" : "Look up" }}
          </button>
        </div>
        <table class="tnum w-full">
          <tr
            v-for="(r, i) in state.rows"
            :key="i"
            :class="[$style.row, { 'text-ember-400': r.mine }]"
          >
            <td class="whitespace-nowrap pl-3">
              {{ r.price }}
              <span v-if="r.same" class="text-gray-500">{{ r.same }}</span>
            </td>
            <td class="max-w-0 truncate text-gray-500" style="width: 40%">
              {{ r.mine ? "Yours" : r.seller }}
            </td>
            <td class="whitespace-nowrap pr-3 text-right text-gray-400">
              {{ r.age }}
            </td>
          </tr>
        </table>
      </section>

      <section v-if="state.selling.length" data-test="selling">
        <h2 class="px-3 pb-1 pt-3 text-gray-400">On sale</h2>
        <div v-for="s in state.selling" :key="s.key" :class="$style.sale">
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
          <button class="btn" @click="act({ do: 'sold', key: s.key })">
            Sold
          </button>
        </div>
      </section>

      <section v-if="state.checked.length">
        <div class="flex items-center gap-2 px-3 pb-1 pt-3">
          <h2 class="flex-1 text-gray-400">
            Checked
            <span class="tnum text-gray-300">{{ state.total }}</span>
          </h2>
          <button class="btn" @click="act({ do: 'clear' })">Clear</button>
        </div>
        <button
          v-for="c in state.checked"
          :key="c.key"
          :class="[$style.pick, { [$style.current]: c.current }]"
          @click="act({ do: 'pick', key: c.key })"
        >
          <span class="min-w-0 flex-1 truncate">{{ c.name }}</span>
          <span class="text-gray-400">{{ c.call }}</span>
          <span class="tnum w-20 text-right text-gray-100">{{ c.price }}</span>
        </button>
      </section>
    </main>

    <section v-if="state?.next.length" :class="$style.next">
      <h2 class="text-gray-400">Next on your passive tree</h2>
      <div v-for="(n, i) in state.next" :key="n.key" class="mt-1">
        <p class="flex items-baseline gap-2">
          <span class="min-w-0 flex-1 truncate text-gray-100">{{
            n.name
          }}</span>
          <span class="tnum text-gray-400">{{ n.points }}</span>
          <button
            v-if="i === 0"
            class="btn"
            @click="act({ do: 'took', key: n.key })"
          >
            Took it
          </button>
        </p>
        <template v-if="i === 0">
          <p
            v-for="line in n.about"
            :key="line"
            class="leading-snug text-gray-300"
          >
            {{ line }}
          </p>
        </template>
      </div>
    </section>

    <footer v-if="state" :class="$style.foot">
      <label>
        <input
          type="checkbox"
          :checked="state.mine"
          @change="act({ do: 'mine', on: !state.mine })"
        />
        Items with a price tag are mine
      </label>
      <label>
        <input
          type="checkbox"
          :checked="state.overGame"
          @change="act({ do: 'over-game', on: !state.overGame })"
        />
        Also show prices over the game
      </label>
      <p v-if="state.rates && !inPage" class="tnum text-gray-500">
        {{ state.rates }}
      </p>
    </footer>
    <i
      v-if="!inPage"
      :class="$style.corner"
      class="fas fa-grip-lines"
      title="Resize"
      @pointerdown.left="send({ type: 'resize' })"
    />
  </div>
</template>

<script setup lang="ts">
import { onUnmounted, shallowRef } from "vue";
import Sockette from "sockette";
import "../app.css";
import { applyTheme } from "../gloam/themes";
import Wordmark from "../ui/Wordmark.vue";
import ItemArt from "../ui/ItemArt.vue";
import type {
  PanelAction,
  PanelCommand,
  PanelMessage,
  PanelState,
} from "@ipc/panel";

const { inPage } = defineProps<{ inPage?: boolean }>();

const state = shallowRef<PanelState>();
const opacity = shallowRef(1);
const onTop = shallowRef(true);

const connect = (query = "") =>
  new Sockette(`ws://${window.location.host}/panel-events${query}`, {
    onmessage: (e) => {
      const msg = JSON.parse(e.data as string) as PanelMessage;
      if (msg.type === "state") {
        state.value = msg.state;
        if (!inPage) applyTheme(msg.state.theme);
      } else {
        opacity.value = msg.opacity;
        onTop.value = msg.onTop;
      }
    },
  });
let socket: Sockette | null = null;
if (inPage) {
  // Only a page you can see counts as showing prices. With the tab in the
  // background or closed they go back over the game.
  const follow = () => {
    const seen = document.visibilityState === "visible";
    if (seen && !socket) {
      socket = connect("?browser");
    } else if (!seen && socket) {
      socket.close();
      socket = null;
    }
  };
  follow();
  document.addEventListener("visibilitychange", follow);
  onUnmounted(() => {
    document.removeEventListener("visibilitychange", follow);
    socket?.close();
    socket = null;
  });
} else {
  socket = connect();
}
const send = (cmd: PanelCommand) => socket?.send(JSON.stringify(cmd));
const act = (a: PanelAction) => send({ type: "act", act: a });
const grab = () => send({ type: "drag" });
if (!inPage) {
  window.addEventListener("pointerup", () => send({ type: "drop" }));
}

const now = shallowRef(Date.now());
const tick = setInterval(() => {
  now.value = Date.now();
}, 10_000);
onUnmounted(() => clearInterval(tick));
function ago(at: number) {
  const min = Math.floor((now.value - at) / 6e4);
  return min < 1 ? "just now" : `${min} min ago`;
}
</script>

<style lang="postcss" module>
.window {
  @apply flex h-screen select-none flex-col overflow-hidden border border-gray-700 bg-gray-800;
}
.inPage {
  height: auto;
  user-select: text;
  @apply border-0;
}
.bar {
  cursor: move;
  touch-action: none;
  @apply flex items-center gap-3 pl-3;

  input {
    width: 4.5rem;
    accent-color: theme("colors.ember.500");
  }
  button {
    @apply px-2 py-2.5 leading-none text-gray-500;
    &:hover {
      @apply bg-gray-700 text-gray-100;
    }
    &.on {
      @apply text-ember-500;
    }
  }
}
.body {
  @apply min-h-0 flex-1 overflow-y-auto pb-2;
}
.item {
  --tone: theme("colors.ember.500");
  border-left: 3px solid var(--tone);
  @apply bg-gray-900 px-3 py-2;

  &[data-tone="good"] {
    --tone: theme("colors.green.400");
  }
  &[data-tone="low"] {
    --tone: theme("colors.red.400");
  }
}
.call {
  color: var(--tone);
  @apply text-lg font-semibold leading-tight;
}
.row td {
  @apply border-t border-gray-700 py-0.5;
}
.pick {
  @apply flex w-full gap-2 border-t border-gray-700 px-3 py-1 text-left;
  &:hover {
    @apply bg-gray-700;
  }
  &.current {
    @apply bg-gray-900;
  }
}
.sale {
  @apply flex items-center gap-2 border-t border-gray-700 px-3 py-1;
}
.next {
  @apply border-t border-gray-700 px-3 py-2;
}
.foot {
  @apply flex flex-col gap-1 border-t border-gray-700 bg-gray-900 px-3 py-2 text-gray-300;
  label {
    @apply flex items-center gap-2;
  }
  input {
    accent-color: theme("colors.ember.500");
  }
}
.corner {
  position: absolute;
  right: 0;
  bottom: 0;
  padding: 0.4rem;
  cursor: nwse-resize;
  transform: rotate(-45deg);
  @apply text-xs text-gray-600;
}
</style>
