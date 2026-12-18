import type { APIRoute } from "astro";
import { siteRoot } from "../../lib/urls";
import { markdown, skillPaths } from "../../lib/catalog";
import type { Skill } from "../../lib/schema";

export const getStaticPaths = skillPaths;

export const GET: APIRoute<{ skill: Skill }> = ({ props, url }) =>
  new Response(markdown(props.skill, siteRoot(url), "#") + "\n", {
    headers: { "Content-Type": "text/markdown; charset=utf-8" },
  });
