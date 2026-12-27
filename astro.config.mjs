import { readdirSync } from "node:fs";
import vercel from "@astrojs/vercel";
import { satteri } from "@astrojs/markdown-satteri";
import { defineConfig } from "astro/config";
import { mediaFile, readMedia } from "./src/markdown/media-registry.mjs";
import { markdownSmallText, siteMarkdown, siteMarkdownBreaks } from "./src/markdown/site-markdown.mjs";

function withSmallText(processor) {
  return {
    ...processor,
    async createRenderer(shared) {
      const renderer = await processor.createRenderer(shared);
      return {
        ...renderer,
        render: (content, options) => renderer.render(markdownSmallText(content), options),
      };
    },
  };
}

export default defineConfig({
  adapter: vercel(),
  site: process.env.SITE_URL || "https://painterflow.github.io",
  output: "static",
  vite: {
    build: { assetsInlineLimit: 0 },
    plugins: [{
      name: "normalize-vite-watcher-errors",
      apply: "serve",
      configureServer({ config: { logger } }) {
        // Vite passes watcher exceptions directly to Astro's string-only logger.
        const logError = logger.error.bind(logger);
        logger.error = (message, options) => {
          logError(message?.stack ?? String(message), options);
        };
      },
    }],
  },
  integrations: [{
    name: "embed-preview",
    hooks: {
      "astro:config:setup": ({ command, injectRoute }) => {
        if (command === "dev" || process.env.VERCEL_ENV === "preview") {
          injectRoute({ pattern: "/account-tests", entrypoint: "./src/dev/AccountTests.astro" });
          injectRoute({ pattern: "/profile-tests", entrypoint: "./src/dev/ProfileTests.astro" });
        }
        if (command === "dev") {
          injectRoute({ pattern: "/embed-tests", entrypoint: "./src/dev/EmbedTests.astro" });
        }
      },
    },
  }, {
    name: "markdown-media",
    hooks: {
      "astro:config:setup": ({ addWatchFile }) => addWatchFile(mediaFile),
    },
  }],
  markdown: {
    processor: withSmallText(satteri({
      features: { rawHtml: true, smartPunctuation: false },
      mdastPlugins: [siteMarkdownBreaks()],
      hastPlugins: [siteMarkdown(readMedia(), readdirSync(new URL("./src/md-files/socials/", import.meta.url))
        .filter(file => file.endsWith(".md")).map(file => file.slice(0, -3).toLowerCase()))],
    })),
  },
});
