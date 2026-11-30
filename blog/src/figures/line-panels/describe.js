// Text for the agent download: what LinePanels.svelte shows, as one table per panel (each series' points), from its data.
import { esc, table } from '../../../bloggie/lib/describe.js'

export const sources = ['src/figures/line-panels/make-data.mjs', 'src/figures/line-panels/stats.js']

const num = (v) => (Math.abs(v) >= 1e5 ? v.toExponential(2) : String(v))

export function describe({ data, label }) {
  const xs = (s) => s.pts.map((p) => (data.x.scale === 'band' ? data.x.labels[p[0]] : num(p[0])))
  return `<h4>Figure: ${esc(label ?? 'line plot')}</h4>
<p>${data.panels.length > 1 ? `${data.panels.length} line plots stacked on one x axis` : 'A line plot'}: ${esc(data.x.label)} (x)
against ${esc(data.panels.map((P) => `${P.ylabel}${P.scale === 'log' ? ' (log scale)' : ''}`).join(' and '))} (y), one line per
series, colored as in the legend. A shaded band, where present, spans the lowest to the highest value it summarizes;
dots are single training runs; a filled ring marks the first point at the dashed guide line. Data: ${esc(data.source)}.</p>
${data.panels.map((P) => P.series.map((s) => `<p>${esc(P.ylabel)}, ${esc(s.name)}:</p>${table(['x', 'y', 'band low', 'band high'], s.pts.map((p, k) => [xs(s)[k], num(p[1]), p[2] === undefined ? '' : num(p[2]), p[3] === undefined ? '' : num(p[3])]))}`).join('')).join('')}`
}
