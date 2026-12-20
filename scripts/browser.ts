import assert from "node:assert/strict";
import { chromium, webkit, type Locator, type Page } from "playwright";
import listings from "../src/data/skills.json";
import { site } from "../site.config.ts";

const origin = "http://127.0.0.1:4397";
const home = new URL(site.pathname, origin).href;
const widths = [
  320, 360, 375, 380, 390, 402, 410, 411, 412, 430, 460, 500, 559, 560,
  760, 820, 901, 1023, 1024, 1031, 1069, 1070, 1085, 1190, 1440,
];

async function choose(page: Page, field: string, value: string) {
  const trigger = page.getByRole("combobox", { name: field });

  await trigger.click();
  await page.getByRole("option", { name: value, exact: true }).click();

  assert.equal(await trigger.textContent(), value);
}

async function checkLayout(page: Page) {
  for (const width of widths) {
    await page.setViewportSize({ width, height: 840 });

    const metrics = await page.evaluate(() => {
      const elements = document.querySelectorAll<HTMLElement>("header, .card, h2, .pill, .toolbar");
      const button = document.querySelector("#surprise button")!;
      const bounds = button.getBoundingClientRect();
      const icon = button.querySelector("svg")!.getBoundingClientRect();
      const label = button.querySelector("span")!.getBoundingClientRect();
      const brand = document.querySelector("header .brand")!.getBoundingClientRect();
      const boundsOf = (selector: string) => [...document.querySelectorAll(selector)]
        .map((element) => element.getBoundingClientRect());
      const links = boundsOf("header nav .pill");
      const preferences = boundsOf("header ui-select-trigger button");
      const controls = [brand, ...links, ...preferences];
      const gaps = links.slice(1).map((rect, i) => rect.left - links[i]!.right);
      const overlaps = controls.some((rect, i) => controls.slice(i + 1).some((other) =>
        rect.left < other.right && rect.right > other.left && rect.top < other.bottom && rect.bottom > other.top
      ));
      const labels = [...document.querySelectorAll("header nav .pill > span:last-of-type")];
      const tabInsets = [...document.querySelectorAll("#collection .pill")].map((item) => {
        const pill = item.getBoundingClientRect();
        const text = item.querySelector(":scope > span:last-child")!.getBoundingClientRect();

        return Math.min(text.left - pill.left, pill.right - text.right);
      });
      const tabs = [...document.querySelectorAll("#collection ui-segmented-control-item")]
        .map((item) => item.getBoundingClientRect().width);

      return {
        horizontalOverflow: [document.documentElement, document.body].some((el) => el.scrollWidth > el.clientWidth),
        target: Math.min(...controls.map((rect) => Math.min(rect.width, rect.height))),
        navGap: Math.min(...gaps),
        overlaps,
        labels: labels.filter((item) => item.getBoundingClientRect().width > 1).map((item) => item.textContent.trim()),
        tabInset: Math.min(...tabInsets),
        tabDelta: Math.abs(tabs[0]! - tabs[1]!),
        overflow: [...elements].filter((item) => item.scrollWidth > item.clientWidth + 1)
          .map((item) => item.textContent.trim().slice(0, 30)),
        search: document.querySelector("input")!.getBoundingClientRect().width,
        offset: Math.abs(icon.left - bounds.left - (icon.top - bounds.top)),
        end: bounds.right - label.right,
        optical: parseFloat(getComputedStyle(button).fontSize) + bounds.height / 2 * (1 - Math.PI / 4),
      };
    });

    assert.deepEqual(metrics.overflow, [], `Overflow at ${width}px: ${metrics.overflow.join(", ")}`);
    assert(!metrics.horizontalOverflow, `Horizontal scroll at ${width}px`);
    assert(metrics.target >= 44, `Header target too small at ${width}px`);
    assert(!metrics.overlaps && metrics.navGap >= 2.9, `Header controls overlap at ${width}px`);
    assert.deepEqual(metrics.labels, ["Library", "Saved", "ADRs", "Agents"]);
    assert(metrics.tabInset >= 8, `Tab label too close to the edge at ${width}px`);
    assert(metrics.tabDelta < 0.1, `Selection changes width at ${width}px`);
    assert(metrics.search > 100, `Search is too narrow at ${width}px`);
    assert(metrics.offset < 1 && Math.abs(metrics.end - metrics.optical) < 1, "Unbalanced pill");
  }
}

