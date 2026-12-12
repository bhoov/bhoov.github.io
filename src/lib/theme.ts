// The color theme as the page loads, as an inline script (`<script is:inline set:html={themeScript(true)} />`), so the
// page paints in the right theme. src/layouts/Base.astro runs it in <head>; src/components/SiteHeader.astro runs it too,
// which covers the blog's pages, which use the top bar but not Base.astro. Each part runs once per page.
//
// followChoice: the page takes the reader's choice from the top bar's toggle (localStorage "theme", set as
// <html data-theme>), else it follows the system setting. False on the CV, which is always light, and on the blog, which
// follows the system setting only.
//
// The tab icon does not follow that choice: it sits in the browser's tab bar, so it follows the browser's color scheme
// (/favicon-light.svg or /favicon-dark.svg). It is set here, not left to favicon.svg's own media query, because browsers
// often pick favicon.ico (light colors only), and some render an SVG icon in the light scheme. The other icon links stay
// in the HTML for browsers without JavaScript; the script removes them.
export const themeScript = (followChoice: boolean) => `(() => {
  const root = document.documentElement;
  ${followChoice ? `if (!window.__themeChoice) {
    window.__themeChoice = true;
    try {
      const kept = localStorage.getItem("theme");
      if (kept === "light" || kept === "dark") root.dataset.theme = kept;
    } catch {}
  }` : ""}
  if (window.__themeIcon) return;
  window.__themeIcon = true;
  const system = matchMedia("(prefers-color-scheme: dark)");
  const icon = () => {
    const theme = system.matches ? "dark" : "light";
    for (const old of document.querySelectorAll('link[rel~="icon"]:not([data-theme-icon])')) old.remove();
    let link = document.querySelector("link[data-theme-icon]");
    if (!link) {
      link = document.createElement("link");
      link.rel = "icon";
      link.type = "image/svg+xml";
      link.dataset.themeIcon = "";
      document.head.append(link);
    }
    const href = "/favicon-" + theme + ".svg?v=2";
    if (link.getAttribute("href") !== href) link.setAttribute("href", href);
  };
  icon();
  system.addEventListener("change", icon);
})();`;
