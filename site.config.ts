export const site = new URL(process.env.SITE_URL ?? "http://127.0.0.1:4397/");

if (!site.pathname.endsWith("/")) site.pathname += "/";
