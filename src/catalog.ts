import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import "@ui-sdk/web/segmented-control";
import "@ui-sdk/web/toggle";
import { rubberBand } from "@ui-sdk/core/gesture";
import { enableSegments, horizontalDrag, horizontalMotion, isPointer } from "./gestures";
import { base, categoryPath } from "./lib/urls";
import { saved, setSaved, store } from "./lib/preferences";

const list = document.querySelector<HTMLUListElement>("#skills")!;
const toolbar = document.querySelector<HTMLElement>(".toolbar")!;
const results = document.querySelector<HTMLElement>("#results")!;
const hint = document.querySelector<HTMLElement>(".swipe-hint")!;
const resultMotion = horizontalMotion(results);
const sourceTemplate = document.querySelector<HTMLTemplateElement>("#source-groups");
const sources = (sourceTemplate?.content ?? document).querySelector<HTMLElement>("#sources")!;
const accordion = sources.querySelector("ui-accordion")!;
const expand = sources.querySelector("#expand button")!;
const empty = document.querySelector<HTMLElement>("#empty")!;
const search = document.querySelector("ui-input")!;
const input = search.querySelector("input")!;
const reset = document.querySelector<HTMLElementTagNameMap["ui-button"]>("#clear-filters")!;
const category = document.querySelector<HTMLElementTagNameMap["ui-select"]>("#category")!;
const access = document.querySelector<HTMLElementTagNameMap["ui-select"]>("#access")!;
const sort = document.querySelector<HTMLElementTagNameMap["ui-select"]>("#sort")!;
const collection = document.querySelector<HTMLElementTagNameMap["ui-segmented-control"]>("#collection")!;
const layout = document.querySelector<HTMLElementTagNameMap["ui-segmented-control"]>("#layout")!;
const compact = layout.querySelector('[value="compact"]')!;
const surprise = document.querySelector<HTMLElementTagNameMap["ui-button"]>("#surprise")!;
const stack = document.querySelector<HTMLImageElement>(".stack img")!;
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const bars = document.querySelectorAll<HTMLElement>(".bars ui-button");
const chartTitle = document.querySelector(".chart-heading h2")!;
const chartTotal = document.querySelector(".chart-heading span")!;
const chartLabel = document.querySelector(".chart")!.getAttribute("aria-label")!;
const counts = new Map([...bars].map((bar) => [bar.dataset.category!, Number(bar.querySelector(".number")!.textContent)]));
counts.set("all", Number(chartTitle.parentElement!.dataset.total));
const mobile = matchMedia("(width <= 760px)");
const touch = matchMedia("(pointer: coarse)");
const hover = matchMedia("(hover: hover) and (pointer: fine)");
const defaultPlaceholder = input.placeholder;

function readItems() {
  return [...list.querySelectorAll("li")].map((element) => ({
    element,
    id: element.dataset.id!,
    category: element.dataset.category!,
    access: element.dataset.access!,
    text: element.textContent.toLowerCase().replaceAll("-", " "),
  }));
}

let items = readItems();
let visible = items;
let preferredView = document.documentElement.dataset.preferred;
let loading = false;

function visibleGroups() {
  return [...accordion.querySelectorAll("ui-accordion-item")].filter((group) => !group.hidden);
}

function updateExpand() {
  const expanded = visibleGroups().every((group) => accordion.value.includes(group.value!));
  expand.textContent = expanded ? "Collapse all" : "Expand all";
}

function updateSources() {
  if (!sources.isConnected) sourceTemplate?.replaceWith(sources);

  if (!accordion.matches(":defined")) {
    void import("@ui-sdk/web/accordion").then(updateExpand);
  }

  const positions = new Map(visible.map(({ id }, index) => [id, index]));

  for (const group of accordion.querySelectorAll("ui-accordion-item")) {
    const panel = group.querySelector("ui-accordion-panel")!;
    const links = [...panel.querySelectorAll("a")];
    const shown = links.filter((link) => positions.has(link.dataset.ref!));

    group.hidden = !shown.length;
    group.querySelector("button span")!.textContent = String(shown.length);

    for (const link of links) link.hidden = !positions.has(link.dataset.ref!);

    shown.sort((a, b) => positions.get(a.dataset.ref!)! - positions.get(b.dataset.ref!)!);
    panel.append(...shown);
  }

  const count = visibleGroups().length;
  sources.querySelector("h2")!.textContent = count === 1 ? "1 source" : `${count} sources`;
  if (accordion.matches(":defined")) updateExpand();
}

