import { createApp, watch } from "vue";
import App from "./web/App.vue";
import BrowserApp from "./web/browser/BrowserApp.vue";
import * as I18n from "./web/i18n";
import * as Data from "./assets/data";
import { initConfig, AppConfig } from "./web/Config";
import { Host } from "./web/background/IPC";
import { pictures } from "./web/ui/art";
import { applyTheme } from "./web/gloam/themes";
import { loadTiers } from "./web/gloam/tiers";
/** An error nobody caught, so that a report can name it */
function problem(e: unknown) {
  const err = e as Error | undefined;
  const text = `${err?.message ?? String(e)} ${err?.stack?.split("\n").slice(1, 4).join(" ") ?? ""}`;
  fetch("/status/problem", {
    method: "POST",
    headers: { "x-gloamscale": "1" },
    body: text,
  }).catch(() => {});
}
window.addEventListener("error", (e) => problem(e.error ?? e.message));
window.addEventListener("unhandledrejection", (e) => problem(e.reason));

(async function () {
  await initConfig();
  const i18nPlugin = await I18n.init(AppConfig().language);
  await Data.init(AppConfig().language);
  await Host.init();
  await loadTiers().catch((e) => console.warn("No tier data", e));

  watch(
    () => AppConfig().gloam.art,
    (on) => {
      pictures.value = on;
    },
    { immediate: true },
  );
  watch(() => AppConfig().gloam.theme, applyTheme, { immediate: true });

  watch(
    () => AppConfig().language,
    async () => {
      await Data.loadForLang(AppConfig().language);
      await I18n.loadLang(AppConfig().language);
    },
  );

  const app = createApp(Host.isBrowserTab ? BrowserApp : App);
  app.use(i18nPlugin);
  app.config.errorHandler = (e) => {
    console.error(e);
    problem(e);
  };
  app.mount("#app");
  if (import.meta.env.DEV) {
    app.config.performance = true;
    console.error("DEV MODE");
  }
})();
