import { describe, expect, it } from "vitest";
import {
  chatLine,
  lowball,
  queue,
  readWhisper,
  WAITS,
  Whisper,
} from "@/web/gloam/whisper";
import { mayType } from "../../../main/src/shortcuts/chat-rules";

const SITE =
  'Hi, I would like to buy your Gloom Loop Sapphire Ring listed for 5 exalted in Conquerors of Wraeclast (stash tab "~price 5 exalted"; position: left 3, top 4)';
const w = (id: number, over: Partial<Whisper>): Whisper => ({
  id,
  ...readWhisper(`@From Kaleth: ${SITE}`, 0)!,
  ...over,
});

describe("reading whispers", () => {
  it("reads the trade site's line", () => {
    expect(readWhisper(`@From Kaleth: ${SITE}`, 7)).toEqual({
      from: "Kaleth",
      at: 7,
      item: "Gloom Loop Sapphire Ring",
      price: "5 exalted",
      league: "Conquerors of Wraeclast",
      tab: "~price 5 exalted",
      left: 3,
      top: 4,
      more: "",
    });
  });
  it("reads guild tags, hardcore leagues, extra words and no price", () => {
    expect(readWhisper(`@From <ABC> Ünï_x: ${SITE} 4 ex?`, 0)!.from).toBe(
      "Ünï_x",
    );
    const bare = readWhisper(
      '@From A: Hi, I would like to buy your Kikazaru, Topaz Ring in HC Conquerors of Wraeclast (stash tab "a (b) "c""; position: left 12, top 1). can you do 3?',
      0,
    )!;
    expect(bare).toMatchObject({
      item: "Kikazaru, Topaz Ring",
      price: "",
      league: "HC Conquerors of Wraeclast",
      tab: 'a (b) "c"',
      left: 12,
      more: "can you do 3?",
    });
  });
  it("reads bulk offers", () => {
    expect(
      readWhisper(
        "@From A: Hi, I'd like to buy your 10 Divine Orb for my 2,500 Exalted Orb in Standard.",
        0,
      ),
    ).toMatchObject({
      item: "10 Divine Orb",
      price: "2,500 Exalted Orb",
      league: "Standard",
    });
  });
  it("leaves out your own whispers and other chat", () => {
    expect(readWhisper(`@To Kaleth: ${SITE}`, 0)).toBe(null);
    expect(readWhisper(`#Kaleth: ${SITE}`, 0)).toBe(null);
    expect(readWhisper(`Kaleth: @From x: y`, 0)).toBe(null);
  });
});

describe("the queue", () => {
  const others = { others: false };
  it("keeps one per buyer and item, and drops old ones", () => {
    let l = queue([], w(1, {}), others);
    l = queue(l, w(2, { at: 50, price: "4 exalted" }), others);
    expect(l).toHaveLength(1);
    expect(l[0]).toMatchObject({ id: 1, price: "4 exalted" });
    l = queue(l, w(3, { from: "B", at: WAITS + 10 }), others);
    expect(l.map((x) => x.from)).toEqual(["Kaleth", "B"]);
    l = queue(l, w(4, { from: "C", at: WAITS + 60 }), others);
    expect(l.map((x) => x.from)).toEqual(["B", "C"]);
  });
  it("puts what a buyer adds under the offer, and skips the rest", () => {
    const plain = { item: "", price: "", more: "still there?" };
    const l = queue([w(1, {})], w(2, plain), others);
    expect(l).toHaveLength(1);
    expect(l[0].more).toBe("still there?");
    const stranger = w(3, { ...plain, from: "Z" });
    expect(queue(l, stranger, others)).toHaveLength(1);
    expect(queue(l, stranger, { others: true })).toHaveLength(2);
  });
});

describe("what a press sends", () => {
  const words = { wait: "one sec", thanks: "ty" };
  it("is one line, and nothing without a buyer", () => {
    expect(chatLine("invite", "Kaleth", words)).toBe("/invite Kaleth");
    expect(chatLine("trade", "Kaleth", words)).toBe("/tradewith Kaleth");
    expect(chatLine("wait", "Kaleth", words)).toBe("@Kaleth one sec");
    expect(chatLine("thanks", "Kaleth", { ...words, thanks: " " })).toBe(null);
    expect(chatLine("invite", undefined, words)).toBe(null);
    expect(chatLine("hideout", undefined, words)).toBe("/hideout");
  });
  it("can't be anything else", () => {
    for (const ok of [
      "/hideout",
      "/invite Kaleth",
      "/reloaditemfilter",
      "/kick Ünï_x",
      "@Kaleth ty",
    ])
      expect(mayType(ok)).toBe(true);
    for (const no of [
      "/destroy",
      "/reloaditemfilter x",
      "/itemfilter Other",
      "/invite a b",
      "/invite @last",
      "hello",
      "#wts",
      "@Kaleth a\n/exit",
      "@@x y",
      "",
    ])
      expect(mayType(no)).toBe(false);
  });
});

it("warns when the offer is under your tag", () => {
  const toEx = (n: number, c: string) =>
    ({ exalted: 1, divine: 260, chaos: 14 })[c]! * n || null;
  const tag = { amount: 1, currency: "divine" };
  expect(lowball("200 exalted", tag, toEx)).toBe("You ask 1 divine");
  expect(lowball("1 divine", tag, toEx)).toBe(null);
  expect(lowball("300 Exalted Orb", tag, toEx)).toBe(null);
  expect(lowball("5 wisdom", tag, toEx)).toBe(null);
  expect(lowball("5 exalted", undefined, toEx)).toBe(null);
});