function updateView() {
  const view = preferredView ?? (mobile.matches ? "list" : "grid");
  const selected = mobile.matches && view === "compact" ? "list" : view;

  compact.toggleAttribute("disabled", mobile.matches);
  document.documentElement.dataset.view = selected;

  if (layout.value !== selected) layout.value = selected;

  list.toggleAttribute("hidden", selected === "tree");
  sources.hidden = selected !== "tree" || visible.length === 0;

  if (!sources.hidden) updateSources();
}

function libraryUrl() {
  const query = new URLSearchParams();
  const path = category.value === "all" ? base : categoryPath(String(category.value));

  if (search.value) query.set("q", search.value);
  if (access.value !== "all") query.set("access", String(access.value));
  if (sort.value !== "asc") query.set("sort", String(sort.value));
  if (collection.value === "saved") query.set("saved", "1");

  return query.size ? `${path}?${query}` : path;
}

function showCategory(name = category.value) {
  const count = counts.get(String(name));

  chartTitle.textContent = name === "all" ? chartLabel : String(name);
  chartTotal.textContent = `${count} ${count === 1 ? "skill" : "skills"}`;
}

function revealCategory() {
  const bar = [...bars].find((entry) => entry.dataset.category === category.value);

  if (!bar) return;

  const strip = bar.parentElement!;

  if (strip.scrollWidth <= strip.clientWidth) return;

  const bounds = strip.getBoundingClientRect();
  const button = bar.querySelector("button")!.getBoundingClientRect();

  if (button.left < bounds.left || button.right > bounds.right) {
    strip.scrollLeft += (button.left + button.right - bounds.left - bounds.right) / 2;
  }
}

async function loadLibrary() {
  if (loading) return;

  loading = true;
  list.setAttribute("aria-busy", "true");
  const trigger = category.querySelector("button")!;
  const indicator = setTimeout(() => {
    trigger.ariaBusy = "true";
    document.querySelector("#count")!.textContent = "Loading skills…";
  }, 150);

  try {
    const response = await fetch(base);

    if (!response.ok) throw new Error(`Library request failed: ${response.status}`);

    const page = new DOMParser().parseFromString(await response.text(), "text/html");
    const cards = page.querySelector("#skills")!;
    const groups = page.querySelector<HTMLTemplateElement>("#source-groups")!.content;

    nearby.disconnect();
    list.replaceChildren(...cards.children);
    accordion.replaceChildren(...groups.querySelector("ui-accordion")!.children);
    delete list.dataset.category;
    items = readItems();

    for (const { element } of items) nearby.observe(element);
  } catch {
    location.replace(libraryUrl());

    return;
  } finally {
    clearTimeout(indicator);
    trigger.removeAttribute("aria-busy");
    loading = false;
    list.removeAttribute("aria-busy");
  }

  reorder();
}

function alignResults(first = results) {
  const edge = toolbar.getBoundingClientRect().bottom;

  if (results.getBoundingClientRect().top >= edge - 1) return;

  window.scrollBy({ top: first.getBoundingClientRect().top - edge, behavior: "instant" });
}

function filter() {
  reset.hidden = !search.value && category.value === "all" && access.value === "all";

  if (list.dataset.category && list.dataset.category !== category.value) {
    void loadLibrary();

    return;
  }

  const onlySaved = collection.value === "saved";
  const terms = search.value.trim().toLowerCase().split(/[\s-]+/);

  visible = items.filter((item) => {
    const matches = (!onlySaved || saved.has(item.id))
      && (category.value === "all" || item.category === category.value)
      && (access.value === "all" || item.access === access.value)
      && terms.every((term) => item.text.includes(term));

    item.element.hidden = !matches;

    return matches;
  });

  const count = visible.length;
  const savedCount = list.dataset.category ? saved.size : items.filter(({ id }) => saved.has(id)).length;
  const noBookmarks = onlySaved && !savedCount;

  input.placeholder = onlySaved ? "Search saved skills" : defaultPlaceholder;
  document.querySelector("#count")!.textContent = onlySaved && count !== saved.size
    ? `${count} of ${saved.size} saved`
    : `${count} ${count === 1 ? "skill" : "skills"}`;
  surprise.disabled = !count;
  showCategory();

  for (const bar of bars) {
    const selected = category.value === bar.dataset.category;
    bar.querySelector("button")!.ariaPressed = String(selected);
  }

  empty.hidden = count !== 0;
  empty.dataset.state = noBookmarks ? "saved" : "search";

  updateView();

  const url = libraryUrl();

  if (location.pathname + location.search !== url) {
    document.title = category.value === "all" ? list.dataset.title! : `${category.value} skills | Keepfile`;
    history.replaceState(null, "", url);
    if (touch.matches) alignResults();
  }
}

