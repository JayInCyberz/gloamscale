<template>
  <div class="flex max-w-3xl flex-col gap-6" data-test="phone">
    <div class="flex flex-wrap items-center gap-x-6 gap-y-3">
      <div class="min-w-0 flex-1">
        <h2 class="font-poe-sc text-2xl leading-tight text-gray-100">
          Prices on your phone
        </h2>
        <p class="text-gray-300">
          The item you just checked and what you have on sale, on a phone on the
          same Wi-Fi.
        </p>
      </div>
      <button
        v-if="s"
        :class="s.on ? 'btn' : 'btn-main'"
        :disabled="busy"
        data-test="phone-switch"
        @click="ask({ do: s.on ? 'off' : 'on' })"
      >
        {{ s.on ? "Turn off" : "Turn on" }}
      </button>
    </div>

    <p v-if="failed" class="text-red-400">Gloamscale does not answer.</p>

    <template v-if="s && !s.on">
      <section>
        <h3 class="font-poe-sc text-lg text-gray-100">
          What turning it on does
        </h3>
        <ul :class="$style.facts">
          <li>
            Your PC then answers on your home network, at one address, for this
            one page. Now it answers nobody but this PC.
          </li>
          <li>
            Only a phone you pair with a code sees anything. It can look, not
            change or press anything.
          </li>
          <li>
            It gets the item, prices, your listings and what you checked. No
            account names, sellers, whispers or settings.
          </li>
          <li>
            The connection isn't encrypted, so use it at home and not on public
            Wi-Fi.
          </li>
        </ul>
      </section>
    </template>

    <template v-else-if="s">
      <p v-if="s.error" class="text-red-400" data-test="phone-error">
        {{ ERROR[s.error] }}
      </p>
      <section v-if="s.url">
        <div v-if="s.code" class="flex flex-wrap items-center gap-8">
          <!-- eslint-disable-next-line vue/no-v-html -->
          <div :class="$style.qr" data-test="phone-qr" v-html="qr" />
          <div class="min-w-0 flex-1 basis-64">
            <p class="text-gray-300">
              Point your phone's camera at the square. Or open
              <b class="select-text text-gray-100">{{ s.url }}</b>
              on your phone and type:
            </p>
            <p :class="$style.code" class="tnum" data-test="phone-code">
              {{ s.code.text.slice(0, 3) }} {{ s.code.text.slice(3) }}
            </p>
            <p class="text-gray-400">
              Good for one phone, {{ leftOf(s.code.until) }}.
            </p>
            <button class="btn mt-2" @click="ask({ do: 'stop-pairing' })">
              Cancel
            </button>
          </div>
        </div>
        <template v-else>
          <button
            :class="s.phones.length ? 'btn' : 'btn-main'"
            :disabled="busy"
            data-test="phone-pair"
            @click="ask({ do: 'pair' })"
          >
            {{ s.phones.length ? "Pair another phone" : "Pair a phone" }}
          </button>
          <p v-if="s.phones.length" class="mt-2 text-gray-400">
            A paired phone opens
            <b class="select-text text-gray-100">{{ s.url }}</b>. Bookmark it
            there.
          </p>
        </template>
      </section>

      <section v-if="s.phones.length">
        <h3 class="font-poe-sc text-lg text-gray-100">Paired</h3>
        <ul>
          <li
            v-for="p in s.phones"
            :key="p.id"
            :class="$style.row"
            data-test="phone-row"
          >
            <span class="text-gray-100">{{ p.name }}</span>
            <span
              class="flex-1"
              :class="p.live ? 'text-green-400' : 'text-gray-500'"
              >{{
                p.live
                  ? "looking now"
                  : `paired ${new Date(p.pairedAt).toLocaleDateString()}`
              }}</span
            >
            <button class="btn" @click="ask({ do: 'forget', id: p.id })">
              Remove
            </button>
          </li>
        </ul>
      </section>

      <section>
        <h3 class="font-poe-sc text-lg text-gray-100">
          If your phone can't reach it
        </h3>
        <ul :class="$style.facts">
          <li>
            Windows asks once whether Gloamscale may use your network. Allow it
            for private networks only.
          </li>
          <li>
            Your phone has to be on your own Wi-Fi, not on mobile data or a
            guest network.
          </li>
          <li v-if="s.addresses.length > 1">
            This PC has more than one address. Try another:
            <select
              :value="s.address"
              :class="$style.field"
              data-test="phone-address"
              @change="
                ask({
                  do: 'address',
                  ip: ($event.target as HTMLSelectElement).value,
                })
              "
            >
              <option v-for="a in s.addresses" :key="a.ip" :value="a.ip">
                {{ a.ip }}, {{ a.name }}
              </option>
            </select>
          </li>
        </ul>
      </section>
      <p class="text-gray-500">
        It stays on until you turn it off, also after a restart. While a phone
        is looking, your price key works as it does with this page open.
      </p>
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
} from "vue";
import qrcode from "qrcode-generator";
import type { PhoneAsk, PhoneStatus } from "@ipc/phone";

const ERROR: Record<Exclude<PhoneStatus["error"], "">, string> = {
  "no-network":
    "This PC isn't on a home network right now. It tries again by itself.",
  "port-taken":
    "Another program uses port 47818. Close it, then turn this off and on.",
  "failed": "It could not start on your network. Turn it off and on again.",
};

const s = shallowRef<PhoneStatus>();
const failed = shallowRef(false);
const busy = shallowRef(false);
const now = shallowRef(Date.now());

async function ask(what?: PhoneAsk) {
  if (what) busy.value = true;
  try {
    const res = await fetch(
      "/phone",
      what && {
        method: "POST",
        headers: { "x-gloamscale": "1" },
        body: JSON.stringify(what),
      },
    );
    if (!res.ok) throw new Error(String(res.status));
    now.value = Date.now();
    s.value = (await res.json()) as PhoneStatus;
    failed.value = false;
  } catch {
    failed.value = true;
  } finally {
    if (what) busy.value = false;
  }
}

/** black on white, or cameras don't see it */
const qr = computed(() => {
  if (!s.value?.code) return "";
  const q = qrcode(0, "M");
  q.addData(`${s.value.url}#${s.value.code.text}`);
  q.make();
  return q.createSvgTag({ cellSize: 6, margin: 24, scalable: true });
});
const leftOf = (until: number) => {
  const min = Math.floor((until - now.value) / 6e4 + 0.5);
  return min > 1 ? `for ${min} more minutes` : "for less than a minute";
};

let timer: ReturnType<typeof setInterval> | undefined;
function start() {
  stop();
  void ask();
  timer = setInterval(() => {
    now.value = Date.now();
    if (!busy.value && document.visibilityState === "visible") void ask();
  }, 2000);
}
function stop() {
  clearInterval(timer);
}
onMounted(start);
onActivated(start);
onDeactivated(stop);
onUnmounted(stop);
</script>

<style lang="postcss" module>
.facts {
  @apply mt-1 leading-snug text-gray-300;
  li {
    @apply border-t border-gray-700 py-2;
  }
}
.qr {
  @apply w-52 shrink-0 overflow-hidden rounded bg-white;
  svg {
    @apply block h-auto w-full;
  }
}
.code {
  @apply my-1 select-text text-4xl text-gray-100;
  letter-spacing: 0.08em;
}
.row {
  @apply flex items-center gap-4 border-t border-gray-700 py-2;
}
.field {
  @apply ml-1 rounded border border-gray-700 bg-gray-900 px-2 py-1 text-gray-100;
}
</style>