async function checkHeader(page: Page) {
  const agents = page.locator("header .agents");
  const before = await agents.boundingBox();
  const grid = page.locator("#skills");
  const initialGrid = await grid.boundingBox();
  const bookmark = page.getByRole("button", { name: "Save api-design", exact: true });

  assert.equal(await agents.getAttribute("href"), `${site.pathname}llms.txt`);
  assert.equal(await agents.getAttribute("target"), "_blank");
  assert(await agents.locator("svg").last().isVisible());
  const insets = await agents.evaluate((link) => {
    const [book, arrow] = link.querySelectorAll("svg");
    const bounds = link.getBoundingClientRect();

    return [book!.getBoundingClientRect().left - bounds.left, bounds.right - arrow!.getBoundingClientRect().right];
  });

  assert(Math.abs(insets[0]! - insets[1]!) < 1, "Unequal Agents pill insets");

  await bookmark.click();
  assert.equal(await page.locator("#saved-count").textContent(), "1");
  assert.deepEqual(await agents.boundingBox(), before);
  assert.deepEqual(await grid.boundingBox(), initialGrid, "First bookmark moved the grid");
  await bookmark.click();

  const ids = listings.slice(0, 100).map(({ id }) => id);
  await page.evaluate((values) => localStorage.setItem("atlas.saved", JSON.stringify(values)), ids);
  await page.reload();
  await page.evaluate(() => document.fonts.ready);
  const withCount = await agents.boundingBox();
  assert.equal(await page.locator("#saved-count").textContent(), String(ids.length));
  await bookmark.click();
  assert.equal(await page.locator("#saved-count").textContent(), String(ids.length - 1));
  assert.deepEqual(await agents.boundingBox(), withCount);
  await page.evaluate(() => localStorage.removeItem("atlas.saved"));
  await page.reload();
}

async function checkCategory(page: Page) {
  const writing = `${home}category/writing/`;
  const expected = listings.filter(({ category }) => category === "Writing").length;
  const results = page.locator("#skills li:visible");

  await page.route("**/*", (route) => route.request().resourceType() === "script" ? route.abort() : route.continue());
  await page.goto(`${home}?category=Writing`, { waitUntil: "commit" });
  await page.waitForURL(writing);
  assert.equal(await results.count(), expected);
  assert.equal(await page.locator(".chart-heading h2").textContent(), "Writing");
  assert.equal(await page.locator("#category").getAttribute("default-value"), "Writing");
  assert.equal(await page.locator('.bars [aria-pressed="true"]').count(), 1);

  await page.evaluate(() => localStorage.setItem("atlas.saved", JSON.stringify(["emil-unslop-writing", "humanizer"])));
  await page.goto(`${writing}?q=writing&access=Public&saved=1&sort=desc`);
  assert.equal(await results.getAttribute("data-id"), "humanizer");
  assert.equal(await page.locator("ui-input input").inputValue(), "writing");

  await page.evaluate(() => localStorage.setItem("atlas.view", "tree"));
  await page.reload();
  assert.equal(await results.count(), 0);
  assert.equal(await page.locator("#sources ui-accordion-item:visible").count(), 1);
  assert.equal(await page.locator("#sources h2").textContent(), "1 source");
  assert.equal(await page.locator("#sources ui-accordion-item:visible button span").textContent(), "1");

  await page.goto(`${writing}?access=Paid&saved=1`);
  assert(await page.locator(".access-symbol svg:nth-child(3)").isVisible());
  assert.equal(await page.locator("#count").textContent(), "1 skill");

  await page.goto(`${writing}?q=no-matching-skill`);
  assert.equal(await page.locator("#empty h2:visible").textContent(), "No matching skills");
  assert.equal(await page.locator("#count").textContent(), "0 skills");

  await page.evaluate(() => {
    localStorage.removeItem("atlas.view");
    localStorage.removeItem("atlas.saved");
  });
  await page.unrouteAll();

  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.resourceType() === "fetch") requests.push(request.url());
  });

  await page.goto(writing);
  assert.equal(await page.locator("#skills li").count(), expected);
  await choose(page, "Access", "Paid");
  assert.equal(await results.count(), 1);
  assert.deepEqual(requests, []);

  const colors = await page.evaluate(() => {
    const color = (selector: string) => getComputedStyle(document.querySelector(selector)!).color;

    return {
      diamond: color('#access [value="Paid"] svg:first-child'),
      check: color('#access [value="Paid"] svg:last-child'),
      trigger: color(".access-symbol svg:nth-child(3)"),
      card: color('#skills li:not([hidden]) .access-icon svg'),
    };
  });

  assert.equal(colors.diamond, colors.card);
  assert.equal(colors.diamond, colors.trigger);
  assert.notEqual(colors.diamond, colors.check);

  await page.locator("#layout [value=tree]").click();
  await page.getByRole("button", { name: "Expand all" }).click();
  assert.equal(await page.locator("#sources a:visible").count(), 1);
  await page.getByRole("button", { name: "Filter by Design" }).click();
  await page.waitForURL(`${home}category/design/?access=Paid`);
  assert.equal(await page.title(), "Design skills | Keepfile");
  await page.locator("#layout [value=grid]").click();
  await results.first().waitFor();
  assert.equal(await results.count(), listings.filter((s) => s.category === "Design" && s.access === "Paid").length);
  await page.getByRole("button", { name: "Filter by Design" }).click();
  await choose(page, "Access", "All access");
  assert.equal(page.url(), home);
  assert.equal(await results.count(), listings.length);
  assert.deepEqual(requests, [home]);

  await page.goto(`${home}?category=Agent+workflows&access=Local`, { waitUntil: "commit" });
  await page.waitForURL(`${home}category/agent-workflows/?access=Private`);
  assert.equal(await page.locator("#access button").textContent(), "Private");
  assert.equal(await results.getAttribute("data-id"), "ra");

  await page.goto(`${home}?q=no-matching-skill`);
  await page.getByRole("button", { name: "Clear filters" }).click();
  assert.equal(await results.count(), listings.length);
  assert(await page.getByRole("button", { name: "Surprise me" }).isEnabled());
  assert.equal(page.url(), home);
}

