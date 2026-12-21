import type { APIRoute } from "astro";
import { decisions } from "../data/decisions";
import { siteRoot } from "../lib/urls";

export const GET: APIRoute = ({ url }) => {
  const root = siteRoot(url);

  return Response.json(
    decisions.map((decision) => ({
      ...decision,
      url: new URL(`decisions/#${decision.id.toLowerCase()}`, root),
    })),
  );
};