function reorder() {
  items.sort((a, b) => {
    if (sort.value === "category" && a.category !== b.category) {
      return a.category.localeCompare(b.category, "en");
    }

    const order = a.id.localeCompare(b.id, "en");

    return sort.value === "desc" ? -order : order;
  });

  list.append(...items.map(({ element }) => element));
  filter();
}

search.closest("form")!.addEventListener("submit", (event) => {
  event.preventDefault();
  filter();

  if (touch.matches) input.blur();
});

search.addEventListener("valuechange", (event) => {
  if (event.detail.event instanceof KeyboardEvent && event.detail.event.key === "Escape") {
    event.preventDefault();

    return;
  }

  queueMicrotask(filter);
});
category.addEventListener("valuechange", () => queueMicrotask(() => {
  filter();
  revealCategory();
}));
access.addEventListener("valuechange", () => queueMicrotask(filter));
sort.addEventListener("valuechange", () => queueMicrotask(reorder));

let returnPosition: { url: string; top: number; view: string | undefined } | undefined;

enableSegments(collection, (value, source) => {
  const from = { url: location.href, top: window.scrollY, view: document.documentElement.dataset.view };

  queueMicrotask(() => {
    filter();

    if (source !== "touch") return;

    if (returnPosition?.url === location.href && returnPosition.view === from.view) {
      window.scrollTo({ top: returnPosition.top, behavior: "instant" });
    }

    returnPosition = from;
    resultMotion.settle(value === "saved" ? 20 : -20);
  });
});

horizontalDrag(results, (down) => {
  const toSaved = collection.value === "library";
  const direction = toSaved ? -1 : 1;
  const target = toSaved ? "saved" : "library";
  const bounds = results.getBoundingClientRect();
  const threshold = Math.min(80, bounds.width * 0.22);
  const origin = bounds.left - results.parentElement!.getBoundingClientRect().left;
  let distance = 0;
  let offset = 0;

  resultMotion.grab();
  hint.dataset.target = target;
  hint.style.top = `${Math.max(28, Math.min(bounds.height - 28, down.clientY - bounds.top))}px`;
  hint.hidden = false;

  return {
    move(dx) {
      distance = (origin + dx) * direction;
      offset = distance;
      if (distance < 0) offset = -rubberBand(-distance, 14);
      if (distance > threshold) offset = threshold + rubberBand(distance - threshold, 28);

      resultMotion.move(offset * direction);
      hint.style.opacity = String(Math.max(0, Math.min(1, offset / threshold)));
      hint.toggleAttribute("data-ready", distance >= threshold);
    },
    end(event, velocity, canceled) {
      hint.hidden = true;
      const flick = distance > 20 && velocity * direction > 0.5;

      if (!canceled && (distance >= threshold || flick)) {
        collection.api.setValue(target, { reason: "item-press", event });
      } else {
        resultMotion.settle(offset * direction, 0, velocity);
      }
    },
  };
});

const bookmark = document.querySelector<HTMLTemplateElement>("#bookmark")!;
const nearby = new IntersectionObserver((entries, observer) => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;

    const card = entry.target;
    const id = card.getAttribute("data-id")!;
    const content = document.importNode(bookmark.content, true);
    const toggle = content.querySelector("ui-toggle")!;

    toggle.querySelector("button")!.setAttribute("aria-label", `Save ${id}`);
    toggle.toggleAttribute("default-pressed", saved.has(id));
    toggle.addEventListener("pressedchange", ({ detail }) => {
      const moveFocus = !detail.value && collection.value === "saved" && toggle.contains(document.activeElement);
      const index = visible.findIndex((item) => item.id === id);

      collection.toggleAttribute("data-count-pointer", isPointer(detail.source));
      setSaved(id, detail.value);

      if (moveFocus) {
        const next = visible[index] ?? visible[index - 1];
        const focus = next?.element.querySelector<HTMLButtonElement>(".bookmark button")
          ?? empty.querySelector<HTMLButtonElement>(`[data-empty="${empty.dataset.state}"] button`);
        focus?.focus();
      }
    });

    card.prepend(content);
    observer.unobserve(card);
  }
}, { rootMargin: "600px" });

