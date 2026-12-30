import { readFile } from "node:fs/promises";
import type { APIRoute } from "astro";
import { pages } from "../../../socials";
import { skinsFor } from "../../../minecraft";

export const prerender = true;

export function getStaticPaths() {
  const textures = new Set<string>();
  const available = new Set(Object.keys(import.meta.glob("/src/assets/socials/capes/*.png")));
  for (const [username, page] of pages) {
    const profile = page.frontmatter.minecraft;
    if (!profile) continue;
    const skins = skinsFor(username);
    if (!skins.includes(profile.skin)) throw new Error(`Invalid default skin for ${username}`);
    for (const skin of skins) textures.add(`${username}/mc-skins/${skin}.png`);

    const capes = profile.capes ?? [];
    if (profile.defaultCape && !capes.includes(profile.defaultCape))
      throw new Error(`Invalid default cape for ${username}`);
    for (const cape of capes) {
      const file = `capes/${cape}.png`;
      if (!available.has("/src/assets/socials/" + file)) throw new Error(`Unknown cape ${cape} for ${username}`);
      textures.add(file);
    }
  }
  return [...textures].map(texture => ({ params: { texture }, props: { texture } }));
}

export const GET: APIRoute = async ({ props }) => {
  const bytes = await readFile("src/assets/socials/" + props.texture);
  return new Response(bytes, { headers: { "Content-Type": "image/png" } });
};
