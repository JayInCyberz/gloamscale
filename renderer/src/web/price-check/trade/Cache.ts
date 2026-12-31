import type { RateLimiter } from "./RateLimiter";

const CACHE_TTL = 15 * 60;

export class Cache {
  private cached = new Map<
    string,
    { value: unknown; at: number; until: number }
  >();

  private currency = "";

  /** `maxAge` in seconds, for when you ask for something newer */
  get<T = unknown>(key: unknown, maxAge = Infinity): T | undefined {
    const hit = this.cached.get(JSON.stringify(key));
    const now = Date.now();
    if (!hit || now >= hit.until || now - hit.at > maxAge * 1000) return;
    return hit.value as T;
  }

  set<T = unknown>(key: unknown, value: T, ttl: number): void {
    const now = Date.now();
    for (const [old, { until }] of this.cached) {
      if (now >= until) this.cached.delete(old);
    }
    this.cached.set(JSON.stringify(key), {
      value,
      at: now,
      until: now + ttl * 1000,
    });
  }

  purgeIfDifferentCurrency(currency: string | undefined) {
    if (!currency || this.currency === currency) return;
    this.currency = currency;
    this.cached.clear();
  }

  static deriveTtl(...limits: RateLimiter[]): number {
    return limits.length ? CACHE_TTL : 0;
  }
}
