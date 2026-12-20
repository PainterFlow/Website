import { isIP } from "node:net";

export function deviceLabel(agent: string) {
  const browser = /Edg(A|iOS)?\//.test(agent) ? "Edge"
    : /OPR\//.test(agent) ? "Opera"
    : /Firefox|FxiOS/.test(agent) ? "Firefox"
    : /Chrome|CriOS/.test(agent) ? "Chrome"
    : /Safari/.test(agent) ? "Safari" : "Browser";
  const platform = /iPhone|iPod/.test(agent) ? "iPhone"
    : /iPad|Macintosh.*Mobile/.test(agent) ? "iPad"
    : /Android/.test(agent) ? "Android"
    : /Windows/.test(agent) ? "Windows"
    : /Macintosh/.test(agent) ? "macOS"
    : /CrOS/.test(agent) ? "ChromeOS"
    : /Linux/.test(agent) ? "Linux" : "";
  const version = agent.match(/(?:Edg(?:A|iOS)?|OPR|Firefox|FxiOS)\/([\d.]{1,24})/) ??
    agent.match(/(?:Chrome|CriOS|Version)\/([\d.]{1,24})/);
  const name = version ? browser + " " + version[1] : browser;
  return platform ? name + " on " + platform : name;
}

export function sessionNetwork(headers: Headers) {
  if (process.env.VERCEL !== "1") return {};
  const ip = headers.get("x-real-ip") ?? "";
  const code = headers.get("x-vercel-ip-country") ?? "";
  const country = /^[A-Z]{2}$/.test(code)
    ? new Intl.DisplayNames(["en"], { type: "region" }).of(code) : undefined;
  let city = "";
  try {
    city = decodeURIComponent(headers.get("x-vercel-ip-city") ?? "").slice(0, 120);
  } catch {
    // A malformed location must not block sign-in.
  }
  return { ip: isIP(ip) ? ip : null, location: [city, country].filter(Boolean).join(", ") || null };
}
