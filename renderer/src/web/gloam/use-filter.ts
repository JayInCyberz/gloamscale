import { computed, reactive } from "vue";
import {
  countMods,
  countTypes,
  fits,
  Filter,
  isOn,
  noFilter,
  Thing,
} from "./filter";
import { orderOf } from "./item-type";

/** fewer than this you see at a glance */
const FEW = 6;
/** a page is made anew when you come back to it or widen the window */
const kept = new Map<string, Filter>();
export function filterOf(id: string): Filter {
  const f = kept.get(id) ?? reactive(noFilter());
  kept.set(id, f);
  return f;
}

/** The part of a list that fits what you picked, and what there is to pick */
export function useFilter<T>(
  id: string,
  list: () => T[],
  read: (row: T) => Thing,
) {
  const f = filterOf(id);
  const rows = computed(() => list().map((row) => ({ row, thing: read(row) })));
  const things = computed(() => rows.value.map((r) => r.thing));
  const on = computed(() => isOn(f));
  return reactive({
    f,
    on,
    shown: computed(() =>
      on.value
        ? rows.value.filter((r) => fits(r.thing, f)).map((r) => r.row)
        : rows.value.map((r) => r.row),
    ),
    types: computed(() => countTypes(things.value, f, orderOf)),
    mods: computed(() => countMods(things.value, f)),
    all: computed(() => rows.value.length),
    worth: computed(() => on.value || rows.value.length >= FEW),
    clear: () => Object.assign(f, noFilter()),
  });
}
/** What the bar needs, whatever is in the list */
export type FilterState = Omit<ReturnType<typeof useFilter>, "shown">;
