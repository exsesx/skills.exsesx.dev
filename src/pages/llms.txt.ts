import type { APIRoute } from "astro";
import { siteRoot } from "../lib/urls";
import { catalog } from "../lib/catalog";
import { categories } from "../lib/schema";

export const GET: APIRoute = async ({ url }) => {
  const root = siteRoot(url);
  const skills = await catalog();
  const lines = [
    "# Keepfile",
    "",
    "> Oleh Vanin’s catalog of agent skills. Each entry describes a task. Only public entries link to a publisher.",
    "",
    "## Catalog",
    "",
    `- [All summaries](${new URL("llms-full.txt", root)})`,
    `- [Structured catalog](${new URL("skills.json", root)})`,
    `- [Decision records](${new URL("decisions.json", root)}): additions, trials, replacements, and removals.`,
  ];

  for (const category of categories) {
    const group = skills.filter((skill) => skill.category === category);

    if (!group.length) continue;

    lines.push("", `## ${category}`, "");

    for (const { id, summary } of group) {
      lines.push(`- [${id}](${new URL(`skills/${id}.md`, root)}): ${summary}`);
    }
  }

  return new Response(lines.join("\n") + "\n", {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
};
