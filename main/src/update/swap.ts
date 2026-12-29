import fs from "original-fs";
import path from "path";

const OLD = ".gloamscale-old";
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Windows keeps a file locked for a moment after its program ends */
async function patiently(work: () => Promise<void>, tries: number) {
  for (let i = 1; ; i += 1) {
    try {
      await work();
      return;
    } catch (e) {
      if (i >= tries) throw e;
      await sleep(500);
    }
  }
}

export async function waitForExit(pid: number, ms = 30_000) {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    try {
      process.kill(pid, 0);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ESRCH") return;
    }
    await sleep(200);
  }
  throw new Error("The old version did not close");
}

/**
 * Puts the files of the new version in place of the old ones. Only names that
 * the new version has are touched. When anything fails, the old version is put
 * back and the error passed on.
 */
export async function swapIn(from: string, install: string, tries = 40) {
  const fsp = fs.promises;
  const old = path.join(install, OLD);
  await fsp.rm(old, { recursive: true, force: true });
  await fsp.mkdir(old);
  const moved: string[] = [];
  const added: string[] = [];
  try {
    for (const name of await fsp.readdir(from)) {
      const target = path.join(install, name);
      if (fs.existsSync(target)) {
        await patiently(() => fsp.rename(target, path.join(old, name)), tries);
        moved.push(name);
      }
      added.push(name);
      await fsp.cp(path.join(from, name), target, { recursive: true });
    }
  } catch (e) {
    for (const name of added) {
      await fsp.rm(path.join(install, name), { recursive: true, force: true });
    }
    for (const name of moved) {
      await patiently(
        () => fsp.rename(path.join(old, name), path.join(install, name)),
        tries,
      );
    }
    await fsp.rm(old, { recursive: true, force: true }).catch(() => {});
    throw e;
  }
  await fsp.rm(old, { recursive: true, force: true }).catch(() => {});
}

/** Whether files can be put into the folder the app runs from */
export async function canWrite(folder: string) {
  const probe = path.join(folder, `.gloamscale-${process.pid}`);
  try {
    await fs.promises.writeFile(probe, "");
    await fs.promises.rm(probe);
    return true;
  } catch {
    return false;
  }
}
