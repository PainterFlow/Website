import { satteri } from "@astrojs/markdown-satteri";
import { defineConfig } from "astro/config";
import { mediaFile, readMedia } from "./src/markdown/media-registry.mjs";
import { siteMarkdown } from "./src/markdown/site-markdown.mjs";

export default defineConfig({
  output: "static",
  integrations: [{
    name: "markdown-media",
    hooks: {
      "astro:config:setup": ({ addWatchFile }) => addWatchFile(mediaFile),
    },
  }],
  markdown: {
    processor: satteri({
      features: { rawHtml: true, smartPunctuation: false },
      hastPlugins: [siteMarkdown(readMedia())],
    }),
  },
});
