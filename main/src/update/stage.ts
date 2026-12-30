import fs from "original-fs";
import path from "path";
import { unzip } from "./unzip";

/**
 * A whole new version from a small download: the app's own files out of the
 * zip, and everything around them from the version that is installed. Only
 * names the new version asks for are copied, because the folder can hold
 * other things of yours. Throws when one of them isn't there.
 */
export async function stageSmall(zip: string, install: string, to: string) {
  const fsp = fs.promises;
  const app = path.join(to, "resources", "app");
  await unzip(zip, app);
  const { parts } = JSON.parse(
    await fsp.readFile(path.join(app, "package.json"), "utf8"),
  ) as { parts?: unknown };
  if (!Array.isArray(parts) || !parts.length) {
    throw new Error("The small update does not say what it needs");
  }
  for (const name of parts) {
    if (typeof name !== "string" || path.basename(name) !== name) {
      throw new Error("The small update asks for a file outside the app");
    }
    if (name === "resources") continue;
    await fsp.cp(path.join(install, name), path.join(to, name), {
      recursive: true,
    });
  }
}
