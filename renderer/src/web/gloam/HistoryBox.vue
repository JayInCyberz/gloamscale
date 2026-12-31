<template>
  <details :open="opened" data-test="history" @toggle="toggle">
    <summary class="cursor-pointer text-gray-100 hover:text-ember-400">
      Let the app find what sold
    </summary>
    <div class="mt-2 flex flex-col gap-3 text-gray-300">
      <p v-if="screenKey">
        <b class="text-gray-100">In the game:</b> open Sales History, the button
        at the top right of your merchant's window. Keep the cursor off the list
        and press {{ screenKey }}, once for each page. Your rares in it are
        marked as sold, for the price on this list. What has namesakes, such as
        uniques, waits here for your yes.
      </p>
      <p>
        <b class="text-gray-100">Or from the trade site:</b> open
        <a class="underline" target="_blank" rel="noreferrer" :href="SITE"
          >your sales history</a
        >, press Ctrl + A and Ctrl + C there, then Ctrl + V in this box.
      </p>
      <textarea
        v-model="text"
        rows="2"
        placeholder="Paste the page here"
        aria-label="The page from the trade site"
        class="w-full rounded border border-gray-700 bg-gray-900 px-2 py-1"
        data-test="history-paste"
        @input="read"
      />
      <p
        v-if="says"
        role="status"
        class="text-gray-100"
        data-test="history-says"
      >
        {{ says }}
      </p>
      <p class="text-gray-500">
        No tool found so far gets merchant tab sales from the game's log, so the
        app can't notice them by itself.
      </p>
    </div>
  </details>
</template>

<script lang="ts">
import { shallowRef } from "vue";
/** stays open while you go from page to page */
const opened = shallowRef(false);
</script>

<script setup lang="ts">
// Where the game keeps what you sold, and how to get it in here
import { computed } from "vue";
import { ITEM_BY_REF } from "@/assets/data";
import { AppConfig } from "../Config";
import { entriesOf } from "./sold-scan";
import { useSales } from "./use-sales";

const SITE = "https://www.pathofexile.com/trade2/history";
const { readHistory } = useSales();
const screenKey = computed(() => AppConfig().gloam.screenKey);
const text = shallowRef("");
const says = shallowRef("");
function toggle(e: Event) {
  opened.value = (e.target as HTMLDetailsElement).open;
}
async function read() {
  const page = text.value;
  if (page.trim().length < 5) return;
  text.value = "";
  // a search result looks alike, and what stands there is still for sale
  if (/travel to hideout|direct whisper/i.test(page)) {
    says.value =
      "This looks like a search, not your sales history. Nothing was changed.";
    return;
  }
  const got = await readHistory(
    entriesOf(page, (l) => Boolean(ITEM_BY_REF("ITEM", l)?.length)),
    false,
  );
  says.value = got.ask
    ? `${got.ask} of your listings look sold. Say yes to them above.`
    : got.known
      ? "Everything in it is marked as sold already."
      : "None of your listings is in it.";
}
</script>
