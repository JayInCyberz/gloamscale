// What you checked since the app started, newest first. Kept in memory only.
import { computed, shallowRef } from "vue";
import type { ParsedItem } from "@/parser";
import { mainMods, type PriceInfo, titleOf } from "./build";
import { itemKey } from "./quick";

export interface Checked {
  key: string;
  item: ParsedItem;
  /** the whole name, so two of the same base can be told apart */
  name: string;
  mods: string[];
  count: number;
  /** each, before your own sales had a say; null when nobody was asked */
  est: number | null;
  call: string;
  /** price for all of them in exalted, null when there is nothing to sell */
  ex: number | null;
  /** a list price you type in, not an average */
  listed: boolean;
  thin: boolean;
  /** poe.ninja or no more than a guess from the mods */
  source: PriceInfo["source"] | null;
}

const LIMIT = 200;
export const checked = shallowRef<Checked[]>([]);

export function note(item: ParsedItem, call: string, price: PriceInfo | null) {
  const count = item.stackSize?.value ?? 1;
  const entry: Checked = {
    key: itemKey(item),
    item,
    name: titleOf(item),
    mods: mainMods(item),
    count,
    est:
      price?.source === "listings" && !price.from
        ? (price.raw ?? price.list)
        : null,
    call,
    ex: price && price.list * count,
    listed: price?.source === "listings",
    thin: price?.trust === "thin",
    source: price?.source ?? null,
  };
  const at = checked.value.findIndex((c) => c.key === entry.key);
  const old = checked.value[at];
  // a guess never replaces a price that was looked up
  if (old?.source === "listings" && entry.source !== "listings") return;
  checked.value =
    at === -1
      ? [entry, ...checked.value].slice(0, LIMIT)
      : checked.value.with(at, entry);
}

export const forget = (key: string) => {
  checked.value = checked.value.filter((c) => c.key !== key);
};

export function worthOf(list: Checked[]) {
  const sell = list.filter((c) => c.ex != null);
  return { count: sell.length, ex: sell.reduce((sum, c) => sum + c.ex!, 0) };
}
export const worth = computed(() => worthOf(checked.value));
