import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { crc32, deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { isNewer, isRepo, readRelease } from "../../../main/src/update/release";
import { canWrite, swapIn } from "../../../main/src/update/swap";
import { stageSmall } from "../../../main/src/update/stage";
import { unzip } from "../../../main/src/update/unzip";

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "gloam-"));
function fill(files: Record<string, string>) {
  const dir = tmp();
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), text);
  }
  return dir;
}
const read = (dir: string, name: string) =>
  fs.readFileSync(path.join(dir, name), "utf8");

function zip(files: Record<string, string>) {
  const parts: Buffer[] = [];
  const list: Buffer[] = [];
  let at = 0;
  for (const [name, text] of Object.entries(files)) {
    const data = deflateRawSync(Buffer.from(text));
    const id = Buffer.from(name);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(id.length, 26);
    const row = Buffer.alloc(46);
    row.writeUInt32LE(0x02014b50, 0);
    row.writeUInt16LE(8, 10);
    row.writeUInt32LE(crc32(text), 16);
    row.writeUInt32LE(data.length, 20);
    row.writeUInt32LE(Buffer.byteLength(text), 24);
    row.writeUInt16LE(id.length, 28);
    row.writeUInt32LE(at, 42);
    parts.push(local, id, data);
    list.push(row, id);
    at += 30 + id.length + data.length;
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(list.length / 2, 10);
  end.writeUInt32LE(at, 16);
  const file = path.join(tmp(), "a.zip");
  fs.writeFileSync(file, Buffer.concat([...parts, ...list, end]));
  return file;
}

const REPO = "someone/gloamscale";
const release = (over = {}, asset = {}) => ({
  tag_name: "v1.9.0",
  assets: [
    {
      name: "Gloamscale-1.9.0-windows.zip",
      size: 10,
      digest: `sha256:${"a".repeat(64)}`,
      browser_download_url: `https://github.com/${REPO}/releases/download/v1.9.0/Gloamscale-1.9.0-windows.zip`,
      ...asset,
    },
  ],
  ...over,
});

describe("finding a release", () => {
  it("compares versions by number", () => {
    expect(isNewer("1.10.0", "1.9.9")).toBe(true);
    expect(isNewer("1.9.0", "1.9.0")).toBe(false);
    expect(isNewer("1.8.9", "1.9.0")).toBe(false);
  });
  it("only takes a repository name", () => {
    expect(isRepo(REPO)).toBe(true);
    for (const s of ["", "a/b/c", "https://x/y", undefined])
      expect(isRepo(s)).toBe(false);
  });
  it("refuses a release it can't check", () => {
    expect(readRelease(release(), REPO)?.version).toBe("1.9.0");
    expect(readRelease(release({ prerelease: true }), REPO)).toBeNull();
    expect(readRelease(release({ tag_name: "nightly" }), REPO)).toBeNull();
    expect(readRelease(release({}, { digest: null }), REPO)).toBeNull();
    expect(
      readRelease(
        release({}, { browser_download_url: "https://evil.example/x.zip" }),
        REPO,
      ),
    ).toBeNull();
    expect(readRelease({ message: "Not Found" }, REPO)).toBeNull();
  });
});

describe("the small update", () => {
  const url = (n: string) =>
    `https://github.com/${REPO}/releases/download/v1.9.0/${n}`;
  const both = () => {
    const r = release();
    const name = "Gloamscale-1.9.0-update-40.10.6.zip";
    r.assets.push({
      ...r.assets[0],
      name,
      size: 5,
      browser_download_url: url(name),
    });
    return r;
  };
  it("is taken only on the Electron it was made for", () => {
    expect(readRelease(both(), REPO, "40.10.6")?.small?.size).toBe(5);
    const other = readRelease(both(), REPO, "41.0.0");
    expect(other?.small).toBeUndefined();
    expect(other?.size).toBe(10);
  });
  const app = (parts: unknown) =>
    zip({
      "G-1/package.json": JSON.stringify({ parts }),
      "G-1/main.js": "new",
    });
  it("puts the new files into the parts you have, and nothing else", async () => {
    const install = fill({
      "exe": "exe",
      "locales/en.pak": "en",
      "resources/app/main.js": "old",
      "resources/app/gone.js": "old",
      "photo.jpg": "mine",
    });
    const to = path.join(tmp(), "app");
    await stageSmall(app(["exe", "locales", "resources"]), install, to);
    expect(read(to, "exe")).toBe("exe");
    expect(read(to, "locales/en.pak")).toBe("en");
    expect(read(to, "resources/app/main.js")).toBe("new");
    expect(fs.existsSync(path.join(to, "resources/app/gone.js"))).toBe(false);
    expect(fs.existsSync(path.join(to, "photo.jpg"))).toBe(false);
    expect(read(install, "resources/app/main.js")).toBe("old");
  });
  it("gives up when a part is missing or lies outside", async () => {
    const install = fill({ exe: "exe" });
    for (const parts of [["exe", "gone.dll"], ["../x"], [".."], [], undefined])
      await expect(
        stageSmall(app(parts), install, path.join(tmp(), "app")),
      ).rejects.toThrow();
  });
});

describe("installing", () => {
  it("unpacks without the top folder", async () => {
    const to = path.join(tmp(), "app");
    await unzip(zip({ "G-1/a.txt": "one", "G-1/res/b.txt": "two" }), to);
    expect(read(to, "a.txt")).toBe("one");
    expect(read(to, "res/b.txt")).toBe("two");
  });
  it("refuses files that point outside, and damaged ones", async () => {
    await expect(
      unzip(zip({ "G-1/../../x.txt": "x" }), path.join(tmp(), "app")),
    ).rejects.toThrow("damaged");
    const file = zip({ "G-1/a.txt": "one" });
    const bytes = fs.readFileSync(file);
    bytes[bytes.length - 22 - 46 - 9 + 16] ^= 1; // the checksum
    fs.writeFileSync(file, bytes);
    await expect(unzip(file, path.join(tmp(), "app"))).rejects.toThrow(
      "damaged",
    );
  });
  it("replaces what the new version has and leaves other files alone", async () => {
    const old = fill({ "exe": "old", "res/gone.txt": "x", "mine.txt": "keep" });
    await swapIn(fill({ "exe": "new", "res/b.txt": "b", "more": "m" }), old);
    expect(read(old, "exe")).toBe("new");
    expect(read(old, "mine.txt")).toBe("keep");
    expect(fs.existsSync(path.join(old, "res/gone.txt"))).toBe(false);
    expect(fs.readdirSync(old).sort()).toEqual([
      "exe",
      "mine.txt",
      "more",
      "res",
    ]);
  });
  it("puts the old version back when copying fails half way", async () => {
    const old = fill({ "a": "old", "res/x": "old", "z": "old" });
    const next = fill({ "a": "new", "res/x": "new", "b": "new" });
    // a link to nowhere can't be copied
    fs.symlinkSync(path.join(next, "nowhere"), path.join(next, "z"));
    const { cp } = fs.promises;
    fs.promises.cp = async (from, to, o) => {
      if (String(from).endsWith("z")) throw new Error("disk full");
      return await cp(from, to, o);
    };
    await expect(swapIn(next, old, 1)).rejects.toThrow("disk full");
    fs.promises.cp = cp;
    expect(["a", "res/x", "z"].map((f) => read(old, f))).toEqual([
      "old",
      "old",
      "old",
    ]);
    expect(fs.readdirSync(old).sort()).toEqual(["a", "res", "z"]);
  });
  it("knows a folder it can't write to", async () => {
    expect(await canWrite(tmp())).toBe(true);
    expect(await canWrite("/nowhere/at/all")).toBe(false);
  });
});
