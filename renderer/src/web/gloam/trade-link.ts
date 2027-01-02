// A search on the trade site for a unique by its name, for the browser to open. The
// app asks the site nothing for it: the page searches when you open it.
import { ITEM_BY_REF } from "@/assets/data";
import { getTradeEndpoint } from "@/web/price-check/trade/common";
import { listingTypeOf } from "./shop";

export function uniqueLink(
  name: string,
  league?: string,
  base = ITEM_BY_REF("UNIQUE", name)?.[0]?.unique?.base,
): string | undefined {
  if (!base || !league) return undefined;
  const q = {
    query: {
      status: { option: listingTypeOf() },
      name,
      type: base,
      stats: [{ type: "and", filters: [] }],
    },
    sort: { price: "asc" },
  };
  return `https://${getTradeEndpoint()}/trade2/search/poe2/${encodeURIComponent(league)}?q=${encodeURIComponent(JSON.stringify(q))}`;
}
