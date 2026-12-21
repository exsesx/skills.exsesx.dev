import type { APIRoute } from "astro";
import { categoryPath, siteRoot } from "../lib/urls";
import { catalog } from "../lib/catalog";
import { categories } from "../lib/schema";

export const GET: APIRoute = async ({ url }) => {
  const root = siteRoot(url);
  const skills = await catalog();
  const paths = [
    "",
    "decisions/",
    ...categories.map(categoryPath),
    ...skills.map(({ id }) => `skills/${id}/`),
  ];
  const urls = paths.map(
    (path) => `  <url><loc>${new URL(path, root)}</loc></url>`,
  );

  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join("\n")}
</urlset>
`,
    { headers: { "Content-Type": "application/xml" } },
  );
};
