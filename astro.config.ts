import { defineConfig } from "astro/config";
import { isPreview, site } from "./site.config.ts";

export default defineConfig({
  site: site.origin,
  base: site.pathname,
  trailingSlash: "always",
  prerenderConflictBehavior: "error",
  devToolbar: { enabled: false },
  integrations: [
    {
      name: "cloudflare-headers",
      hooks: {
        async "astro:build:done"({ dir }) {
          await Bun.write(
            new URL("_headers", dir),
            `${site.pathname}_astro/*
  Cache-Control: public, max-age=31536000, immutable

${site.pathname}*
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer${isPreview ? "\n  X-Robots-Tag: noindex" : ""}
`,
          );
        },
      },
    },
  ],
  vite: {
    optimizeDeps: {
      // Discovering these on the first interaction can reload the open page in dev.
      include: [
        "@tanstack/highlight/core",
        "@tanstack/highlight/languages/shell",
        "@ui-sdk/web/accordion",
        "@ui-sdk/web/agent",
        "@ui-sdk/web/collapsible",
        "@ui-sdk/web/dialog",
      ],
    },
    server: {
      watch: {
        ignored: ["**/.cloudflare/**"],
      },
      fs: {
        // Setting deny replaces Vite's defaults. Keep them alongside the local tooling.
        deny: [
          ".env",
          ".env.*",
          "*.{crt,pem,key,p12,pfx,cer,der}",
          ".npmrc",
          ".yarnrc.yml",
          "**/.git/**",
          "**/{.agents,.codex,.private,.cloudflare}/**",
        ],
      },
    },
  },
});
