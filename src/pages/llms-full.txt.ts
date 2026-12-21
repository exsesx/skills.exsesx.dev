import type { APIRoute } from "astro";
import { siteRoot } from "../lib/urls";
import { catalog, markdown } from "../lib/catalog";

export const GET: APIRoute = async ({ url }) => {
  const root = siteRoot(url);
  const skills = await catalog();
  const entries = skills.map((skill) => markdown(skill, root, "##"));

  return new Response(
    ["# Keepfile | Oleh Vanin’s agent skills", ...entries].join("\n\n") + "\n",
    {
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    },
  );
};