async function checkResets(page: Page) {
  const route = `${home}category/writing/?q=humanizer&access=Public&sort=desc&saved=1`;
  const ids = ["api-design", "humanizer", "tdd"];
  const results = page.locator("#skills li:visible");
  const search = page.getByRole("searchbox");
  const reset = page.getByRole("button", { name: "Clear search and filters" });
  const clear = page.getByRole("button", { name: "Clear saved", exact: true });
  const hint = page.getByRole("tooltip", { name: "Clear saved" });
  const question = page.getByRole("alertdialog", { name: "Remove all 3 bookmarks?" });

  await page.goto(home);
  await page.evaluate((bookmarks) => {
    localStorage.setItem("atlas.saved", JSON.stringify(bookmarks));
    localStorage.setItem("atlas.view", "list");
  }, ids);
  await page.goto(route);
  await page.locator("#clear-saved:defined").waitFor({ state: "attached" });
  assert.equal(await page.locator("#count").textContent(), "1 of 3 saved");

  await page.getByRole("combobox", { name: "Access" }).click();
  await page.keyboard.press("Escape");
  assert.equal(page.url(), route);

  await clear.hover();
  await hint.waitFor();
  await page.keyboard.press("Escape");
  await hint.waitFor({ state: "hidden" });
  assert.equal(page.url(), route);

  await clear.press("Enter");
  await question.waitFor();
  assert.equal(await page.locator(":focus").textContent(), "Cancel");
  await page.keyboard.press("Escape");
  await question.waitFor({ state: "hidden" });
  assert(await clear.evaluate((button) => button === document.activeElement));
  assert.equal(page.url(), route);
  assert.equal(await page.locator("#saved-count").textContent(), "3");

  await search.hover();
  await search.focus();
  await clear.hover();
  await hint.waitFor();
  await page.keyboard.press("Escape");
  await page.waitForURL(`${home}?sort=desc&saved=1`);
  assert.equal(await results.count(), 3);
  assert.equal(await results.first().getAttribute("data-id"), "tdd");
  assert.equal(await page.locator("html").getAttribute("data-view"), "list");
  assert(await reset.isHidden());

  await choose(page, "Access", "Paid");
  await page.getByRole("button", { name: "Clear filters", exact: true }).click();
  assert.equal(await results.count(), 3);
  assert.equal(page.url(), `${home}?sort=desc&saved=1`);

  await search.fill("humanizer");
  await reset.click();
  assert.equal(await results.count(), 3);
  await search.fill("tdd");
  await clear.click();
  await question.getByRole("button", { name: "Clear all" }).click();
  await question.waitFor({ state: "hidden" });
  assert.equal(await page.locator(":focus").textContent(), "Browse library");
  assert(await page.locator("#saved-tools").isHidden());
  assert.equal(await page.evaluate(() => localStorage.getItem("atlas.saved")), "[]");

  await page.getByRole("button", { name: "Browse library" }).click();
  assert.equal(await page.locator('.bookmark [aria-pressed="true"]').count(), 0);
  await page.reload();
  assert.equal(await page.locator("#saved-count").textContent(), "");
  assert(await clear.isHidden());
}

