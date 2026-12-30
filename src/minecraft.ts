const files = Object.keys(import.meta.glob("/src/assets/socials/*/mc-skins/*.png"));

export function skinsFor(username: string) {
  const prefix = `/src/assets/socials/${username}/mc-skins/`;
  return files.filter(file => file.startsWith(prefix)).map(file => file.slice(prefix.length, -4));
}

export function textureUrl(folder: string, name: string) {
  return `/cdn/socials/${folder}/${encodeURIComponent(name)}.png`;
}
