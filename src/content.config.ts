import { defineCollection, z } from "astro:content";
import { glob } from "astro/loaders";
import { mediaURL } from "./markdown/media-registry.mjs";

const postFiles = glob({ base: "./src/md-files/posts", pattern: "**/*.md" });

const posts = defineCollection({
  loader: {
    ...postFiles,
    load(context) {
      const { logger } = context;
      return postFiles.load({
        ...context,
        logger: Object.assign(Object.create(logger), {
          warn(message: string) {
            // An empty posts collection is valid. Keep the glob loader's watcher active.
            if (!message.startsWith('No files found matching "**/*.md" in directory ')) {
              logger.warn(message);
            }
          },
        }),
      });
    },
  },
  schema: z.object({
    title: z.string(),
    date: z.coerce.date().optional(),
    summary: z.string().optional(),
  }),
});

const projects = defineCollection({
  loader: glob({ base: "./src/md-files/projects", pattern: "**/*.md" }),
  schema: z.object({
    title: z.string(),
    description: z.string().optional(),
    order: z.number().optional(),
    preview: z.object({
      type: z.enum(["image", "video"]),
      src: z.string().refine((src) => Boolean(mediaURL(src)), {
        message: "Use a root-relative path or an HTTP or HTTPS URL for project previews.",
      }),
      alt: z.string(),
    }).or(z.string()).optional(),
  }),
});

export const collections = { posts, projects };
