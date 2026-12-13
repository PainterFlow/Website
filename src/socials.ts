import { siGithub, siBluesky, siDiscord } from "simple-icons";

export const profiles = [
  ["GitHub", "PainterFlow", "https://github.com/PainterFlow", siGithub.path, "#f0f6fc"],
  ["Bluesky", "painterflow11.bsky.social", "https://bsky.app/profile/painterflow11.bsky.social", siBluesky.path, "#249aff"],
  ["Discord", "PainterFlow11", "https://discord.com/users/1225789622487879692", siDiscord.path, "#587cff"],
  ["Minecraft", "PainterFlow11", "https://namemc.com/profile/PainterFlow11.1", "M1 1h22v22H1z M5 5v5h5V5z M14 5v5h5V5z M10 10v3H7v6h3v-2h4v2h3v-6h-3v-3z", "#76c650"],
];

export const socialsPreview = {
  title: "Socials",
  description: "Find me on GitHub, Bluesky, Discord and Minecraft.",
  buttons: profiles.map(([label, , href]) => ({ label, href })),
};
