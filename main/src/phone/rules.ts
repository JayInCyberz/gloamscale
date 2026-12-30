import { createHash, randomBytes, randomInt, timingSafeEqual } from "crypto";
import type { NetworkInterfaceInfo } from "os";
import type { PanelState } from "../../../ipc/panel";
import type { PhoneView } from "../../../ipc/phone";

/** Addresses handed out inside a home, which nobody on the internet can have */
export function isHome(ip = ""): boolean {
  const [a, b] = ip
    .replace(/^::ffff:/, "")
    .split(".")
    .map(Number);
  return (
    a === 127 ||
    a === 10 ||
    (a === 192 && b === 168) ||
    (a === 172 && b >= 16 && b <= 31)
  );
}

const VIRTUAL =
  /vethernet|virtualbox|vmware|wsl|docker|hyper-v|tailscale|zerotier|wireguard|vpn|^tun|^tap|^br-/i;

/** This PC's own addresses at home, the likeliest first */
export function homeAddresses(
  nets: NodeJS.Dict<NetworkInterfaceInfo[]>,
): Array<{ ip: string; name: string }> {
  const score = (ip: string, name: string) =>
    (VIRTUAL.test(name) ? -5 : 0) +
    (ip.startsWith("192.168.") ? 3 : ip.startsWith("10.") ? 2 : 1);
  return Object.entries(nets)
    .flatMap(([name, list]) =>
      (list ?? [])
        .filter((n) => n.family === "IPv4" && !n.internal && isHome(n.address))
        .map((n) => ({ ip: n.address, name })),
    )
    .sort((a, b) => score(b.ip, b.name) - score(a.ip, a.name));
}

/** "iPhone", "Pixel 8": what you recognise your phone by */
export function deviceName(agent = ""): string {
  if (/iPhone/.test(agent)) return "iPhone";
  if (/iPad/.test(agent)) return "iPad";
  if (/Android/.test(agent)) {
    const model = /Android [\d.]+; ([^;)]+?)(?: Build\/[^;)]*)?[;)]/.exec(
      agent,
    );
    const name = model?.[1]
      .replace(/[^\w .+-]/g, "")
      .trim()
      .slice(0, 30);
    // newer browsers only say "K"
    return name && name.length > 1 ? name : "Android phone";
  }
  return /Windows|Macintosh|Linux/.test(agent) ? "Computer" : "Device";
}

export const newToken = () => randomBytes(32).toString("base64url");
export const hashOf = (token: string) =>
  createHash("sha256").update(token).digest("hex");
export const sameHash = (a: string, b: string) =>
  a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export const CODE_LIFE = 5 * 60_000;
export const TRIES = 5;

/** One code at a time, only after a press on the PC, good for one phone */
export class Pairing {
  private code: { text: string; until: number; left: number } | null = null;
  constructor(private now = () => Date.now()) {}

  start() {
    this.code = {
      text: String(randomInt(0, 1e6)).padStart(6, "0"),
      until: this.now() + CODE_LIFE,
      left: TRIES,
    };
  }
  stop() {
    this.code = null;
  }
  get open() {
    if (this.code && this.code.until <= this.now()) this.code = null;
    return this.code && { text: this.code.text, until: this.code.until };
  }
  /** "closed": nobody is pairing, or too many wrong ones */
  try(text: string): "ok" | "wrong" | "closed" {
    if (!this.open) return "closed";
    const code = this.code!;
    if (sameHash(hashOf(text), hashOf(code.text))) {
      this.code = null;
      return "ok";
    }
    if (--code.left <= 0) {
      this.code = null;
      return "closed";
    }
    return "wrong";
  }
}

/** Only what the phone draws. What isn't named here never leaves the PC. */
export function toPhone(s: PanelState): PhoneView {
  return {
    item: s.item && {
      icon: s.item.icon,
      rarity: s.item.rarity,
      category: s.item.category,
      name: s.item.name,
      base: s.item.base,
      stats: s.item.stats,
      res: s.item.res,
    },
    at: s.at,
    unreadable: s.unreadable,
    busy: s.busy,
    error: s.error,
    tone: s.tone,
    label: s.label,
    why: s.why,
    price: s.price,
    range: s.range,
    quick: s.quick,
    trend: s.trend,
    craft: s.craft,
    basis: s.basis,
    total24: s.total24,
    rows: s.rows.slice(0, 10).map(({ price, same, age, mine }) => ({
      price,
      same,
      age,
      mine,
    })),
    selling: s.selling.map(({ name, price, age, advice, act }) => ({
      name,
      price,
      age,
      advice,
      act,
    })),
    checked: s.checked.slice(0, 30).map(({ name, call, price }) => ({
      name,
      call,
      price,
    })),
    total: s.total,
    rates: s.rates,
  };
}
