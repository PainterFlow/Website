import { defineCollection, z } from "astro:content";
import { glob } from "astro/loaders";
import { mediaURL } from "./markdown/media-url.mjs";

const projects = defineCollection({
  loader: glob({ base: "./src/md-files/projects", pattern: "**/*.md" }),
  schema: z.object({
    title: z.string(),
    alignment: z.enum(["left", "center", "right"]).default("left"),
    shortTitle: z.string().optional(),
    github: z.string().url().regex(/^https:\/\/github\.com\/[\w-]+\/[\w.-]+\/?$/i).optional(),
    privat: z.boolean().default(false),
    homepage: z.boolean().default(false),
    description: z.string().optional(),
    stars_shape: z.enum(["blob face", "circle", "raining stars", "twitter bird", "eleven", "question", "dynamic island", "vsq", "anytype"]).default("eleven"),
    order: z.number().optional(),
    flag: z.enum(["outdated", "private"]).optional(),
    preview: z.object({
      type: z.enum(["image", "video"]),
      src: z.string().refine((src) => Boolean(mediaURL(src)), {
        message: "Use a root-relative path or an HTTPS URL for project previews.",
      }),
      alt: z.string(),
      width: z.number().int().positive().optional(),
      height: z.number().int().positive().optional(),
      position: z.enum(["left", "center", "right"]).optional(),
    }).or(z.string()).optional(),
  }),
});

export const collections = { projects };
