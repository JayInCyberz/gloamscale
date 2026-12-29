import fs from "original-fs";
import path from "path";
import { promisify } from "util";
import { crc32, inflateRaw } from "zlib";

const inflate = promisify(inflateRaw);
const bad = (why: string) => new Error(`The download is damaged (${why})`);

/** Unpacks a release zip, leaving out the one folder everything in it sits in. */
export async function unzip(file: string, to: string) {
  const zip = await fs.promises.readFile(file);
  // the directory at the end lists every file
  let end = zip.length - 22;
  while (end >= 0 && zip.readUInt32LE(end) !== 0x06054b50) end -= 1;
  if (end < 0) throw bad("no file list");
  const count = zip.readUInt16LE(end + 10);
  let at = zip.readUInt32LE(end + 16);
  const root = path.resolve(to);

  for (let i = 0; i < count; i += 1) {
    if (zip.readUInt32LE(at) !== 0x02014b50) throw bad("broken file list");
    const method = zip.readUInt16LE(at + 10);
    const crc = zip.readUInt32LE(at + 16);
    const packed = zip.readUInt32LE(at + 20);
    const size = zip.readUInt32LE(at + 24);
    const nameLength = zip.readUInt16LE(at + 28);
    const mode = zip.readUInt32LE(at + 38) >>> 16;
    const local = zip.readUInt32LE(at + 42);
    const name = zip.toString("utf8", at + 46, at + 46 + nameLength);
    at +=
      46 + nameLength + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
    if (name.endsWith("/")) continue;

    const inside = name.split("/").slice(1).join("/");
    const target = path.resolve(root, inside);
    if (!inside || !target.startsWith(root + path.sep)) {
      throw bad("file outside its folder");
    }
    const from =
      local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    const raw = zip.subarray(from, from + packed);
    const data =
      method === 0 ? raw : method === 8 ? await inflate(raw) : undefined;
    if (!data || data.length !== size || crc32(data) !== crc) throw bad(inside);
    await fs.promises.mkdir(path.dirname(target), { recursive: true });
    await fs.promises.writeFile(target, data, {
      mode: mode & 0o111 ? 0o755 : 0o644,
    });
  }
}
