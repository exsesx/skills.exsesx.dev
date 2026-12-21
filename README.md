# Keepfile

A searchable catalog of the agent skills I use. Astro builds the entire site from [reviewed listings](src/data/skills.json). Every skill has a permanent HTML page, a Markdown summary and a social image.

## Development

Use Bun 1.5.0. The site needs no credentials, API calls or installed agent skills to build.

```sh
bun install --frozen-lockfile
bun run dev
```

`bun run verify` checks types, builds the site and tests the generated output. Bun’s built-in type checker uses Astro’s [content mapper](https://github.com/withastro/astro/tree/main/packages/language-tools/ts-content-mapper) for `.astro` components. The `--runExternalCode` flag lets the checker run the mapper registered in `tsconfig.json`.

For optional local browser checks, start `bun run preview` and run `bun run test:browser` in a second terminal. These checks use Playwright’s Chromium and WebKit on port 4397.

## Link previews

The homepage advertises a silent 1200 × 630 H.264 video and a matching JPEG poster. Individual skills keep their own images. The browser loads neither social asset during normal navigation.

Run `bun run render:share` with FFmpeg and libx264 installed to regenerate the two files in `public/og/` after artwork changes. The renderer uses the same SVG layers as the homepage. Its decorative wave uses no skill data. Commit the generated files together so regular builds need no video encoder.

## Content

Each record has a unique lowercase ID, category, original one-sentence summary and access level. Public entries link to the publisher. Paid and Private entries have no external link. The [schema](src/lib/schema.ts) rejects extra fields. Review the wording of each summary before making it public.

Select a card to save it or remove it from Saved. The info link opens its summary. The index and summaries work without JavaScript. UI SDK web components handle search, filters, bookmarks and view selection. Bookmarks, appearance, layout and command runner preferences stay in this browser.

Tap or drag across Library and Saved to switch collections. The layout and install scope controls work the same way. Use the arrow keys to switch with a keyboard.

Press `/` to focus search. Press Escape or select × in the search field to clear the query, category and access filter. The current collection, sort and layout stay in place. Escape dismisses an open menu or dialog first.

After you save a skill, two buttons appear at the bottom right of every page. The download icon opens **Install saved** and shows the total bookmark count. The trash icon opens **Clear saved**, which asks before removing the entire list, including skills hidden by filters. Installed skills stay in place.

Astro renders each category with just its cards and source links. A visitor who opens a category directly loads the rest of the library only on switching or clearing the category. Older `?category=Writing` links open `/category/writing/`.

**Install saved** prepares commands for the whole saved collection, even when filters hide some cards. Open a public skill’s summary to install it individually. The `bunx`, `npx`, `pnpm dlx` and `yarn dlx` runners use `skills@latest`. Choose `skills` to run the CLI already on your machine. Each dialog starts in Project scope. Choose Global to install for your user account. Review the highlighted commands and run them in a terminal.

Skills from the same repository share a command. Paid and Private listings are excluded. Documentation-only listings link to the publisher’s instructions. Generated commands leave telemetry settings to the Skills CLI. The site never executes commands or sends bookmarks to a server.

The [decision records](src/data/decisions.ts) preserve dated changes to the library. Add a record for a new decision and keep past skill lists intact when the catalog changes. Old `#decisions` and `#adr-010` links open the corresponding history page or record.

| Path                 | Contents                                                        |
| -------------------- | --------------------------------------------------------------- |
| `/category/{slug}/`  | Static category page                                            |
| `/decisions/`        | History of additions, trials, replacements and removals         |
| `/decisions.json`    | Public records with dates, sources, reasons and affected skills |
| `/decisions/rss.xml` | RSS feed of decision records                                    |
| `/skills/{id}/`      | Individual skill                                                |
| `/skills/{id}.md`    | Markdown summary                                                |
| `/llms.txt`          | Links grouped by category                                       |
| `/llms-full.txt`     | All public summaries                                            |
| `/skills.json`       | Catalog with canonical and Markdown URLs                        |
| `/sitemap.xml`       | Indexable HTML pages                                            |

## URLs and hosting

During development, absolute links follow the request’s host and port. Static builds use `SITE_URL`, including its path prefix. It defaults to `http://127.0.0.1:4397/` for local preview. Build separately for each target because the generated Markdown, JSON, sitemap and social images contain absolute URLs.

```sh
SITE_URL=https://preview.example.org/teams/keepfile/ bun run deploy:check
SITE_URL=https://skills.exsesx.dev/ bun run deploy:check
```

Each command verifies the build and runs a Cloudflare dry run. Neither publishes anything. Use the same `SITE_URL` for the build, preview, browser checks and deployment of a given target.

Cloudflare Workers Static Assets serves `dist/` at the configured path. The Cloudflare CLI and Astro content mapper use Node.js during development and deployment. Use Node.js 24 LTS or newer. The deployed site needs no server runtime. For a subdirectory deployment, the host controls the origin’s `/robots.txt` and can point it at the mounted sitemap.

## Releases

Cloudflare Workers Builds publishes the `skills` Worker from GitHub. Both build configurations use `BUN_VERSION=1.5.0`.

| Target         | Build command                         | Deploy command                         |
| -------------- | ------------------------------------- | -------------------------------------- |
| `main`         | `bun run verify`                      | `bun run cf deploy dist`               |
| Branch preview | `bun scripts/branch-preview.ts build` | `bun scripts/branch-preview.ts deploy` |

Production sets `SITE_URL=https://skills.exsesx.dev/`. The Cloudflare custom domain serves both production and previews. Only the preview build settings set `PREVIEW_HOST=skills.exsesx.dev`.

The [preview script](scripts/branch-preview.ts) uses Cloudflare’s `WORKERS_CI_BRANCH` for the deployment name and all generated URLs. A branch named `filters` gets `https://filters.skills.exsesx.dev/`. Names that need shortening or normalization get a short hash suffix. Anyone with the link can open a preview. Both the HTTP headers and HTML request `noindex`.

Each Cloudflare build must pass `bun run verify` before publishing. [GitHub Actions](.github/workflows/checks.yml) runs the same command on pushes to `main` and pull requests targeting it.
