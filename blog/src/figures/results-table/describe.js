// Text for the agent download: ResultsTable.svelte (the paper's Table 2) as a plain table, from its data.
import { esc, table } from '../../../bloggie/lib/describe.js'
import { flopText } from './table.js'

export const sources = ['src/figures/results-table/make-data.mjs']

const solved = (c) => `${c.solved.toFixed(2)}${c.published ? ' (published)' : ` ± ${c.sd.toFixed(2)}`}`

export function describe({ data }) {
  const cells = (c) => [solved(c), c.params, flopText(c.flop), c.fit]
  return `<h4>Table: Sudoku-Extreme and Maze-Unique results (the paper's Table 2)</h4>
<p>A table, one row per model: seven looped models, CRAM (highlighted) and CRAM with hand-set weights (gray). For each
task: Solved, the test accuracy in % (mean ± SD over three training runs; "published" marks a published accuracy shown
where our three-seed reproduction scored lower); Params, the nonzero parameters (for the hand-set row, unique nonzero
values); flop per puzzle, the mean inference operations including every search chain and failed search; Fit time, one
training run on one H200 (CRAM: the median of 7 complete fits after a first fit in the same process), with each looped model's name linked to its paper. On a narrow screen a switch shows one task at a time. Test sets: ${esc(data.test_sets.sudoku)};
${esc(data.test_sets.maze)}. Data: ${esc(data.source.file)} of ${esc(data.source.repository)} (${esc(data.source.commit)}).</p>
${table(['Model', 'Sudoku solved', 'Sudoku params', 'Sudoku flop/puzzle', 'Sudoku fit time', 'Maze solved', 'Maze params', 'Maze flop/puzzle', 'Maze fit time'],
    data.rows.map((r) => [r.name, ...cells(r.sudoku), ...cells(r.maze)]))}`
}