async function checkSavedTools(page: Page) {
  const install = page.getByRole("button", { name: "Install saved skills" });
  const clear = page.getByRole("button", { name: "Clear saved", exact: true });
  const backToTop = page.getByRole("link", { name: "Back to top" });
  const first = page.locator('.card[data-id="api-design"]');
  const bookmarks = ["api-design", "ask-matt", "avoid-ai-writing"];
  await page.goto(home);
  await page.evaluate((ids) => localStorage.setItem("atlas.saved", JSON.stringify(ids)), bookmarks);
  await page.reload();
  await page.evaluate(() => document.fonts.ready);

  for (const width of [320, 390, 1023, 1024, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    const top = (await first.boundingBox())!.y;
    const primary = await install.boundingBox();
    const secondary = await clear.boundingBox();

    assert(primary && secondary);
    for (const button of [primary, secondary]) {
      assert(button.width >= 44 && button.height >= 44 && button.x + button.width <= width);
    }

    if (width >= 1024) {
      const grid = await page.locator("#skills").boundingBox();

      assert(primary.x === secondary.x && primary.y + primary.height < secondary.y);
      assert(grid && grid.x + grid.width < primary.x, `Rail covers the grid at ${width}px`);
    } else {
      assert(primary.y === secondary.y && primary.x + primary.width < secondary.x);
    }

    for (const tab of ["saved", "library"]) {
      await page.locator(`#collection [value="${tab}"]`).click();
      assert.equal((await first.boundingBox())!.y, top, `First card moved on ${tab} at ${width}px`);
      assert.deepEqual(await install.boundingBox(), primary);
      assert.deepEqual(await clear.boundingBox(), secondary);
    }

    await page.evaluate(() => window.scrollTo(0, window.innerHeight * 3));
    await backToTop.waitFor();
    assert.deepEqual(await install.boundingBox(), primary);
    assert.deepEqual(await clear.boundingBox(), secondary);

    await backToTop.click();
    await backToTop.waitFor({ state: "hidden" });
  }

  for (const path of ["?q=api+design", "category/writing/", "skills/api-design/", "decisions/", "not-a-page/"]) {
    await page.evaluate((ids) => localStorage.setItem("atlas.saved", JSON.stringify(ids)), bookmarks);
    await page.goto(home + path);
    await page.evaluate(() => document.fonts.ready);
    await install.waitFor();
    const footer = page.locator("footer nav");
    const before = await footer.boundingBox();
    const current = page.url();

    await clear.click();
    const dialog = page.getByRole("alertdialog", { name: "Remove all 3 bookmarks?" });
    await dialog.getByRole("button", { name: "Clear all" }).click();
    await dialog.waitFor({ state: "hidden" });

    assert.equal(page.url(), current);
    assert.equal(await page.evaluate(() => localStorage.getItem("atlas.saved")), "[]");
    assert(await install.isHidden() && await clear.isHidden());
    assert.deepEqual(await footer.boundingBox(), before, `Footer moved when clearing on ${path}`);
    assert.equal(await page.locator('.bookmark [aria-pressed="true"]').count(), 0);
  }

  await page.goto(home);
  const other = await page.context().newPage();
  await other.goto(`${home}decisions/`);
  const bookmark = page.getByRole("button", { name: "Save api-design", exact: true });
  await bookmark.click();
  await other.getByRole("button", { name: "Clear saved", exact: true }).click();
  await other.getByRole("button", { name: "Clear all", exact: true }).click();
  await clear.waitFor({ state: "hidden" });

  assert.equal(await bookmark.getAttribute("aria-pressed"), "false");
  assert.equal(await page.locator("#saved-count").textContent(), "");
  assert(await install.isHidden());
}

async function checkSaved(page: Page) {
  const bookmarks = ["api-design", "tdd", "code-review", "emil-animate", "ra", "rex"];
  await page.goto(home);
  await page.evaluate((ids) => localStorage.setItem("atlas.saved", JSON.stringify(ids)), bookmarks);
  await page.goto(`${home}category/design/?saved=1`);
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: {
      writeText: async (text: string) => sessionStorage.setItem("copy", text),
    } });
  });

  const trigger = page.locator("#install-saved button");
  const dialog = page.getByRole("dialog");
  const copy = dialog.getByRole("button", { name: "Copy commands" });

  await page.route(`${home}skills.json`, (route) => route.fulfill({ status: 503 }), { times: 1 });
  await trigger.click();
  await page.getByRole("alert").filter({ hasText: "Couldn’t load commands" }).waitFor();
  assert.equal(await dialog.count(), 0);

  await trigger.click();
  await page.getByRole("dialog", { name: "Install 3 skills" }).waitFor();
  assert(await page.locator("#install-error").isHidden());
  await copy.click();
  const commands = await dialog.locator("code").innerText();

  assert.equal(await page.evaluate(() => sessionStorage.getItem("copy")), commands);
  assert(!commands.includes("--no-telemetry"));
  assert(commands.includes("--skill code-review tdd"));
  assert(commands.includes("--skill api-design"));
  assert(!commands.includes("emil-animate"));
  assert.equal(await dialog.locator("#install-skipped").textContent(), "2 paid or private skills excluded.");
  assert.equal(await dialog.getByRole("link", { name: "rex" }).getAttribute("href"),
    listings.find((skill) => skill.id === "rex")!.link!);
  assert.equal(await dialog.getByRole("status").textContent(), "Copied");

  await dialog.evaluate(async (element) => {
    await Promise.all(element.getAnimations({ subtree: true }).map((animation) => animation.finished));
  });
  const initial = await copy.boundingBox();
  assert(await dialog.locator(".th-command").count() > 0);

  for (const [label, prefix] of [
    ["npx", "npx skills@latest"], ["pnpm dlx", "pnpm dlx skills@latest"],
    ["yarn dlx", "yarn dlx skills@latest"], ["skills", "skills"],
  ] as const) {
    await choose(page, "Command runner", label);
    assert.equal(await dialog.locator("code").textContent(), commands.replaceAll("bunx skills@latest", prefix));
    assert.deepEqual(await copy.boundingBox(), initial);
  }

  await dialog.getByText("Global", { exact: true }).click();
  await copy.click();
  const global = commands.replaceAll("bunx skills@latest", "skills").replaceAll("--project", "--global");
  assert.equal(await page.evaluate(() => sessionStorage.getItem("copy")), global);

  await page.evaluate(() => Object.defineProperty(navigator, "clipboard", { value: undefined }));
  await copy.click();
  assert.equal(await page.evaluate(() => window.getSelection()?.toString()), global);
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  assert(await trigger.evaluate((button) => document.activeElement === button));
  assert.equal(page.url(), `${home}category/design/?saved=1`);

  await page.goto(`${home}skills/api-design/`);
  await page.locator(".actions ui-button button").click();
  const single = page.getByRole("dialog", { name: "Install api-design" });
  await single.waitFor();
  const direct = await single.locator("code").innerText();

  assert(direct.startsWith("skills add "));
  assert(direct.includes("--skill api-design --project"));
  assert(!direct.includes("tdd"));
  await page.keyboard.press("Escape");

  await page.evaluate(() => localStorage.setItem("atlas.saved", JSON.stringify(["emil-animate", "ra"])));
  await page.setViewportSize({ width: 320, height: 670 });
  await page.reload();
  await trigger.click();
  await dialog.getByText("Only public skills", { exact: false }).waitFor();
  assert.equal(await dialog.locator("pre:visible, .copy-row:visible").count(), 0);
  assert(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth));
}

