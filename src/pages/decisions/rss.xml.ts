import type { APIRoute } from "astro";
import { decisions } from "../../data/decisions";
import { siteRoot } from "../../lib/urls";

function escapeXml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

export const GET: APIRoute = ({ url }) => {
  const page = new URL("decisions/", siteRoot(url));
  const items = decisions.map((record) => {
    const link = escapeXml(new URL(`#${record.id.toLowerCase()}`, page).href);

    return `    <item>
      <title>${record.id} · ${escapeXml(record.title)}</title>
      <link>${link}</link>
      <guid>${link}</guid>
      <pubDate>${new Date(record.date).toUTCString()}</pubDate>
      <description>${escapeXml(record.reason)}</description>
    </item>`;
  });

  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>Decision records | Keepfile</title>
    <link>${escapeXml(page.href)}</link>
    <description>What changed in my skill library and why.</description>
${items.join("\n")}
  </channel>
</rss>
`,
    { headers: { "Content-Type": "application/rss+xml; charset=utf-8" } },
  );
};
