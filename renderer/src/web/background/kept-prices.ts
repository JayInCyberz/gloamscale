/**
 * The last good prices of each league, on disk. All averages come from one
 * server, and without this a start while it is down has no prices at all.
 */
const STORE = "gloamscale-prices";
/** what is older says too little about today */
export const KEEP_MS = 24 * 60 * 60_000;

export interface KeptPrices {
  schema: string;
  blob: string;
  at: number;
}

const keyFor = (league: string) => `/kept-prices/${encodeURIComponent(league)}`;

export async function keepPrices(league: string, prices: KeptPrices) {
  try {
    const store = await caches.open(STORE);
    // one league's worth is a few megabytes, so the ones left behind go
    for (const key of await store.keys()) {
      const old: KeptPrices = await (await store.match(key))!.json();
      if (Date.now() - old.at > KEEP_MS) await store.delete(key);
    }
    await store.put(keyFor(league), new Response(JSON.stringify(prices)));
  } catch (e) {
    console.warn("Prices not kept", e);
  }
}

export async function keptPrices(league: string): Promise<KeptPrices | null> {
  try {
    const hit = await (await caches.open(STORE)).match(keyFor(league));
    const prices: KeptPrices | undefined = await hit?.json();
    const age = prices ? Date.now() - prices.at : Infinity;
    return age >= 0 && age <= KEEP_MS ? prices! : null;
  } catch {
    return null;
  }
}