async function checkDecisions(page: Page) {
  const headerBounds = async () => {
    await page.evaluate(() => document.fonts.ready);
    const positions = [];

    for (const width of [320, 390, 1440]) {
      await page.setViewportSize({ width, height: 840 });
      positions.push(await page.locator("header nav .pill").evaluateAll((items) =>
        items.map((item) => {
          const { x, width } = item.getBoundingClientRect();

          return [Math.round(x), Math.round(width)];
        })
      ));
    }

    return positions;
  };

  await page.goto(`${home}#decisions`, { waitUntil: "commit" });
  await page.waitForURL(`${home}decisions/`);
  const decisions = await headerBounds();

  assert.equal(await page.locator(".record").count(), 10);
  assert.equal(await page.locator(".records-link").getAttribute("aria-current"), "page");
  const record = page.locator("#adr-005");
  await record.getByRole("button", { name: "46 skills" }).click();
  assert.equal(await record.locator("li:visible").count(), 46);
  await page.goto(`${home}#adr-008`, { waitUntil: "commit" });
  await page.waitForURL(`${home}decisions/#adr-008`);
  await page.locator("#adr-008 .record-links a").click();
  assert.equal(page.url(), `${home}decisions/#adr-010`);

  await page.getByRole("link", { name: "Library", exact: true }).click();
  await page.waitForURL(home);
  assert.deepEqual(await headerBounds(), decisions, "Navigation shifted between the decision history and library");

  await page.goto(`${home}#decisions`, { waitUntil: "commit" });
  await page.waitForURL(`${home}decisions/`);
}

async function checkTouch(page: Page) {
  await page.goto(`${home}category/writing/`);
  const search = page.getByRole("searchbox");
  await search.tap();
  await search.fill("avoid");
  await search.press("Enter");
  assert.equal(page.url(), `${home}category/writing/?q=avoid`);
  assert.equal(await search.evaluate((input) => input === document.activeElement), false);

  const reset = page.getByRole("button", { name: "Clear search and filters" });
  const target = await reset.boundingBox();
  assert(target && target.width >= 44 && target.height >= 44);
  await reset.tap();
  await page.waitForURL(home);
  assert.equal(await search.inputValue(), "");
  assert.equal(await search.evaluate((input) => input === document.activeElement), false);
  await page.goto(`${home}category/writing/`);

  const card = page.locator(".card").first();
  await card.locator(".bookmark button").waitFor();
  const chart = await page.locator(".bars").evaluate((strip) => {
    const selected = strip.querySelector('[aria-pressed="true"]')!.getBoundingClientRect();
    const bounds = strip.getBoundingClientRect();

    return { width: selected.width, visible: selected.left >= bounds.left - 1 && selected.right <= bounds.right + 1 };
  });

  assert(chart.width >= 44 && chart.visible);
  const name = await card.locator("h2").boundingBox();
  assert(name);
  await page.touchscreen.tap(name.x + 8, name.y + 8);
  assert.equal(await card.locator(".bookmark button").getAttribute("aria-pressed"), "true");
  assert.equal(await page.locator("#selection-count").textContent(), "1");
  await card.getByRole("link", { name: "Summary for avoid-ai-writing" }).tap();
  await page.waitForURL(`${home}skills/avoid-ai-writing/`);
  assert.equal(await page.locator("#selection-count").textContent(), "1");

  await page.locator(".actions ui-button button").tap();
  await page.waitForFunction(() => {
    const sheet = document.querySelector('ui-dialog-content[data-presentation="sheet"]');

    return sheet && Math.abs(sheet.getBoundingClientRect().bottom - innerHeight) < 1;
  });
  await page.locator("#runner button").tap();
  await page.getByRole("option", { name: "pnpm dlx" }).tap();
  await page.locator("#scope [value=global]").tap();

  const command = await page.locator(".command-preview code").textContent();
  assert.equal(command, "pnpm dlx skills@latest add conorbronsdon/avoid-ai-writing --skill avoid-ai-writing --global");
  await page.getByRole("button", { name: "Close", exact: true }).tap();
  await page.getByRole("dialog").waitFor({ state: "hidden" });

  await page.goto(home);
  const saved = page.getByRole("radio", { name: "Saved" });
  await saved.tap();
  await page.waitForURL(`${home}?saved=1`);
  assert.equal(await page.locator("#skills li:visible").getAttribute("data-id"), "avoid-ai-writing");

  await page.getByRole("radio", { name: "Library" }).tap();
  await page.waitForURL(home);
  await page.evaluate(() => window.scrollTo(0, 2300));

  const firstVisible = () => page.evaluate(() => {
    const edge = document.querySelector(".toolbar")!.getBoundingClientRect().bottom;
    const cards = [...document.querySelectorAll<HTMLElement>(".card:not([hidden])")];

    return cards.find((card) => card.getBoundingClientRect().bottom > edge)?.dataset.id;
  });
  const anchor = await firstVisible();
  assert(anchor);

  for (const value of ["grid", "list"]) {
    const button = await page.locator(`#layout [value="${value}"]`).boundingBox();
    assert(button);
    await page.touchscreen.tap(button.x + button.width / 2, button.y + button.height / 2);
    await page.locator(`html[data-view="${value}"]`).waitFor();
    assert.equal(await firstVisible(), anchor);
  }

  if (page.context().browser()?.browserType() === chromium) await checkSwipes(page);
}

