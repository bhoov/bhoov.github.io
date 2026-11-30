// Failure modes of ResultsTable's data and formats that the end-to-end run (which only sees text in cells) cannot see:
//   1. A row is missing, or a cell lands in the wrong column or task (the Markdown table parsed with a shift), so the
//      table no longer matches the paper's Table 2.
//   2. A fit time is read in the wrong unit (hours as seconds), so a comparison of fit times is wrong; "none" is not empty.
//   3. A "(published)" marker is lost, so a published accuracy reads as our reproduction.
//   4. A flop count is written with the wrong power of ten.
import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { seconds, flopText, flopParts } from './table.js'

const data = JSON.parse(readFileSync(new URL('../../pages/posts/compact-energies/data/results-table.json', import.meta.url)))
const row = (name) => data.rows.find((r) => r.name === name)

test("every row of the paper's Table 2 is here, with its cells in place", () => {
  assert.deepEqual(data.rows.map((r) => r.name), ['HRM', 'TRM', 'GRAM', 'EqR', 'FRM', 'TRMP', 'EBR', 'CRAM', 'CRAM, hand-set'])
  const cram = row('CRAM')
  assert.deepEqual([cram.sudoku.solved, cram.sudoku.sd, cram.sudoku.params, cram.sudoku.flop, cram.sudoku.fit], [100, 0, '7.7K', 2.02e9, '0.04 s'])
  assert.deepEqual([cram.maze.solved, cram.maze.sd, cram.maze.params, cram.maze.flop, cram.maze.fit], [100, 0, '18', 8.37e5, '0.13 s'])
  const trm = row('TRM')
  assert.deepEqual([trm.maze.solved, trm.maze.sd, trm.maze.params, trm.maze.flop, trm.maze.fit], [92.23, 13.37, '6.8M', 3.84e12, '15.6 h'])
  assert.equal(row('HRM').sudoku.solved, 54.62)
  assert.equal(row('CRAM, hand-set').maze.params, '3')
})

test('fit times are read in their units, and "none" stays empty', () => {
  assert.equal(seconds('1.2 h'), 4320)
  assert.equal(seconds('0.04 s'), 0.04)
  assert.equal(seconds('59 min'), 3540)
  assert.equal(seconds('none'), null)
  assert.equal(row('GRAM').maze.fit_s, 23.2 * 3600)
  assert.equal(row('CRAM, hand-set').sudoku.fit_s, null)
})

test('published accuracies keep their marker', () => {
  assert.deepEqual(data.rows.filter((r) => r.sudoku.published).map((r) => r.name), ['GRAM'])
  assert.deepEqual(data.rows.filter((r) => r.maze.published).map((r) => r.name), ['EqR'])
  assert.equal(row('GRAM').sudoku.sd, null)
})

test('flop counts keep their power of ten', () => {
  assert.equal(flopText(8.37e5), '8.37 × 10⁵')
  assert.equal(flopText(2.11e14), '2.11 × 10¹⁴')
  assert.equal(flopText(3.01e12), '3.01 × 10¹²')
})

test('a flop count splits into its mantissa and exponent', () => {
  assert.deepEqual(flopParts(8.37e5), { m: '8.37', e: 5 })
  assert.deepEqual(flopParts(1.2e14), { m: '1.20', e: 14 })
})
