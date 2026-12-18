export function preference(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function store(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Browsers with storage disabled can still use the current page.
  }
}

export function loadBookmarks(): Set<string> {
  try {
    const value = JSON.parse(preference("atlas.saved") ?? "[]");

    return new Set(Array.isArray(value) ? value : []);
  } catch {
    return new Set();
  }
}

export const saved = loadBookmarks();

window.addEventListener("storage", ({ key }) => {
  if (key !== "atlas.saved") return;

  saved.clear();
  for (const id of loadBookmarks()) saved.add(id);

  document.dispatchEvent(new Event("bookmarkschange"));
});

function saveBookmarks() {
  store("atlas.saved", JSON.stringify([...saved]));
  document.dispatchEvent(new Event("bookmarkschange"));
}

export function setSaved(id: string, pressed: boolean) {
  if (pressed) saved.add(id);
  else saved.delete(id);

  saveBookmarks();
}

export function clearBookmarks() {
  saved.clear();
  saveBookmarks();
}
