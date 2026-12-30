/** What GitHub says about the newest release, checked before anything uses it. */
export interface Download {
  url: string;
  size: number;
  sha256: string;
}
export interface Release extends Download {
  version: string;
  notes: string;
  page: string;
  /** only the app's own files, when it runs on the Electron you have */
  small?: Download;
}

export const isRepo = (s: unknown): s is string =>
  typeof s === "string" && /^[\w.-]+\/[\w.-]+$/.test(s);

export function isNewer(a: string, b: string) {
  const [x, y] = [a, b].map((v) => v.split(".").map(Number));
  for (let i = 0; i < 3; i += 1) {
    if (x[i] !== y[i]) return x[i] > y[i];
  }
  return false;
}

/** null when the release has no Windows zip that can be checked */
export function readRelease(
  data: any,
  repo: string,
  electron = "",
): Release | null {
  const version = /^v?(\d+\.\d+\.\d+)$/.exec(data?.tag_name)?.[1];
  if (!version || data.draft || data.prerelease) return null;
  const home = `https://github.com/${repo}/releases/`.toLowerCase();
  const find = (name: string): Download | null => {
    const zip = (data.assets ?? []).find((a: any) => a?.name === name);
    const sha256 = /^sha256:([0-9a-f]{64})$/.exec(zip?.digest ?? "")?.[1];
    const url = String(zip?.browser_download_url);
    if (!sha256 || !url.toLowerCase().startsWith(`${home}download/`))
      return null;
    if (!(zip.size > 0 && zip.size < 5e8)) return null;
    return { url, size: zip.size, sha256 };
  };
  const full = find(`Gloamscale-${version}-windows.zip`);
  if (!full) return null;
  const small = find(`Gloamscale-${version}-update-${electron}.zip`);
  return {
    version,
    ...full,
    ...(small && { small }),
    notes: String(data.body ?? "").slice(0, 2000),
    page: `https://github.com/${repo}/releases/tag/${data.tag_name}`,
  };
}
