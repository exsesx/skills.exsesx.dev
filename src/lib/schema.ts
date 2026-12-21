import { z } from "astro/zod";

export const categories = [
  "Agent workflows",
  "Code quality",
  "Design",
  "Engineering",
  "Learning",
  "Planning",
  "Tools",
  "Version control",
  "Writing",
] as const;

const listing = {
  id: z
    .string()
    .max(64)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  category: z.enum(categories),
  summary: z
    .string()
    .trim()
    .min(10)
    .max(150)
    .regex(/^[^<>/\\\r\n`@]+$/),
};

const publicLink = z
  .url({
    protocol: /^https$/,
    hostname:
      /^(github\.com|skills\.kitlangton\.com|anoma\.ly|cua\.ai|www\.superlogical\.com)$/,
  })
  .refine((value) => {
    const url = new URL(value);

    return (
      !url.search && !url.hash && !url.username && !url.password && !url.port
    );
  });

export const skillSchema = z.discriminatedUnion("access", [
  z.strictObject({ ...listing, access: z.literal("Public"), link: publicLink }),
  z.strictObject({ ...listing, access: z.enum(["Private", "Paid"]) }),
]);

export type Skill = z.infer<typeof skillSchema>;
