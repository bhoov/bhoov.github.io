// Loads the script of each CRAM site figure on the page (SiteFigure.astro marks each figure with a hidden
// <span data-site-figure="<script>" data-for="<the figure's id>">): on a slide at once, since a deck stacks its slides and
// hides all but one, which an IntersectionObserver cannot see; in a post once the figure comes within 1200px of the
// viewport, as the site does. A script runs once, however many figures need it.
// The scripts are imported, not loaded by URL, so that the build bundles them with their engine, worker and data, and the
// deck's offline download, one HTML file opened from disk, holds them.
const SCRIPTS = {
  'speed-figure': () => import('./speed-figure.js'),
  'ebm-explainer': () => import('./ebm-explainer.js'),
  'puzzles-figure': () => import('./puzzles-figure.js'),
  'maze-hard-figure': () => import('./maze-hard-figure.js'),
}

export function loadSiteFigures() {
  for (const mark of document.querySelectorAll('[data-site-figure]')) {
    const load = SCRIPTS[mark.dataset.siteFigure]
    if (!load) throw new Error(`SiteFigure: no script ${mark.dataset.siteFigure}`)
    const el = mark.dataset.for ? document.getElementById(mark.dataset.for) : null
    const run = () => load().catch((error) => console.error(`${mark.dataset.siteFigure}:`, error))
    if (mark.hasAttribute('data-slide') || !el || !('IntersectionObserver' in window)) { run(); continue }
    const near = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return
      near.disconnect()
      run()
    }, { rootMargin: '1200px' })
    near.observe(el)
  }
}
