import { mkdtempSync, readFileSync } from "fs";
import http from "http";
import { tmpdir } from "os";
import path from "path";
import { afterEach, describe, expect, it } from "vitest";
import type { PanelState } from "@ipc/panel";
import { PhoneServer } from "../../../main/src/phone/PhoneServer";
import {
  CODE_LIFE,
  deviceName,
  homeAddresses,
  isHome,
  Pairing,
  toPhone,
  TRIES,
} from "../../../main/src/phone/rules";

const net = (address: string, internal = false) =>
  ({ address, family: "IPv4", internal }) as never;

describe("which networks count as home", () => {
  it("takes home addresses only", () => {
    for (const ip of ["192.168.1.4", "10.0.0.9", "172.20.1.1", "127.0.0.1"])
      expect(isHome(ip), ip).toBe(true);
    for (const ip of ["8.8.8.8", "172.32.0.1", "192.169.1.1", "", "::1"])
      expect(isHome(ip), ip).toBe(false);
  });
  it("puts the real network before virtual ones", () => {
    const found = homeAddresses({
      "vEthernet (WSL)": [net("172.24.0.1")],
      "VirtualBox Host-Only": [net("192.168.56.1")],
      "Wi-Fi": [net("10.0.0.5")],
      "Ethernet": [net("192.168.1.7"), net("81.2.3.4")],
      "lo": [net("127.0.0.1", true)],
    });
    expect(found.map((f) => f.ip)).toEqual([
      "192.168.1.7",
      "10.0.0.5",
      "192.168.56.1",
      "172.24.0.1",
    ]);
  });
});

describe("the code", () => {
  it("works once, for a few minutes, and gives up after wrong ones", () => {
    let now = 0;
    const p = new Pairing(() => now);
    expect(p.try("000000")).toBe("closed");
    p.start();
    const code = p.open!.text;
    expect(code).toMatch(/^\d{6}$/);
    expect(p.try(code)).toBe("ok");
    expect(p.try(code)).toBe("closed");
    p.start();
    const right = p.open!.text;
    const wrong = right === "111111" ? "222222" : "111111";
    for (let i = 1; i < TRIES; i++) expect(p.try(wrong)).toBe("wrong");
    expect(p.try(wrong)).toBe("closed");
    expect(p.try(right)).toBe("closed");
    p.start();
    const late = p.open!.text;
    now += CODE_LIFE;
    expect(p.try(late)).toBe("closed");
  });
  it("names a phone", () => {
    expect(
      deviceName("Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit"),
    ).toBe("Pixel 8");
    expect(deviceName("Mozilla/5.0 (Linux; Android 10; K) Apple")).toBe(
      "Android phone",
    );
    expect(deviceName("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)")).toBe(
      "iPhone",
    );
  });
});

const state = {
  item: {
    text: "SECRET COPY",
    icon: "",
    rarity: "Rare",
    category: "Ring",
    name: "Dusk Coil",
    base: "Iron Ring",
    stats: [],
    res: [],
  },
  at: 1,
  label: "List it",
  price: "12 ex",
  basis: [],
  rows: [
    {
      price: "12 exalted",
      same: "",
      age: "2 h",
      seller: "SECRET SELLER",
      mine: false,
      like: 1,
      better: false,
      old: false,
    },
  ],
  selling: [
    {
      key: "SECRET KEY",
      name: "Boots",
      price: "5 ex",
      age: "1 day",
      advice: "",
      act: false,
    },
  ],
  checked: [],
  total: "",
  rates: "",
} as unknown as PanelState;

describe("what a phone gets", () => {
  it("leaves out copied text, sellers and keys", () => {
    const text = JSON.stringify(toPhone(state));
    expect(text).toContain("Dusk Coil");
    expect(text).not.toContain("SECRET");
  });
});