for (const { element } of items) nearby.observe(element);

for (const bar of bars) {
  const button = bar.querySelector("button")!;

  button.addEventListener("pointerenter", (event) => {
    if (hover.matches && event.pointerType !== "touch") showCategory(bar.dataset.category);
  });
  button.addEventListener("pointerleave", (event) => {
    if (hover.matches && event.pointerType !== "touch") showCategory();
  });
  button.addEventListener("focus", () => {
    if (button.matches(":focus-visible")) showCategory(bar.dataset.category);
  });
  button.addEventListener("blur", () => showCategory());

  bar.addEventListener("action", () => {
    category.value = category.value === bar.dataset.category ? "all" : bar.dataset.category!;
    filter();
    revealCategory();
  });
}

accordion.addEventListener("valuechange", () => queueMicrotask(updateExpand));
sources.querySelector("#expand")!.addEventListener("action", () => {
  const groups = visibleGroups();
  const expanded = groups.every((group) => accordion.value.includes(group.value!));

  accordion.value = expanded ? [] : groups.map((group) => group.value!);
  updateExpand();
});

surprise.addEventListener("action", ({ detail }) => {
  const pick = visible[Math.floor(Math.random() * visible.length)];

  if (!pick) return;

  if (!reducedMotion.matches && isPointer(detail.source)) {
    stack.animate([
      { transform: "translateY(-4%) rotate(3deg)", offset: 0.36 },
      { transform: "translateY(-1%) rotate(1deg)", offset: 0.72 },
    ], { duration: 210, easing: "cubic-bezier(0.25, 0.46, 0.45, 0.94)" });
  }

  location.assign(pick.element.querySelector<HTMLAnchorElement>(".summary-link")!.href);
});

function clearFilters() {
  search.value = "";
  category.value = "all";
  access.value = "all";
  filter();
}

reset.addEventListener("action", ({ detail }) => {
  clearFilters();

  if (detail.source !== "touch") input.focus();
});

for (const action of empty.querySelectorAll("ui-button")) {
  action.addEventListener("action", ({ detail }) => {
    if (empty.dataset.state === "saved") collection.value = "library";

    clearFilters();

    if (detail.source !== "touch") input.focus();
  });
}

document.addEventListener("bookmarkschange", () => {
  for (const toggle of list.querySelectorAll("ui-toggle")) {
    const pressed = saved.has(toggle.parentElement!.dataset.id!);

    if (toggle.pressed !== pressed) toggle.pressed = pressed;
  }

  filter();
});

document.addEventListener("keydown", (event) => {
  if (event.defaultPrevented || event.isComposing || event.metaKey || event.ctrlKey || event.altKey) return;
  if (document.querySelector("ui-dialog-content[data-open], ui-alert-dialog-content[data-open], ui-select-content[data-open]")) return;

  if (event.key === "Escape" && !event.repeat && !event.shiftKey) {
    const searching = document.activeElement === input;

    if (!searching && (reset.hidden || document.querySelector("ui-tooltip-content[data-open]"))) return;

    event.preventDefault();
    if (!reset.hidden) clearFilters();
    if (searching) input.blur();
  }

  if (event.key === "/" && document.activeElement !== input) {
    event.preventDefault();
    input.focus();
  }
}, { capture: true });

enableSegments(layout, (value, source) => {
  const previous = document.documentElement.dataset.view;
  preferredView = value;
  store("atlas.view", preferredView);

  if (source === "touch") {
    const edge = toolbar.getBoundingClientRect().bottom;
    const first = previous !== "tree" && value !== "tree"
      ? visible.find(({ element }) => element.getBoundingClientRect().bottom > edge)?.element
      : undefined;
    const backward = value === "grid" || previous === "tree";

    queueMicrotask(() => {
      updateView();
      alignResults(first);
      resultMotion.settle(backward ? -12 : 12);
    });
  } else if (isPointer(source) && !reducedMotion.matches && document.startViewTransition) {
    document.startViewTransition(updateView);
  } else {
    queueMicrotask(updateView);
  }
});

mobile.addEventListener("change", updateView);

const topLink = document.querySelector<HTMLElement>("#to-top")!;

function updateTopLink() {
  topLink.hidden = window.scrollY < window.innerHeight * 2;
}

window.addEventListener("scroll", updateTopLink, { passive: true });
updateTopLink();

filter();
revealCategory();
