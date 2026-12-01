// LinePanels: a legend entry per method, one panel per data panel, a line per series in each panel, and every point
// of every line, band and dot inside its panel's axes (a value outside the axis range would be drawn past them).
// The charts do not animate and have no controls.
// Run by bloggie/e2e/run.js (bloggie/e2e/figures.js loads it); see bloggie/e2e/figures.js for what a check file exports.
import { $island, expect } from 'bloggie/e2e/helpers.js'

async function linePanels(page, i) {
  const seen = await page.evaluate(`(() => {
    const f = ${$island(i)}.querySelector('.lp-fig')
    const nums = (d) => (d.match(/-?[\\d.]+(?:e-?\\d+)?|NaN|Infinity/g) ?? []).map(Number)
    const panels = [...f.querySelectorAll('.lp-panel')].map((g) => {
      // The panel's axes: its y axis (x = 0) and its x axis, the two lines after the ticks.
      const yAxis = [...g.querySelectorAll(':scope > line')].find((l) => l.getAttribute('x1') === '0' && l.getAttribute('x2') === '0')
      const xAxis = yAxis.nextElementSibling
      const box = { x0: 0, x1: Number(xAxis.getAttribute('x2')), y0: Number(yAxis.getAttribute('y1')), y1: Number(yAxis.getAttribute('y2')) }
      const points = []
      for (const p of g.querySelectorAll(':scope > path')) { const n = nums(p.getAttribute('d')); for (let k = 0; k + 1 < n.length; k += 2) points.push([n[k], n[k + 1]]) }
      for (const c of g.querySelectorAll(':scope > circle')) points.push([Number(c.getAttribute('cx')), Number(c.getAttribute('cy'))])
      const out = points.filter(([x, y]) => !(x >= box.x0 - 1 && x <= box.x1 + 1 && y >= box.y0 - 1 && y <= box.y1 + 1))
      return { lines: g.querySelectorAll(':scope > path[fill="none"]').length, points: points.length, out: out.slice(0, 3).map((p) => p.map((v) => Math.round(v)).join(',')), box }
    })
    return { label: f.querySelector('svg').getAttribute('aria-label'), legend: [...f.querySelectorAll('.lp-legend span')].map((s) => s.textContent.trim()), panels }
  })()`)
  expect(seen.legend.length >= 2, `the legend names ${seen.legend.join(', ') || 'nothing'}`)
  expect(seen.panels.length >= 1, 'no panels drawn')
  for (const [k, p] of seen.panels.entries()) {
    expect(p.lines >= 1 && p.lines <= seen.legend.length, `panel ${k + 1} draws ${p.lines} lines for ${seen.legend.length} methods`)
    expect(!p.out.length, `panel ${k + 1}: points outside its axes (${JSON.stringify(p.box)}): ${p.out.join(' ')}`)
  }
  return { chart: seen.label, legend: seen.legend.join(', '), panels: seen.panels.map((p) => `${p.lines} lines, ${p.points} points inside the axes`) }
}

export const checks = { LinePanels: linePanels }
