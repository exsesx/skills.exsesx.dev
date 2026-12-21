import "@ui-sdk/web/dialog";
import "@ui-sdk/web/segmented-control";
import {
  createHighlighter,
  type HighlightDecoration,
} from "@tanstack/highlight/core";
import { shell } from "@tanstack/highlight/languages/shell";
import { enableSegments } from "./gestures";
import { installPlan, runners, type Listing, type Runner } from "./lib/install";
import { preference, store } from "./lib/preferences";
import "./styles/install.css";

const highlighter = createHighlighter({ languages: [shell] });
const dialog = document.querySelector("ui-dialog")!;
const content = dialog.querySelector("ui-dialog-content")!;
const title = dialog.querySelector("ui-dialog-title")!;
const description = dialog.querySelector("ui-dialog-description")!;
const options = dialog.querySelector<HTMLElement>(".install-options")!;
const runner = options.querySelector("ui-select")!;
const scope = options.querySelector("ui-segmented-control")!;
const preview = dialog.querySelector<HTMLElement>(".command-preview")!;
const skipped = dialog.querySelector<HTMLElement>("#install-skipped")!;
const manual = dialog.querySelector<HTMLElement>("#install-manual")!;
const copyRow = dialog.querySelector<HTMLElement>(".copy-row")!;
const feedback = copyRow.querySelector('[role="status"]')!;
const copyLabel = copyRow.querySelector("button span")!;

function highlight(commands: string) {
  const decorations: HighlightDecoration[] = [];

  for (const match of commands.matchAll(/--[a-z-]+|&&/g)) {
    decorations.push({
      className: match[0] === "&&" ? "operator" : "flag",
      range: [match.index, match.index + match[0].length],
    });
  }

  return highlighter.highlightToHtml(commands, { lang: "shell", decorations });
}

function showPublishers(publishers: { name: string; link: string }[]) {
  manual.hidden = !publishers.length;
  const links = manual.querySelector("span")!;
  links.replaceChildren();

  for (const publisher of publishers) {
    const link = document.createElement("a");
    link.href = publisher.link;
    link.textContent = publisher.name;

    if (links.childNodes.length) links.append(", ");

    links.append(link);
  }
}

let renderCommands: () => void;

export function openInstall(
  trigger: HTMLButtonElement,
  listings: Listing[],
  selected: Set<string>,
  id?: string,
) {
  const lastRunner = preference("atlas.runner");
  runner.value =
    lastRunner && Object.hasOwn(runners, lastRunner) ? lastRunner : "bunx";
  scope.value = "project";
  content.finalFocus = trigger;

  const { count, manual, restricted } = installPlan(listings, selected);
  const label = count === 1 ? "1 skill" : `${count} skills`;
  title.textContent = id ? `Install ${id}` : `Install ${label}`;
  skipped.hidden = !restricted || !count;
  skipped.textContent =
    restricted === 1
      ? "1 paid or private skill excluded."
      : `${restricted} paid or private skills excluded.`;
  showPublishers(manual);
  options.hidden = !count;
  preview.hidden = !count;
  copyRow.hidden = !count;

  renderCommands = () => {
    feedback.textContent = "";

    if (!count) {
      title.textContent = "Saved skills";
      description.textContent = manual.length
        ? "These skills need a separate setup."
        : "Only public skills have install commands. Your saved skills are paid or private.";
      preview.replaceChildren();

      return;
    }

    const target = scope.value === "global" ? "global" : "project";
    const { commands } = installPlan(
      listings,
      selected,
      runner.value as Runner,
      target,
    );
    const commandCount = commands.split("\n").length;

    description.textContent =
      target === "project"
        ? "Run in your project folder."
        : "Install for all your projects.";
    preview.style.setProperty("--commands", String(commandCount));
    preview.innerHTML = highlight(commands);
    preview.scrollTop = 0;
    copyLabel.textContent =
      commandCount === 1 ? "Copy command" : "Copy commands";
  };

  renderCommands();
  void dialog.api.open();
}

runner.addEventListener("valuechange", ({ detail }) => {
  store("atlas.runner", String(detail.value));
  queueMicrotask(renderCommands);
});
enableSegments(scope, () => queueMicrotask(renderCommands));

copyRow.querySelector("ui-button")!.addEventListener("action", async () => {
  const code = preview.querySelector("code")!;

  try {
    await navigator.clipboard.writeText(code.textContent);
    feedback.textContent = "Copied";
  } catch {
    window.getSelection()?.selectAllChildren(code);
    feedback.textContent = "Copy manually.";
  }
});
