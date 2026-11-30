// Text for the agent download: what ComputeSweep.svelte shows, and its numbers (each method's frontier ends and the
// flop ratios against CRAM), computed by its own numerics (sweep.js) from its data.
import { esc, table } from '../../../bloggie/lib/describe.js'
import { ratios } from './sweep.js'

export const sources = ['src/figures/compute-sweep/sweep.js', 'src/figures/compute-sweep/make-data.mjs']

const pct = (v) => `${(100 * v).toFixed(2)}%`
const g = (flop) => (flop / 1e9).toPrecision(3)

export function describe({ data }) {
  const r = ratios(data).sort((a, b) => a.ratio - b.ratio)
  const ebr = r.find((x) => x.name === 'EBR')
  return `<h4>Figure: Sudoku-Extreme puzzles solved against inference compute (the paper's Figure 2a)</h4>
<p>A line chart with a log x axis: the share of 10,000 Sudoku-Extreme test puzzles solved (y, %) against the mean
inference flop per puzzle (x, Gflop, 0.01 to 10^6), for CRAM (blue) and seven looped models, one color each (${esc(data.looped.map((m) => `${m.name}, ${m.full}`).join('; '))}).
Each method is drawn as its frontier: at each budget, its most accurate inference setting (steps, iterations, samples,
rollouts or stopping threshold, rescored from its Table 1 checkpoints). Points are means over three training runs;
bars span the lowest to the highest run. Solid lines stop early on their own (CRAM, TRMP, EBR); dashed lines spend the
same compute on every puzzle. CRAM's curve caps each puzzle's search at a flop budget (8 caps per decade). An upper
panel zooms into 98-100%. A dashed horizontal arrow runs from EBR's most accurate point (${pct(ebr.best.mean)} at ${g(ebr.best.flop)}
Gflop) to CRAM's cheapest point that solves at least as many puzzles (${pct(ebr.cram.mean)} at ${g(ebr.cram.flop)} Gflop),
labelled "${Math.round(ebr.ratio)}× fewer operations". Hovering a point shows its accuracy, seed range, flop count and setting;
hovering or focusing a legend entry highlights its method.
The figure enters once when half of it is on screen (Replay plays it again): the looped models' curves sweep in from left
to right, CRAM's curve draws in far to the left, the top 2% band of the lower panel lifts off and grows into the upper
panel, and the arrow draws from EBR to CRAM.
Data: ${esc(data.source.files.join(' and '))} of ${esc(data.source.repository)} (${esc(data.source.commit)}).</p>
${table(['Model', 'best solved', 'Gflop per puzzle', "CRAM's Gflop to match", 'fewer operations'],
    r.map((x) => [x.name, pct(x.best.mean), g(x.best.flop), g(x.cram.flop), `${Math.round(x.ratio).toLocaleString('en-US')}×`]))}
<p>CRAM's most accurate point: ${pct(data.cram.points.at(-1).mean)} at ${g(data.cram.points.at(-1).flop)} Gflop per puzzle.</p>`
}
