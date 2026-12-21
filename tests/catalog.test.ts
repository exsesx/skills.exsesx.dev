import { expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import { loadImage } from "@napi-rs/canvas";
import { site } from "../site.config.ts";
import data from "../src/data/skills.json";
import { categories, skillSchema } from "../src/lib/schema";
import { installPlan } from "../src/lib/install";
import { decisions } from "../src/data/decisions";

const skills = skillSchema.array().parse(data);
const read = (path: string) => Bun.file(`dist/${path}`).text();
const categoryPaths = categories.map(
  (name) => `category/${name.toLowerCase().replaceAll(" ", "-")}/`,
);

test("only public listings can carry a publisher URL", () => {
  const listing = skills.find((skill) => skill.access === "Public")!;
  const privateSkill = skills.find((skill) => skill.access === "Private")!;

  for (const invalid of [
    { ...listing, access: "Paid" },
    { ...listing, access: "Private" },
    { ...listing, link: listing.link + "?token=123" },
    { ...listing, link: "https://private.example/test" },
    { ...privateSkill, source: "instructions" },
    { ...privateSkill, path: "./file" },
    { ...privateSkill, summary: "A summary with a /local/path" },
  ]) {
    expect(skillSchema.safeParse(invalid).success).toBe(false);
  }
});

test("the build contains only the approved metadata, pages and assets", async () => {
  const files = readdirSync("dist", { recursive: true, withFileTypes: true });
  const expected = new Set([
    "404.html",
    "_headers",
    "index.html",
    "llms-full.txt",
    "llms.txt",
    "mark.svg",
    "og/catalog.jpg",
    "og/keepfile.mp4",
    "robots.txt",
    "sitemap.xml",
    "skills.json",
    "stack.svg",
    "grain.svg",
    "apple-touch-icon.png",
    "decisions/index.html",
    "decisions.json",
    "decisions/rss.xml",
    ...categoryPaths.map((path) => `${path}index.html`),
  ]);

  for (const { id } of skills) {
    expected.add(`skills/${id}/index.html`);
    expected.add(`skills/${id}.md`);
    expected.add(`og/${id}.jpg`);
  }

  for (const file of files) {
    if (file.isDirectory()) continue;

    const path = `${file.parentPath}/${file.name}`.replace(/^dist\//, "");
    if (/^_astro\/[^/]+\.(css|woff2|js)$/.test(path)) continue;

    expect(expected.delete(path), path).toBe(true);

    if (
      path.endsWith(".jpg") ||
      path.endsWith(".png") ||
      path === "og/keepfile.mp4"
    )
      continue;

    const content = (await read(path)).replaceAll(
      /https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/blob\/[\w.-]+\/\.agents\//g,
      "",
    );
    expect(
      /(?:~\/|\/Users\/|\/home\/|\.agents\/|\.codex\/|sources\.json|["'](?:origin|frecency|score|command|path|source)["']\s*:)/.test(
        content,
      ),
      path,
    ).toBe(false);
  }

  expect([...expected]).toEqual([]);
});

test("HTML, sitemap, agent formats and JSON agree on every entry", async () => {
  const [home, sitemap, index, full, json] = await Promise.all([
    read("index.html"),
    read("sitemap.xml"),
    read("llms.txt"),
    read("llms-full.txt"),
    read("skills.json"),
  ]);
  const feed = JSON.parse(json);
  const unique = new Set(skills.map((skill) => skill.id));

  expect(unique.size).toBe(skills.length);
  expect(feed).toHaveLength(skills.length);
  expect(sitemap.match(/<loc>/g)).toHaveLength(
    skills.length + categories.length + 2,
  );
  expect(sitemap).toContain(`<loc>${site}</loc>`);
  expect(await read("robots.txt")).toContain(`Sitemap: ${site}sitemap.xml`);
  expect(await read("_headers")).toContain(`${site.pathname}_astro/*`);
  expect(index).toContain(`[All summaries](${site}llms-full.txt)`);
  expect(index).toContain(`[Structured catalog](${site}skills.json)`);

  for (const { id, ...metadata } of skills) {
    const url = `${site}skills/${id}/`;
    const markdown = `${site}skills/${id}.md`;
    const entry = await read(`skills/${id}.md`);
    const page = await read(`skills/${id}/index.html`);

    expect(feed).toContainEqual({ name: id, ...metadata, url, markdown });
    expect(home).toContain(`href="${site.pathname}skills/${id}/"`);
    expect(entry).toContain(`[Keepfile](${url})`);
    expect(sitemap).toContain(`<loc>${url}</loc>`);
    expect(index).toContain(`[${id}](${markdown})`);
    expect(entry).toContain(metadata.summary);
    expect(full).toContain(`#${entry.trimEnd()}`);

    if (metadata.access === "Public") {
      expect(entry).toContain(metadata.link);
      expect(page).toContain(`href="${metadata.link}"`);
    } else {
      expect(entry).not.toContain("[Publisher]");
      expect(page).not.toContain("View original");
    }
  }
});

test("direct category links serve only matching cards and source links before any script runs", async () => {
  const sitemap = await read("sitemap.xml");

  for (const [index, category] of categories.entries()) {
    const path = categoryPaths[index]!;
    const html = await read(`${path}index.html`);
    const expected = skills
      .filter((skill) => skill.category === category)
      .map(({ id }) => id)
      .sort();
    const cards = [...html.matchAll(/<li [^>]*data-id="([^"]+)"/g)].map(
      (match) => match[1],
    );
    const links = [...html.matchAll(/data-ref="([^"]+)"/g)].map(
      (match) => match[1],
    );

    expect(cards.sort()).toEqual(expected);
    expect(links.sort()).toEqual(expected);
    expect(html).toContain(`id="category" default-value="${category}"`);
    expect(html).toContain(
      `<h2>${category}</h2><span>${expected.length} skills</span>`,
    );
    expect(sitemap).toContain(`<loc>${site}${path}</loc>`);
  }
});

test("install commands include only saved public skills and group them by publisher", async () => {
  const feed = JSON.parse(await read("skills.json"));
  const saved = new Set([
    "api-design",
    "code-review",
    "tdd",
    "emil-animate",
    "ra",
    "rex",
    "missing",
  ]);
  const plan = installPlan(feed, saved);

  expect(plan).toEqual({
    count: 3,
    restricted: 2,
    manual: [
      {
        name: "rex",
        link: "https://www.superlogical.com/rex/docs/reference/cli",
      },
    ],
    commands: [
      "bunx skills@latest add https://skills.kitlangton.com/skills/api-design/SKILL.md --skill api-design --project",
      "bunx skills@latest add mattpocock/skills --skill code-review tdd --project",
    ].join(" &&\n"),
  });

  const all = installPlan(feed, new Set(skills.map(({ id }) => id)));
  const published = skills.filter((skill) => skill.access === "Public");

  expect(all.manual.map(({ name }) => name)).toEqual(["cua-driver", "rex"]);
  expect(all.count).toBe(published.length - all.manual.length);
  expect(all.restricted).toBe(skills.length - published.length);

  for (const [runner, prefix] of [
    ["skills", "skills"],
    ["bunx", "bunx skills@latest"],
    ["npx", "npx skills@latest"],
    ["pnpm", "pnpm dlx skills@latest"],
    ["yarn", "yarn dlx skills@latest"],
  ] as const) {
    for (const scope of ["project", "global"] as const) {
      const actual = installPlan(feed, saved, runner, scope);
      const expected = plan.commands
        .replaceAll("bunx skills@latest", prefix)
        .replaceAll("--project", `--${scope}`);

      expect(actual.commands).toEqual(expected);
    }
  }
});

test("decisions have stable anchors, public metadata and working links for current skills", async () => {
  const html = await read("decisions/index.html");
  const records = JSON.parse(await read("decisions.json"));
  const rss = await read("decisions/rss.xml");
  const current = new Set(skills.map(({ id }) => id));

  expect(html).toContain(
    `type="application/rss+xml" href="${site.pathname}decisions/rss.xml"`,
  );
  expect(rss.match(/<item>/g)).toHaveLength(decisions.length);
  expect(records).toHaveLength(decisions.length);
  expect(new Set(decisions.map(({ id }) => id)).size).toBe(records.length);
  expect(await read("sitemap.xml")).toContain(`<loc>${site}decisions/</loc>`);
  expect(await read("llms.txt")).toContain(
    `[Decision records](${site}decisions.json)`,
  );
  expect(
    records.find((r: { id: string }) => r.id === "ADR-005").skills,
  ).toHaveLength(46);
  expect(
    records.find((r: { id: string }) => r.id === "ADR-001").skills,
  ).toHaveLength(15);

  for (const record of decisions) {
    const anchor = record.id.toLowerCase();

    expect(html).toContain(`id="${anchor}"`);
    expect(records).toContainEqual({
      ...record,
      url: `${site}decisions/#${anchor}`,
    });
    expect(rss).toContain(`<guid>${site}decisions/#${anchor}</guid>`);
    expect(rss).toContain(
      `<pubDate>${new Date(record.date).toUTCString()}</pubDate>`,
    );

    if (record.related)
      expect(decisions.some(({ id }) => id === record.related)).toBe(true);

    for (const id of record.skills) {
      expect(html.includes(`href="${site.pathname}skills/${id}/"`)).toBe(
        current.has(id),
      );
    }
  }
});

test("the homepage advertises a fast-start MP4 without loading it in the page", async () => {
  const home = await read("index.html");
  const video = "og/keepfile.mp4";
  const bytes = Buffer.from(await Bun.file(`dist/${video}`).arrayBuffer());
  const metadata = bytes.indexOf("moov");

  expect(bytes.toString("ascii", 4, 8)).toBe("ftyp");
  expect(metadata).toBeGreaterThan(0);
  expect(metadata).toBeLessThan(bytes.indexOf("mdat"));
  expect(bytes.includes("avc1")).toBe(true);

  expect(home).toContain(`property="og:video" content="${site}${video}"`);
  expect(
    home.includes(`property="og:video:secure_url" content="${site}${video}"`),
  ).toBe(site.protocol === "https:");
  expect(home).toContain('property="og:video:type" content="video/mp4"');
  expect(home).toContain('property="og:video:width" content="1200"');
  expect(home).toContain('property="og:video:height" content="630"');
  expect(home).not.toMatch(/<(?:video|source|link)\b[^>]*\.mp4/);
});

test("only branch previews exclude the entire build from indexing", async () => {
  const preview = Boolean(process.env.PREVIEW_HOST);
  const headers = await read("_headers");
  const home = await read("index.html");

  expect(headers.includes("X-Robots-Tag: noindex")).toBe(preview);
  expect(home.includes('name="robots" content="noindex"')).toBe(preview);
});

test("every shared URL has a matching 1200 × 630 image and canonical metadata", async () => {
  const pages = [
    "",
    "decisions/",
    ...categoryPaths,
    ...skills.map(({ id }) => `skills/${id}/`),
  ];
  const icon = await loadImage("dist/apple-touch-icon.png");

  expect([icon.width, icon.height]).toEqual([180, 180]);

  for (const path of pages) {
    const html = await read(path + "index.html");
    const url = `${site}${path}`;
    const card = html.match(/property="og:image" content="([^"]+)"/)?.[1];
    const structured = html.match(
      /<script type="application\/ld\+json">(.+?)<\/script>/,
    )?.[1];

    if (!card || !structured) {
      throw new Error(
        `Missing social or structured metadata for ${path || "/"}`,
      );
    }

    expect(html).toContain(`rel="canonical" href="${url}"`);
    expect(html).toContain(
      `rel="apple-touch-icon" sizes="180x180" href="${site.pathname}apple-touch-icon.png"`,
    );
    expect(html).toContain(`property="og:url" content="${url}"`);
    if (path) expect(html).not.toContain('property="og:video"');
    expect(html).toContain(`name="twitter:image" content="${card}"`);
    expect(JSON.parse(structured)).toMatchObject({
      url,
      image: card,
      isPartOf: { url: site.href },
    });
    expect(card).toStartWith(`${site}og/`);

    for (const [, link] of html.matchAll(/(?:href|src)="(\/[^"]*)"/g)) {
      expect(link).toStartWith(site.pathname);
    }

    const image = await loadImage("dist/" + card.slice(site.href.length));

    expect([image.width, image.height]).toEqual([1200, 630]);
  }
});
