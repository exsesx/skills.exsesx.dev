import { getCollection } from "astro:content";
import type { Skill } from "./schema";

export const title = "Keepfile | Oleh Vanin’s agent skills";
export const description =
  "The agent skills I use to plan, build, and review software. Browse by task or follow a link to the original author.";

export async function catalog(): Promise<Skill[]> {
  const entries = await getCollection("skills");

  return entries
    .map(({ data }) => data)
    .sort((a, b) => a.id.localeCompare(b.id, "en"));
}

export async function skillPaths() {
  const skills = await catalog();

  return skills.map((skill) => ({
    params: { slug: skill.id },
    props: { skill },
  }));
}

export function markdown(skill: Skill, site: URL, heading: "#" | "##") {
  const lines = [
    `${heading} ${skill.id}`,
    "",
    `${skill.category} · ${skill.access}`,
    "",
    skill.summary,
    "",
    `[Keepfile](${new URL(`skills/${skill.id}/`, site)})`,
  ];

  if (skill.access === "Public") {
    lines.push(`[Publisher](${skill.link})`);
  }

  return lines.join("\n");
}
