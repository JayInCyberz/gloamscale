import { computed, shallowRef } from "vue";
import { createGlobalState } from "@vueuse/core";
import {
  confirm,
  deny,
  drop,
  edit,
  erase,
  mend,
  nudge,
  restore,
  Sale,
  see,
  Seen,
  sell,
  sellAll,
  suspect,
  tidy,
  type,
  Typed,
  unsell,
} from "./sales";
import { type Entry, scan, type Scan } from "./sold-scan";
import { learn, lessonFor, lessonsOf, Kind, Lore } from "./learn";
import { AppConfig } from "@/web/Config";
import { useLeagues } from "@/web/background/Leagues";
import { Host } from "@/web/background/IPC";
import { useMoney } from "./useMoney";

const HEAD = { "x-gloamscale": "1" };

export const useSales = createGlobalState(() => {
  const { rates, toEx } = useMoney();
  const list = shallowRef<Sale[]>([]);
  const now = shallowRef(Date.now());
  setInterval(() => {
    now.value = Date.now();
  }, 60_000);

  // nothing is written before the saved list is read, so it can't be lost
  const read = async () =>
    await fetch("/sales")
      .then(async (r) => {
        if (!r.ok) throw new Error(`${r.status}`);
        list.value = tidy((await r.json()) as Sale[]);
        return true;
      })
      .catch((e) => {
        console.warn("Could not read your listings", e);
        return false;
      });
  let last: Promise<unknown> = read();
  Host.onEvent("MAIN->CLIENT::sales-changed", () => {
    last = last.then(read);
  });

  // one after the other, each on the newest list: a browser tab may have
  // changed it in the meantime
  function change(how: (list: Sale[], now: number) => Sale[]) {
    last = last.then(async () => await apply(how));
  }
  async function apply(how: (list: Sale[], now: number) => Sale[]) {
    const saved = await read();
    now.value = Date.now();
    const next = how(list.value, now.value);
    if (next === list.value) return;
    list.value = next;
    if (!saved) return;
    await fetch("/sales", {
      method: "POST",
      headers: HEAD,
      body: JSON.stringify(next),
    }).catch(() => {});
  }

  const open = computed(() =>
    list.value
      .filter((s) => !s.soldAt)
      .map((s) => {
        // the tag stays, what it is worth moves with the rates
        const ex = toEx(s.amount, s.currency) ?? s.ex;
        return { ...s, ex, nudge: nudge({ ...s, ex }, now.value, rates()) };
      })
      .sort(
        (a, b) =>
          Number(b.nudge.act) - Number(a.nudge.act) || a.pricedAt - b.pricedAt,
      ),
  );
  const sold = computed(() => list.value.filter((s) => s.soldAt));

  const leagues = useLeagues();
  const hour = computed(() => Math.floor(now.value / 36e5) * 36e5);
  // the same answer stays the same object, or every price would be worked out
  // again each time a listing is looked at
  const lore = computed<Lore>((old) => {
    const next = learn(
      lessonsOf(list.value, leagues.selectedId.value),
      hour.value,
    );
    return old && JSON.stringify(old) === JSON.stringify(next) ? old : next;
  });
  /** what your sales say about the price of this kind, null for nothing */
  const lesson = (kind: Kind) =>
    AppConfig().gloam.learn ? lessonFor(lore.value, kind) : null;

  return {
    now,
    list,
    open,
    sold,
    saw: (s: Seen, advice?: Sale["advice"]) =>
      change((l, at) => see(l, s, at, advice)),
    lore,
    lesson,
    markSold: (key: string, exact = false) =>
      change((l, at) => sell(l, key, at, exact)),
    /** several at once, all with this moment so one press takes them back */
    markAll: (keys: string[], at: number) =>
      change((l) => sellAll(l, keys, at)),
    undoAll: (sales: Array<Pick<Sale, "key">>, soldAt: number) =>
      change((l) => sales.reduce((all, s) => unsell(all, s.key, soldAt), l)),
    /** the sale that was seen is this one, or it isn't */
    confirm: (keys: string[]) => change((l, at) => confirm(l, keys, at)),
    deny: (keys: string[]) => change((l) => keys.reduce(deny, l)),
    /** you traded while a buyer waited for it */
    traded: (key: string, buyer: string) =>
      change((l, at) =>
        suspect(l, key, {
          id: `trade-${at.toString(36)}`,
          at,
          from: "trade",
          said: buyer,
        }),
      ),
    /** marks or asks about what stands in your sales history */
    async readHistory(entries: Entry[], sure: boolean): Promise<Scan> {
      let got: Scan = { list: [], sold: 0, ask: 0, known: 0 };
      change((l, at) => {
        got = scan(l, entries, at, sure);
        return got.sold || got.ask ? got.list : l;
      });
      await last;
      return got;
    },
    mendSold: (
      key: string,
      soldAt: number,
      how: { amount?: number; skip?: boolean },
    ) => change((l) => mend(l, key, soldAt, how)),
    undo: (key: string, soldAt: number) =>
      change((l) => unsell(l, key, soldAt)),
    remove: (key: string) => change((l) => drop(l, key)),
    /** typed in by hand */
    write: (t: Typed, own?: Parameters<typeof type>[3]) =>
      change((l, at) =>
        type(l, t, at, { league: leagues.selectedId.value, ...own }),
      ),
    correct: (key: string, soldAt: number | undefined, t: Typed) =>
      change((l, at) => edit(l, key, soldAt, t, at)),
    eraseAll: (sales: Sale[]) =>
      change((l) => sales.reduce((all, s) => erase(all, s.key, s.soldAt), l)),
    restoreAll: (sales: Sale[]) => change((l) => sales.reduce(restore, l)),
    erase: (s: Sale) => change((l) => erase(l, s.key, s.soldAt)),
    restore: (s: Sale) => change((l) => restore(l, s)),
  };
});
