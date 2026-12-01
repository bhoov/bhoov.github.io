// Display equations that are wider than their column, mostly on a phone, are set smaller until they fit, down to MIN of
// their size; one that is still too wide scrolls sideways inside its .katex-display (site.css), as before. A numbered
// equation's number (.katex-tag) sits at the right edge while the equation stays centred, so the equation needs the
// number's width, and a gap of 1em, free on both sides. Post.astro calls this once the page is laid out, after fonts load, and
// on every resize.
const MIN = 0.6

export function fitDisplayMath(root) {
  const displays = [...root.querySelectorAll('.katex-display')]
  for (const display of displays) display.style.removeProperty('font-size')
  // Read every size first, then write, so the page is laid out once.
  const sizes = displays.map((display) => {
    const bases = display.querySelectorAll('.katex-html > .katex-base')
    const free = display.clientWidth
    if (!bases.length || !free) return null
    const size = parseFloat(getComputedStyle(display).fontSize)
    const tag = display.querySelector('.katex-tag')
    const body = bases[bases.length - 1].getBoundingClientRect().right - bases[0].getBoundingClientRect().left
    const need = body + (tag ? 2 * (tag.getBoundingClientRect().width + size) : 0)
    return need > free ? size * Math.max(MIN, (free - 2) / need) : null
  })
  displays.forEach((display, k) => { if (sizes[k]) display.style.fontSize = `${sizes[k].toFixed(2)}px` })
}
