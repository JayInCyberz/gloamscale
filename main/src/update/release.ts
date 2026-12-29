/** What GitHub says about the newest release, checked before anything uses it. */
export interface Release {
  version: string;
  notes: string;
  page: string;
  url: string;
  size: number;
  sha256: string;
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
export function readRelease(data: any, repo: string): Release | null {
  const version = /^v?(\d+\.\d+\.\d+)$/.exec(data?.tag_name)?.[1];
  if (!version || data.draft || data.prerelease) return null;
  const zip = (data.assets ?? []).find(
    (a: any) => a?.name === `Gloamscale-${version}-windows.zip`,
  );
  const sha256 = /^sha256:([0-9a-f]{64})$/.exec(zip?.digest ?? "")?.[1];
  const home = `https://github.com/${repo}/releases/`.toLowerCase();
  const url = String(zip?.browser_download_url);
  if (!sha256 || !url.toLowerCase().startsWith(`${home}download/`)) return null;
  if (!(zip.size > 0 && zip.size < 5e8)) return null;
  return {
    version,
    sha256,
    url,
    size: zip.size,
    notes: String(data.body ?? "").slice(0, 2000),
    page: `https://github.com/${repo}/releases/tag/${data.tag_name}`,
  };
}
