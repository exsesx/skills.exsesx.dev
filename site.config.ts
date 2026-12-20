export const site = new URL(process.env.SITE_URL ?? "http://127.0.0.1:4397/");
export const isPreview = Boolean(process.env.PREVIEW_HOST);

if (!site.pathname.endsWith("/")) site.pathname += "/";
