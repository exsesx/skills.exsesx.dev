import "@ui-sdk/web/alert-dialog";
import "@ui-sdk/web/button";
import "@ui-sdk/web/tooltip";
import { clearBookmarks, saved } from "./lib/preferences";
import { base } from "./lib/urls";
import type { Listing } from "./lib/install";

const savedTools = document.querySelector<HTMLElement>("#saved-tools")!;
const clearSaved = document.querySelector("ui-alert-dialog")!;
const confirmation = clearSaved.querySelector("ui-alert-dialog-content")!;
const collection = document.querySelector<HTMLElement>("header .collection")!;
const selection = document.querySelector<HTMLElement>("#install-saved")!;
const count = selection.querySelector("#selection-count")!;
const badge = document.querySelector("#saved-count")!;
const error = document.querySelector<HTMLElement>("#install-error")!;
const verticalRail = matchMedia("(width >= 1024px)");

function positionHints() {
  for (const hint of savedTools.querySelectorAll("ui-tooltip-content")) {
    hint.side = verticalRail.matches ? "left" : "top";
  }
}

verticalRail.addEventListener("change", positionHints);
positionHints();

function syncSelection() {
  document.documentElement.toggleAttribute("data-has-saved", saved.size > 0);
  savedTools.hidden = saved.size === 0;
  count.textContent = String(saved.size);

  if (!saved.size) {
    badge.replaceChildren();
  } else if (badge.textContent !== count.textContent) {
    const digits = document.createElement("span");
    digits.textContent = count.textContent;
    badge.replaceChildren(digits);
  }

  error.hidden = true;
}

clearSaved.addEventListener("openchange", ({ detail }) => {
  if (detail.value) {
    confirmation.querySelector("ui-alert-dialog-title")!.textContent =
      saved.size === 1
        ? "Remove this bookmark?"
        : `Remove all ${saved.size} bookmarks?`;
    confirmation.finalFocus = savedTools.querySelector<HTMLButtonElement>(
      "ui-alert-dialog-trigger button",
    )!;

    return;
  }

  if (detail.returnValue !== "confirm") return;

  collection.toggleAttribute(
    "data-count-pointer",
    ["mouse", "touch", "pen"].includes(detail.source),
  );
  clearBookmarks();

  confirmation.finalFocus =
    document.querySelector<HTMLButtonElement>(
      '#empty[data-state="saved"]:not([hidden]) [data-empty="saved"] button',
    ) ?? collection.querySelector<HTMLElement>("[data-checked], a:last-child")!;
});

async function prepareInstaller() {
  const [dialog, response] = await Promise.all([
    import("./install-dialog"),
    fetch(`${base}skills.json`),
  ]);

  if (!response.ok)
    throw new Error(`Catalog request failed: ${response.status}`);

  const listings: Listing[] = await response.json();

  return (trigger: HTMLButtonElement, id?: string) => {
    dialog.openInstall(trigger, listings, id ? new Set([id]) : saved, id);
  };
}

let installer: ReturnType<typeof prepareInstaller> | undefined;

async function openInstaller(button: HTMLButtonElement, id?: string) {
  error.hidden = true;

  try {
    installer ??= prepareInstaller();
    const open = await installer;
    open(button, id);
  } catch {
    installer = undefined;
    error.textContent = "Couldn’t load commands. Select Install to retry.";
    error.hidden = false;
  }
}

for (const trigger of document.querySelectorAll<
  HTMLElementTagNameMap["ui-button"]
>("ui-button[data-install]")) {
  const button = trigger.querySelector("button")!;
  const skillId = trigger === selection ? undefined : trigger.dataset.install;

  trigger.addEventListener("action", ({ detail }) => {
    detail.waitUntil(openInstaller(button, skillId));
  });
}

document.addEventListener("bookmarkschange", syncSelection);
syncSelection();
