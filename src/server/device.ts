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
  return platform ? browser + " on " + platform : browser;
}
