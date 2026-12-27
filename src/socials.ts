import type { MarkdownInstance } from "astro";
import { siGithub, siBluesky, siDiscord, siX, siYoutube } from "simple-icons";

const networks = {
  git: ["GitHub", siGithub.path, "#f0f6fc"],
  bluesky: ["Bluesky", siBluesky.path, "#249aff"],
  discord: ["Discord", siDiscord.path, "#587cff"],
  minecraft: ["Minecraft", "M1 1h22v22H1z M5 5v5h5V5z M14 5v5h5V5z M10 10v3H7v6h3v-2h4v2h3v-6h-3v-3z", "#76c650"],
  x: ["X", siX.path, "#fff"],
  youtube: ["YouTube", siYoutube.path, "#ff4545"],
};
type Profile = {
  title: string; icon: string; description: string; alignment?: "left" | "center" | "right";
  socials: { type: keyof typeof networks; handle: string; url: string }[];
};
const files = import.meta.glob<MarkdownInstance<Profile>>("./md-files/socials/*.md", { eager: true });
export const pages = new Map(Object.entries(files).map(([path, page]) => {
  const username = path.split("/").pop()!.slice(0, -3).toLowerCase();
  if (!page.frontmatter.icon?.startsWith("/") || page.frontmatter.icon.startsWith("//"))
    throw new Error("Missing local profile icon in " + path);
  if (!/^[a-z0-9_]{1,32}$/.test(username) || /^(s|socials|login|posts|projects|contact|dashboard|api|admin|cdn|404)$/.test(username))
    throw new Error("Invalid profile path " + path);
  return [username, page] as const;
}));

export function avatar(username: string) {
  const key = username.toLowerCase();
  const page = pages.get(key);
  return { icon: page?.frontmatter.icon ?? "/account.svg", href: page ? "/" + key + "/" : undefined };
}

export function links(profile: Profile) {
  return profile.socials.map(({ type, handle, url }) => {
    const [name, path, color] = networks[type];
    if (new URL(url).protocol !== "https:") throw new Error("Expected HTTPS social URL");
    return { name, handle, url, path, color };
  });
}
export function preview(username: string) {
  const profile = pages.get(username)!.frontmatter;
  return {
    title: username === "painterflow11" ? "Socials" : profile.title,
    description: profile.description,
    buttons: links(profile).map(({ name, url }) => ({ label: name, href: url })),
  };
}
export const socialsPreview = preview("painterflow11");
