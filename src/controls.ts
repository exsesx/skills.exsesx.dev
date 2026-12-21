import "@ui-sdk/web/select";

const appearance = document.querySelector(
  "ui-select#appearance",
) as HTMLElementTagNameMap["ui-select"];

appearance.addEventListener("valuechange", ({ detail }) => {
  const theme = String(detail.value);
  const root = document.documentElement;
  root.toggleAttribute("data-switching-theme", true);
  root.dataset.theme = theme;
  requestAnimationFrame(() =>
    requestAnimationFrame(() => root.removeAttribute("data-switching-theme")),
  );

  try {
    localStorage.setItem("atlas.theme", theme);
  } catch {
    // The theme still applies in browsers with storage disabled.
  }
});

if ("modelContext" in document) {
  import("@ui-sdk/web/agent").then(({ createAgent, registerTools }) => {
    registerTools(createAgent(), { allow: (step) => !step.confirm });
  });
}
