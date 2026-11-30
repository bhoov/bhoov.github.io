// Failure modes of ComputeSweep's data and numerics that the end-to-end run (which only sees an SVG) cannot see:
//   1. A frontier keeps a point that a cheaper point beats, or drops the most accurate point (then a curve dips, or a
//      method's best accuracy is missing from the figure and from the arrow).
//   2. A point's seed range does not contain its mean (the error bar is drawn from the wrong runs).
//   3. CRAM's curve is read from the wrong puzzle set (all 412,786 test puzzles instead of the 10,000 the baselines
//      were swept on), or a method is missing; then the comparison is not like for like.
//   4. The arrow does not reproduce the paper's Figure 2a: EBR's best 99.86% at 5.4e11 FLOPs, CRAM's cheapest point
//      at least as accurate at 1.9e9, 282x fewer.
import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { frontier, match, ratios } from './sweep.js'

const data = JSON.parse(readFileSync(new URL('../../pages/posts/compact-energies/data/compute-sweep.json', import.meta.url)))
const all = [data.cram, ...data.looped]

test('frontier keeps exactly the points no cheaper point beats', () => {
  const pts = [[5, 0.5], [1, 0.2], [2, 0.1], [3, 0.6], [4, 0.6], [6, 0.55], [7, 0.9]].map(([flop, mean]) => ({ flop, mean }))
  assert.deepEqual(frontier(pts).map((p) => p.flop), [1, 3, 7])
  for (const m of all) {
    for (let k = 1; k < m.points.length; k++) {
      assert.ok(m.points[k].flop >= m.points[k - 1].flop, `${m.name}: flop falls at point ${k}`)
      assert.ok(m.points[k].mean > m.points[k - 1].mean, `${m.name}: accuracy does not rise at point ${k}`)
    }
  }
})

test('each point lies within its seed range', () => {
  for (const m of all) for (const p of m.points) assert.ok(p.lo <= p.mean + 1e-12 && p.mean <= p.hi + 1e-12, `${m.name} ${p.setting}`)
})

test('every method of the paper is here, each on the same 10,000 puzzles', () => {
  assert.deepEqual(data.looped.map((m) => m.name).sort(), ['EBR', 'EqR', 'FRM', 'GRAM', 'HRM', 'TRM', 'TRMP'])
  for (const m of all) assert.equal(m.puzzles, 10000, m.name)
})

test("the arrow reproduces the paper's 282x against EBR", () => {
  const ebr = data.looped.find((m) => m.name === 'EBR').points.at(-1)
  const cram = match(data.cram.points, ebr.mean)
  assert.equal((100 * ebr.mean).toFixed(2), '99.86')
  assert.equal(ebr.flop.toPrecision(2), '5.4e+11')
  assert.equal(cram.flop.toPrecision(2), '1.9e+9')
  assert.equal(Math.round(ebr.flop / cram.flop), 282)
  const r = ratios(data)
  assert.equal(Math.min(...r.map((x) => x.ratio)), r.find((x) => x.name === 'EBR').ratio, 'EBR is the smallest ratio')
})