async function checkSwipes(page: Page) {
  const session = await page.context().newCDPSession(page);

  async function swipe(x: number, y: number, dx: number, dy = 0, cancel = false) {
    await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });

    for (let step = 1; step <= 5; step++) {
      await session.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x: x + dx * step / 5, y: y + dy * step / 5 }],
      });
    }

    await session.send("Input.dispatchTouchEvent", { type: cancel ? "touchCancel" : "touchEnd", touchPoints: [] });
    await page.waitForFunction(() => !document.querySelector("[data-tracking]"));
  }

  const before = await page.evaluate(() => scrollY);
  await swipe(220, 350, -120);
  await page.waitForURL(`${home}?saved=1`);
  assert.equal(await page.locator("#skills li:visible").count(), 1);

  const card = await page.locator(".card:visible").boundingBox();
  assert(card);
  await swipe(120, card.y + card.height / 2, 120);
  await page.waitForURL(home);
  assert.equal(await page.evaluate(() => scrollY), before);

  await swipe(220, 350, -120, 0, true);
  assert.equal(page.url(), home);

  await page.evaluate(() => window.scrollTo(0, 0));
  await page.emulateMedia({ reducedMotion: "reduce" });
  const library = await page.locator("#collection [value=library]").boundingBox();
  assert(library);
  await swipe(library.x + library.width / 2, library.y + library.height / 2, library.width);
  await page.waitForURL(`${home}?saved=1`);
  assert.equal(await page.locator("#collection [aria-checked=true]").getAttribute("value"), "saved");
  assert.equal(await page.locator("#results, #collection ui-segmented-control-indicator").evaluateAll((items) =>
    items.flatMap((item) => item.getAnimations()).length), 0);

  await page.getByRole("radio", { name: "Library" }).tap();
  await page.waitForURL(home);
  const grid = page.getByRole("radio", { name: "Grid" });
  await grid.tap();
  const button = await grid.boundingBox();
  assert(button);
  await swipe(button.x + button.width / 2, button.y + button.height / 2, button.width + 3);
  assert.equal(await page.locator("html").getAttribute("data-view"), "list");

  const first = await page.locator(".card").first().boundingBox();
  assert(first);
  await swipe(220, first.y + first.height / 2, 8, -150);
  await page.waitForFunction(() => scrollY > 0);
  assert.equal(page.url(), home);
  assert.equal(await page.evaluate(() => localStorage.getItem("atlas.saved")), '["avoid-ai-writing"]');

  await session.detach();
}

async function checkCardKeys(page: Page) {
  await page.goto(home);
  await page.evaluate(() => localStorage.setItem("atlas.saved", JSON.stringify(["api-design", "ask-matt", "tdd"])));
  await page.goto(`${home}?saved=1`);
  const current = page.getByRole("button", { name: "Save api-design", exact: true });
  await current.focus();
  await page.keyboard.press("Space");
  assert.equal(await page.locator(":focus").getAttribute("aria-label"), "Save ask-matt");
  await page.locator(":focus").evaluate((button) => (button as HTMLButtonElement).click());
  assert.equal(await page.locator(":focus").getAttribute("aria-label"), "Save tdd");
  await page.keyboard.press("Enter");
  assert.equal(await page.locator(":focus").textContent(), "Browse library");
}

async function buttonColors(button: Locator) {
  return button.evaluate(async (element) => {
    await Promise.all(element.getAnimations().map((animation) => animation.finished));

    const style = getComputedStyle(element);
    const context = document.createElement("canvas").getContext("2d")!;

    function luminance(color: string) {
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);

      const rgb = context.getImageData(0, 0, 1, 1).data;
      const linear = (channel: number) => {
        const value = channel / 255;

        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      };

      return 0.2126 * linear(rgb[0]!) + 0.7152 * linear(rgb[1]!) + 0.0722 * linear(rgb[2]!);
    }

    return { ink: luminance(style.color), fill: luminance(style.backgroundColor) };
  });
}

