import type { APIRoute } from "astro";
import { siteRoot } from "../lib/urls";
import { catalog } from "../lib/catalog";

export const GET: APIRoute = async ({ url }) => {
  const root = siteRoot(url);
  const skills = await catalog();

  return Response.json(
    skills.map(({ id, ...data }) => ({
      name: id,
      ...data,
      url: new URL(`skills/${id}/`, root),
      markdown: new URL(`skills/${id}.md`, root),
    })),
  );
};
