import type { PanelState } from "./panel";

/** What a paired phone gets to see: no copied item text, no names of sellers */
export interface PhoneView {
  item: null | Omit<NonNullable<PanelState["item"]>, "text">;
  at: number;
  unreadable: boolean;
  busy: boolean;
  error: string;
  tone: string;
  label: string;
  why: string;
  price: string;
  range: string;
  quick: string;
  trend: string;
  craft: string;
  basis: string[];
  total24: number | null;
  rows: Array<{ price: string; same: string; age: string; mine: boolean }>;
  selling: Array<{
    name: string;
    price: string;
    age: string;
    advice: string;
    act: boolean;
  }>;
  checked: Array<{ name: string; call: string; price: string }>;
  total: string;
  rates: string;
}

/** What the page on the PC shows about it */
export interface PhoneStatus {
  on: boolean;
  /** where the phone finds it, empty while off or without a network */
  url: string;
  address: string;
  addresses: Array<{ ip: string; name: string }>;
  error: "" | "no-network" | "port-taken" | "failed";
  /** only while you are pairing */
  code: null | { text: string; until: number };
  phones: Array<{ id: string; name: string; pairedAt: number; live: boolean }>;
}

export type PhoneAsk =
  | { do: "on" | "off" | "pair" | "stop-pairing" }
  | { do: "address"; ip: string }
  | { do: "forget"; id: string };