async function checkSurprise(page: Page) {
  for (const reducedMotion of ["no-preference", "reduce"] as const) {
    await page.emulateMedia({ reducedMotion });
    await page.goto(`${home}?q=api-design`);
    await page.locator(".stack").hover();
    const image = page.locator(".stack img");
    const button = page.getByRole("button", { name: "Surprise me" });

    if (reducedMotion === "reduce") {
      assert.equal(await image.evaluate((img) => getComputedStyle(img).transform), "none");
    } else {
      await page.waitForFunction(() => getComputedStyle(document.querySelector(".stack img")!).transform !== "none");
    }

    const rest = await buttonColors(button);
    await button.hover();
    const hover = await buttonColors(button);
    assert((rest.fill + 0.05) / (hover.fill + 0.05) >= 3, "Hover is too close to the default fill");

    await page.mouse.down();
    const press = await buttonColors(button);

    for (const { ink, fill } of [rest, hover, press]) {
      assert((fill + 0.05) / (ink + 0.05) >= 4.5, "Surprise me is hard to read");
    }

    await page.evaluate(() => {
      document.querySelector("#surprise")!.addEventListener("action", () => {
        const animations = document.querySelector(".stack img")!.getAnimations();
        const bounce = animations.some((animation) => animation.constructor.name === "Animation");
        sessionStorage.setItem("bounce", String(bounce));
      }, { once: true });
    });
    await page.mouse.up();
    await page.waitForURL(`${home}skills/api-design/`);
    assert.equal(await page.evaluate(() => sessionStorage.getItem("bounce")), String(reducedMotion === "no-preference"));
  }
}

async function checkAgent(page: Page) {
  interface Tool {
    name: string;
    execute: (input: object) => Promise<unknown>;
  }

  interface Entry {
    component: string;
    label: string;
    ref: string;
    items?: { label: string; value: string }[];
  }

  await page.addInitScript(() => {
    const tools = new Map<string, Tool>();
    Object.assign(window, { tools, __UI_SDK_STRICT__: true });
    Object.defineProperty(document, "modelContext", {
      value: { registerTool: async (tool: Tool) => { tools.set(tool.name, tool); } },
    });
  });

  await page.goto(home);
  await page.waitForFunction(() => Reflect.get(window, "tools").has("snapshot"));
  await page.locator(".bookmark button").first().waitFor();

  const results = await page.evaluate(async () => {
    const tools: Map<string, Tool> = Reflect.get(window, "tools");
    const entries = await tools.get("snapshot")!.execute({}) as Entry[];
    const controls = entries.filter((entry) => !["more", "closed"].includes(entry.component));
    const steps = [];

    for (const [label, choice] of [
      ["Collection", "Saved"],
      ["Collection", "Library"],
      ["Category", "Engineering"],
      ["Access", "Public"],
      ["Sort skills", "Name Z–A"],
      ["View", "List"],
      ["Appearance", "Dark"],
    ] as const) {
      const control = controls.find((entry) => entry.label === label)!;
      const [details] = await tools.get("query")!.execute({ within: control.ref }) as Entry[];
      const option = details!.items!.find((item) => item.label === choice)!;
      steps.push({ ref: control.ref, action: "setValue", args: [option.value] });
    }

    steps.push({ ref: "Search skills", action: "setValue", args: ["api design"] });
    const outcome = await tools.get("act")!.execute({ steps }) as { ok: boolean };

    return { labels: controls.map((entry) => entry.label), outcome };
  });

  assert(results.labels.every(Boolean));
  for (const name of ["Collection", "Surprise me", "Save api-design", "Search skills"]) {
    assert(results.labels.includes(name), `Missing agent control: ${name}`);
  }

  assert(results.outcome.ok, JSON.stringify(results.outcome));
  assert.equal(await page.locator("#skills li:visible").getAttribute("data-id"), "api-design");
  assert.equal(await page.locator("html").getAttribute("data-theme"), "dark");
  const chrome = await page.locator('meta[name="theme-color"]').evaluateAll((tags: HTMLMetaElement[]) =>
    tags.filter((tag) => matchMedia(tag.media).matches).map((tag) => tag.content)
  );
  assert.deepEqual(chrome, ["#0e0e16"]);
  assert.equal(await page.locator("html").getAttribute("data-view"), "list");
  assert.equal(await page.locator("#category button").textContent(), "Engineering");

  const press = (label: string) => page.evaluate(async (ref) => {
    const tools: Map<string, Tool> = Reflect.get(window, "tools");
    const steps = [{ ref, action: "press", args: [] }];
    const result = await tools.get("act")!.execute({ steps }) as { ok: boolean };

    return result.ok;
  }, label);

  assert.equal(await press("Clear search and filters"), true);
  assert.equal(await page.locator("#skills li:visible").count(), listings.length);

  await page.evaluate(() => localStorage.setItem("atlas.saved", JSON.stringify(["tdd"])));
  await page.goto(`${home}?saved=1`);
  await page.waitForFunction(() => Reflect.get(window, "tools").has("act") && document.querySelector("#clear-saved:defined"));
  assert.equal(await press("Clear saved"), true);
  await page.getByRole("alertdialog").waitFor();
  assert.equal(await press("Clear all"), false);
  assert.equal(await press("Cancel"), true);
  await page.getByRole("alertdialog").waitFor({ state: "hidden" });
  assert.equal(await page.evaluate(() => localStorage.getItem("atlas.saved")), '["tdd"]');

  assert.equal(await press("Install saved skills"), true);
  await page.getByRole("button", { name: "Copy command", exact: true }).waitFor();
  assert.equal(await press("Copy command"), false);
}

