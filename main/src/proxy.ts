import type { Server } from "http";
import { app, net, session } from "electron";
import type { Logger } from "./RemoteLogger";
import type { TradeNews } from "../../ipc/types";
import { kindOf, TradeLimit } from "./trade-limit";

const PROXY_HOSTS = [
  { host: "www.pathofexile.com", official: true },
  { host: "ru.pathofexile.com", official: true },
  { host: "pathofexile.tw", official: true },
  { host: "poe.kakaogames.com", official: true },
  { host: "jp.pathofexile.com", official: true },
  { host: "de.pathofexile.com", official: true },
  { host: "es.pathofexile.com", official: true },
  { host: "br.pathofexile.com", official: true },
  { host: "fr.pathofexile.com", official: true },
  { host: "th.pathofexile.com", official: true },
  { host: "poe.ninja", official: false },
  // GGG's documented public Currency Exchange feed
  { host: "web.poecdn.com", official: true },
  // Path of Building share links, only opened when you paste one
  { host: "pobb.in", official: false },
  { host: "api.pob.codes", official: false },
  { host: "maxroll.gg", official: false },
  { host: "poe2db.tw", official: false },
  // guide pages with such a link on them, only when you follow one
  { host: "www.poebuilds.cc", official: false },
  { host: "mobalytics.gg", official: false },
  // NeverSink's loot filter, read when you save a filter
  { host: "raw.githubusercontent.com", official: false },
  // price data relay run by the author of Exiled Exchange 2
  { host: "api.exiledexchange2.dev", official: false },
];

/** without an answer, or with one that stops halfway, for this long: give up */
const SILENT_MS = 20_000;

// eslint-disable-next-line @typescript-eslint/no-extraneous-class
export class HttpProxy {
  readonly limit = new TradeLimit();

  constructor(
    server: Server,
    logger: Logger,
    /** told to every page, so they all keep the same count */
    onNews: (news: TradeNews) => void,
  ) {
    server.addListener("request", (req, res) => {
      if (req.url === "/proxy-limits") {
        res.setHeader("content-type", "application/json");
        res.end(JSON.stringify(this.limit.last));
        return;
      }
      if (!req.url?.startsWith("/proxy/")) return;
      const host = req.url.split("/", 3)[2];

      const official = PROXY_HOSTS.find(
        (entry) => entry.host === host,
      )?.official;
      if (official === undefined) return req.destroy();

      const trade = kindOf(req.url.slice("/proxy/".length + host.length));
      if (trade) this.limit.sent(trade);

      for (const key in req.headers) {
        if (
          key.startsWith("sec-") ||
          key === "host" ||
          key === "origin" ||
          key === "content-length"
        ) {
          // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
          delete req.headers[key];
        }
      }

      const proxyReq = net.request({
        url: "https://" + req.url.slice("/proxy/".length),
        method: req.method,
        headers: {
          ...req.headers,
          "user-agent": app.userAgentFallback,
        },
        useSessionCookies: true,
        referrerPolicy: "no-referrer-when-downgrade",
      });
      // a site that hangs would keep the page waiting for good
      let timer: ReturnType<typeof setTimeout>;
      let over = false;
      const end = () => {
        over = true;
        clearTimeout(timer);
      };
      const heard = () => {
        clearTimeout(timer);
        if (over) return;
        timer = setTimeout(() => {
          end();
          logger.write(`error [proxy] no answer (${host})`);
          if (res.headersSent) res.destroy();
          else res.writeHead(504, { "x-gloamscale": "no-answer" }).end();
          proxyReq.abort();
        }, SILENT_MS);
      };
      heard();
      // the page gave up or was closed, so the site needn't go on either
      res.on("close", () => {
        if (over) return;
        const done = res.writableFinished;
        end();
        if (!done) proxyReq.abort();
      });
      proxyReq.addListener("response", (proxyRes) => {
        heard();
        if (trade) {
          onNews(
            this.limit.heard(trade, proxyRes.statusCode, proxyRes.headers),
          );
        }
        proxyRes.on("data", heard);
        try {
          const resHeaders = { ...proxyRes.headers };
          delete resHeaders["content-encoding"];
          res.writeHead(
            proxyRes.statusCode,
            proxyRes.statusMessage,
            resHeaders,
          );
          (proxyRes as unknown as NodeJS.ReadableStream).pipe(res);
        } catch (error) {
          logger.write(`error [proxy] ${(error as Error).message} (${host})`);
          res.destroy();
        }
      });
      proxyReq.addListener("error", (err) => {
        if (over) return;
        end();
        logger.write(`error [proxy] ${err.message} (${host})`);
        res.destroy(err);
      });

      req.pipe(proxyReq as unknown as NodeJS.WritableStream);
    });
    session.defaultSession.webRequest.onHeadersReceived((details, next) => {
      // Cloudflare sets cookies with Partitioned attribute, however `net.request` API
      // doesn't provide a way to specify partition key, so we simply remove it.
      const cookies = details.responseHeaders?.["set-cookie"];
      if (cookies) {
        details.responseHeaders!["set-cookie"] = cookies.map((cookie) => {
          return cookie
            .split(";")
            .filter((part) => part.trim().toLowerCase() !== "partitioned")
            .join(";");
        });
      }
      next({ responseHeaders: details.responseHeaders });
    });
  }
}
