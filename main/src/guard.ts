import type { IncomingHttpHeaders } from "http";

interface Asked {
  url?: string;
  method?: string;
  headers: IncomingHttpHeaders;
}

/**
 * The app is also open in an ordinary browser, next to other websites. Only its
 * own pages may talk to it. Everything a page elsewhere can send is turned away:
 * its requests carry another origin, or another host name when that name was
 * made to point at this PC.
 *
 * `anyHost`: the person started it with --listen for other devices.
 */
export function isOwn(
  req: Asked,
  port: number,
  { upgrade = false, anyHost = false } = {},
): boolean {
  const { host, origin } = req.headers;
  const ours = [`localhost:${port}`, `127.0.0.1:${port}`];
  if (!host || (!anyHost && !ours.includes(host))) return false;
  // browsers always say where a socket comes from
  if (upgrade || origin !== undefined) return origin === `http://${host}`;

  const site = req.headers["sec-fetch-site"];
  if (site === undefined || site === "same-origin" || site === "none") {
    return true;
  }
  // following a link to the start page is fine, loading parts of it is not
  return (
    req.method === "GET" &&
    req.headers["sec-fetch-mode"] === "navigate" &&
    req.headers["sec-fetch-dest"] === "document" &&
    req.url === "/"
  );
}