describe("the server for phones", () => {
  const PORT = 47931;
  const HOST = `127.0.0.1:${PORT}`;
  const dir = mkdtempSync(path.join(tmpdir(), "phone-"));
  let phone: PhoneServer | undefined;
  let n = 0;
  const make = (file = path.join(dir, `${++n}.json`)) => {
    phone = new PhoneServer({
      pages: path.resolve("public"),
      file,
      port: PORT,
      // stands in for the home network
      nets: () => ({ test: [net("127.0.0.1")] }),
    });
    return { phone, file };
  };
  afterEach(async () => await phone?.ask({ do: "off" }));

  const call = (
    method: string,
    url: string,
    { headers = {}, body = "", first = false } = {},
  ) =>
    new Promise<{ code: number; text: string; cookie: string }>(
      (resolve, reject) => {
        const req = http.request(
          {
            host: "127.0.0.1",
            port: PORT,
            method,
            path: url,
            agent: false,
            headers: { host: HOST, ...headers },
          },
          (res) => {
            let text = "";
            const done = () => {
              resolve({
                code: res.statusCode!,
                text,
                cookie: (res.headers["set-cookie"]?.[0] ?? "").split(";")[0],
              });
              req.destroy();
            };
            res.on("data", (d) => {
              text += String(d);
              if (first && text.includes("data:")) done();
            });
            res.on("end", done);
          },
        );
        req.on("error", reject);
        req.end(body);
      },
    );
  const origin = { origin: `http://${HOST}` };

  it("is off until you turn it on, and off again after", async () => {
    const { phone, file } = make();
    await phone.start();
    expect(phone.status()).toMatchObject({ on: false, url: "", phones: [] });
    await expect(call("GET", "/")).rejects.toThrow();
    await phone.ask({ do: "pair" });
    expect(phone.status().code).toBeNull();
    await phone.ask({ do: "on" });
    expect(phone.status().url).toBe(`http://${HOST}/`);
    expect((await call("GET", "/")).text).toContain("Gloamscale");
    await phone.ask({ do: "off" });
    await expect(call("GET", "/")).rejects.toThrow();
    expect(JSON.parse(readFileSync(file, "utf8")).on).toBe(false);
  });

  it("shows nothing before pairing, and stops after forgetting", async () => {
    const { phone, file } = make();
    await phone.ask({ do: "on" });
    phone.show(state);
    expect((await call("GET", "/live")).code).toBe(401);
    // no code is open
    expect(
      (await call("POST", "/pair", { headers: origin, body: "123456" })).code,
    ).toBe(410);
    await phone.ask({ do: "pair" });
    const code = phone.status().code!.text;
    // another website can't pair either
    expect(
      (
        await call("POST", "/pair", {
          headers: { origin: "http://evil.test" },
          body: code,
        })
      ).code,
    ).toBe(404);
    const ok = await call("POST", "/pair", { headers: origin, body: code });
    expect(ok.code).toBe(204);
    const headers = { cookie: ok.cookie };
    const live = await call("GET", "/live", { headers, first: true });
    expect(live.text).toContain("Dusk Coil");
    expect(live.text).not.toContain("SECRET");
    // the token itself is not kept
    expect(readFileSync(file, "utf8")).not.toContain(ok.cookie.split("=")[1]);
    // it survives a restart
    await phone.ask({ do: "on" });
    expect(phone.status().phones).toHaveLength(1);
    await phone.ask({ do: "forget", id: phone.status().phones[0].id });
    expect((await call("GET", "/live", { headers })).code).toBe(401);
  });

  it("hands out nothing else", async () => {
    const { phone } = make();
    await phone.ask({ do: "on" });
    for (const url of [
      "/config",
      "/phone",
      "/status",
      "/proxy/x",
      "/index.html",
      "/../package.json",
      "/phone-view/index.html",
      "/__proto__",
    ])
      expect((await call("GET", url)).code, url).toBe(404);
    expect((await call("POST", "/config", { headers: origin })).code).toBe(404);
    // a website that points its own name at the PC
    await expect(
      call("GET", "/", { headers: { host: "evil.test" } }),
    ).rejects.toThrow();
  });
});
