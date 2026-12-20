import { defineConfig } from "cf/config";
import { site } from "./site.config.ts";

export default defineConfig({
  worker: {
    name: "skills",
    compatibilityDate: "2026-12-18",
    workersDev: false,
    previewUrls: false,
    assets: {
      basePath: site.pathname.replace(/\/$/, "") || "/",
      notFoundHandling: "404-page",
    },
  },
});
