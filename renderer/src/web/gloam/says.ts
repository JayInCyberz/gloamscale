// What a currency, key or fragment does, in the game's own words.
// The table comes from tools/make-says.py.
import { shallowRef } from "vue";

const table = shallowRef<Record<string, string>>({});
let loading: Promise<void> | null = null;

export const setSays = (data: Record<string, string>) => {
  table.value = data;
};
export function loadSays(): Promise<void> {
  loading ??= fetch(`${import.meta.env.BASE_URL}data/gloam/says.json`)
    .then((r) => r.json())
    .then(setSays)
    .catch((e) => {
      loading = null;
      throw e;
    });
  return loading;
}

/** "" when the game says nothing, or it isn't loaded yet */
export const saysOf = (name: string) => table.value[name] ?? "";
