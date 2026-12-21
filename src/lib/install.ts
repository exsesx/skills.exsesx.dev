import type { Skill } from "./schema";

export type Listing = {
  name: string;
  access: Skill["access"];
  link?: string;
};

export const runners = {
  bunx: "bunx skills@latest",
  npx: "npx skills@latest",
  pnpm: "pnpm dlx skills@latest",
  yarn: "yarn dlx skills@latest",
  skills: "skills",
} as const;

export type Runner = keyof typeof runners;
export type Scope = "project" | "global";

export function installSource(name: string, link: string) {
  const repo = link.match(
    /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/blob\/[\w.-]+\/(?:[\w.-]+\/)*SKILL\.md$/,
  );

  if (repo) return repo[1];
  if (link === `https://skills.kitlangton.com/skills/${name}/SKILL.md`)
    return link;
  if (link === "https://anoma.ly/hex/skill.md" && name === "hex") return link;

  return undefined;
}

export function installPlan(
  listings: Listing[],
  saved: Set<string>,
  runner: Runner = "bunx",
  scope: Scope = "project",
) {
  const sources = new Map<string, string[]>();
  const manual: { name: string; link: string }[] = [];
  let count = 0;
  let restricted = 0;

  for (const { name, access, link } of listings) {
    if (!saved.has(name)) continue;

    if (access !== "Public") {
      restricted++;
      continue;
    }

    if (!link || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name)) continue;

    const source = installSource(name, link);

    if (!source) {
      manual.push({ name, link });
      continue;
    }

    const names = sources.get(source) ?? [];
    names.push(name);
    sources.set(source, names);
    count++;
  }

  const commands = [...sources].map(
    ([source, names]) =>
      `${runners[runner]} add ${source} --skill ${names.join(" ")} --${scope}`,
  );

  return { commands: commands.join(" &&\n"), count, manual, restricted };
}
