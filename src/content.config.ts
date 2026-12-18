import { defineCollection } from "astro:content";
import { file } from "astro/loaders";
import { skillSchema } from "./lib/schema";

export const collections = {
  skills: defineCollection({
    loader: file("src/data/skills.json"),
    schema: skillSchema,
  }),
};
