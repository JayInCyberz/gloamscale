import fs from "fs";
import os from "os";
import path from "path";
import { expect, it } from "vitest";
import {
  newestFile,
  steamLibraries,
  wholeLines,
  windowsPlaces,
} from "../../../main/src/host-files/log-place";

const VDF = `"libraryfolders"
{
	"0"
	{
		"path"		"C:\\\\Program Files (x86)\\\\Steam"
	}
	"1"
	{
		"path"		"E:\\\\My Games\\\\Steam Library"
		"apps"
		{
			"2694490"		"100"
		}
	}
}`;

it("looks in every Steam library and on other drives", () => {
  expect(steamLibraries(VDF)).toEqual([
    "C:\\Program Files (x86)\\Steam",
    "E:\\My Games\\Steam Library",
  ]);
  const places = windowsPlaces(VDF);
  expect(places).toContain(
    "E:\\My Games\\Steam Library\\steamapps\\common\\Path of Exile 2\\logs\\Client.txt",
  );
  expect(places).toContain(
    "C:\\Program Files (x86)\\Grinding Gear Games\\Path of Exile 2\\logs\\Client.txt",
  );
  expect(places).toContain(
    "D:\\SteamLibrary\\steamapps\\common\\Path of Exile 2\\logs\\Client.txt",
  );
  expect(new Set(places).size).toBe(places.length);
});

it("takes the log written last, and none when there is none", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "log-"));
  const [a, b] = ["a", "b"].map((n) => path.join(dir, n));
  fs.writeFileSync(a, "");
  fs.writeFileSync(b, "");
  fs.utimesSync(a, 2000, 2000);
  fs.utimesSync(b, 1000, 1000);
  expect(await newestFile([path.join(dir, "none"), b, a])).toBe(a);
  expect(await newestFile([path.join(dir, "none")])).toBeUndefined();
});

it("waits for the end of a line", () => {
  const buff = Buffer.alloc(8);
  buff.write("ab\ncd");
  expect(wholeLines(buff, 5)).toBe(3);
  expect(wholeLines(buff, 2)).toBe(0);
  expect(wholeLines(Buffer.from("abcd"), 4)).toBe(4);
});
