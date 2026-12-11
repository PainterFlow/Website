import { satteri } from "@astrojs/markdown-satteri";
import { defineConfig } from "astro/config";
import { siteMarkdown } from "./src/markdown/site-markdown.mjs";

export default defineConfig({
  output: "static",
  markdown: {
    processor: satteri({
      features: { rawHtml: true, smartPunctuation: false },
      hastPlugins: [siteMarkdown],
    }),
  },
});