for (const engine of [chromium, webkit]) {
  const browser = await engine.launch();

  try {
    const errors: string[] = [];
    const page = await browser.newPage();
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("request", (request) => {
      if (!request.url().startsWith(home)) errors.push(request.url());
    });
    page.setDefaultTimeout(5000);
    await page.goto(home);
    await checkLayout(page);
    await checkHeader(page);

    await page.locator("#category button").click();
    await page.locator("#sort button").click();
    await page.getByRole("option", { name: "Name Z–A" }).waitFor();
    await page.keyboard.press("Escape");

    const results = page.locator("#skills li:visible");
    const search = page.getByRole("searchbox");
    assert.equal(await results.count(), listings.length);
    await page.keyboard.press("/");
    assert.equal(await search.evaluate((input) => input === document.activeElement), true);
    await search.fill("api design");
    await page.keyboard.press("Escape");
    assert.equal(await search.inputValue(), "");
    assert.equal(await search.evaluate((input) => input === document.activeElement), false);
    assert.equal(await results.count(), listings.length);

    await search.fill("api design");
    assert.equal(await results.count(), 1);

    await page.getByRole("button", { name: "Save api-design", exact: true }).click();
    await page.reload();
    assert.equal(await search.inputValue(), "api design");
    await search.fill("");
    await page.locator("#collection [value=saved]").click();
    assert.equal(await results.count(), 1);
    await results.locator(".bookmark button").click();
    assert.equal(await page.locator("#empty h2:visible").textContent(), "No saved skills");
    await page.getByRole("button", { name: "Browse library" }).click();

    await page.getByRole("button", { name: "Filter by Engineering" }).click();
    await choose(page, "Access", "Paid");
    const expected = listings.filter((s) => s.category === "Engineering" && s.access === "Paid");

    assert.equal(await results.count(), expected.length);
    await choose(page, "Sort skills", "Name Z–A");
    assert.equal(await results.first().getAttribute("data-id"), expected.at(-1)!.id);

    const grid = page.locator("#layout [value=grid]");
    await grid.focus();
    await page.keyboard.press("ArrowRight");
    assert.equal(await page.locator("html").getAttribute("data-view"), "compact");
    await page.keyboard.press("ArrowLeft");
    assert.equal(await grid.getAttribute("aria-checked"), "true");
    assert.equal(await page.locator("#layout [tabindex='0']").count(), 1);
    await page.locator("#layout [value=tree]").click();
    await page.locator("ui-accordion:defined").waitFor({ state: "attached" });
    await page.getByRole("button", { name: "Expand all" }).click();
    assert.equal(await page.locator("#sources a:visible").count(), expected.length);
    await page.getByRole("button", { name: "Collapse all" }).click();
    await page.locator("#layout [value=list]").click();
    await page.reload();
    assert.equal(await results.count(), expected.length);
    assert.equal(await page.locator("html").getAttribute("data-view"), "list");
    await results.first().locator("a").click();
    assert.equal(await page.getByRole("link", { name: "View original" }).count(), 0);
    await page.getByText("All skills").click();
    await page.setViewportSize({ width: 390, height: 844 });
    await grid.click();
    await grid.focus();
    await page.keyboard.press("ArrowRight");
    await page.locator("#layout [value=list]:focus[data-checked]").waitFor();

    const category = page.getByRole("combobox", { name: "Category" });
    await category.focus();
    await page.keyboard.press("Enter");
    await page.keyboard.press("Escape");
    assert.equal(await category.evaluate((trigger) => trigger === document.activeElement), true);

    await choose(page, "Category", "Engineering");
    await choose(page, "Access", "Public");
    await search.fill("api-design");
    await results.first().locator("a").click();
    assert.equal(await page.getByRole("link", { name: "View original" }).getAttribute("href"),
      listings.find((item) => item.id === "api-design")!.link!);
    await checkSurprise(page);
    assert.equal(errors.length, 0, errors.join("\n"));

    const staticPage = await browser.newPage({ javaScriptEnabled: false });
    await staticPage.goto(home);
    assert.equal(await staticPage.locator("#skills a:visible").count(), listings.length);
    assert.equal(await staticPage.locator(".interactive:visible").count(), 0);
    await staticPage.getByRole("link", { name: "Writing ·" }).click();
    assert.equal(await staticPage.locator("#skills a:visible").count(), listings.filter((s) => s.category === "Writing").length);
    await staticPage.getByRole("link", { name: "All categories" }).click();
    await staticPage.locator("#skills a").first().click();
    assert.equal(await staticPage.locator("h1").textContent(), listings[0]!.id);

    for (const scenario of [checkCategory, checkResets, checkSavedTools, checkSaved, checkDecisions, checkCardKeys, checkTouch]) {
      const context = await browser.newContext(scenario === checkTouch
        ? { hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } }
        : {});
      context.setDefaultTimeout(5000);
      context.on("weberror", (event) => errors.push(event.error().message));
      await scenario(await context.newPage());
      await context.close();
    }

    const agentPage = await browser.newPage();
    agentPage.setDefaultTimeout(5000);
    agentPage.on("pageerror", (error) => errors.push(error.message));
    await checkAgent(agentPage);
    assert.equal(errors.length, 0, errors.join("\n"));
    console.log(`${engine.name()}: ${widths.length} widths, controls, category links, resets, Saved installs, no-JS and WebMCP passed`);
  } finally {
    await browser.close();
  }
}
