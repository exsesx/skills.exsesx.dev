export const base = import.meta.env.BASE_URL;

export function siteRoot(url: URL) {
  return new URL(base, url);
}

export function categorySlug(category: string) {
  return category.toLowerCase().replaceAll(" ", "-");
}

export function categoryPath(category: string) {
  return `${base}category/${categorySlug(category)}/`;
}
