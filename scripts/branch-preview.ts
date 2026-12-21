import { $ } from "bun";

const { WORKERS_CI_BRANCH: branch, PREVIEW_HOST: host } = Bun.env;

if (!branch || !host) {
  throw new Error(
    "Set WORKERS_CI_BRANCH and PREVIEW_HOST for a Cloudflare branch preview.",
  );
}

// Use the same DNS label for the static site's absolute links and Cloudflare's preview.
const label = branch
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, "-")
  .slice(0, 40)
  .replace(/^-|-$/g, "");
const suffix = Bun.hash.wyhash(branch).toString(16).slice(0, 8);
const name = branch === label ? label : `${label || "branch"}-${suffix}`;

switch (Bun.argv[2]) {
  case "build":
    await $`SITE_URL=https://${name}.${host}/ bun run verify`;
    break;

  case "deploy":
    await $`bun run cf previews deploy dist --preview-name ${name} ${Bun.argv.slice(3)}`;
    break;

  default:
    throw new Error("Use build or deploy.");
}
