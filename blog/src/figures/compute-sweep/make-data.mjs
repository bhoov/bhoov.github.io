// Writes the post's data/compute-sweep.json, the data of ComputeSweep.svelte (the paper's Figure 2a), from two exports
// of the code repository (github.com/Prefrontal-AI/energy-reasoning-sudoku-maze):
//   results/compute-sweep/sudoku-extreme.json   the looped models rescored at grids of their inference settings
//                                               (timing/sweep/build.py; Pilots CS1-CS3 of timing/NOTES.md)
//   results/cram-anytime/sudoku-extreme.json    CRAM's solve rate against a per-puzzle flop cap (v2/cram_anytime_export.py)
// Both on the same 10,000 Sudoku-Extreme test puzzles (full-all rows 10,000-19,999). Each method keeps only its
// frontier (sweep.js): the points that no cheaper setting beats. lo and hi are the lowest and highest of the three
// training runs.
// Run: node src/figures/compute-sweep/make-data.mjs [path to the code checkout]   (default $ENERGY_CODE, then Hugh's)
import { readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { frontier } from './sweep.js'

const code = process.argv[2] ?? process.env.ENERGY_CODE ?? '/data/users/hugh/code/energy-reasoning-sudoku-maze'
const read = (f) => JSON.parse(readFileSync(`${code}/${f}`, 'utf8'))
const SWEEP = 'results/compute-sweep/sudoku-extreme.json'
const ANYTIME = 'results/cram-anytime/sudoku-extreme.json'
const sweep = read(SWEEP)
const anytime = read(ANYTIME)
const commit = execFileSync('git', ['-C', code, 'log', '-1', '--format=%h %cs', '--', SWEEP, ANYTIME]).toString().trim()

const NAMES = {
  HRM: 'Hierarchical Reasoning Model',
  TRM: 'Tiny Recursive Model',
  GRAM: 'Generative Recursive Reasoning',
  EqR: 'Equilibrium Reasoners',
  FRM: 'Flow Reasoning Model',
  TRMP: 'Tiny Recursive Message Passing',
  EBR: 'Energy-Based Reasoners',
}
// Methods whose search stops early on its own (the others spend the same compute on every puzzle).
const STOPS = new Set(['TRMP', 'EBR'])
const plural = (n, one, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`

// A setting in words, from its knobs.
function setting(method, k) {
  switch (method) {
    case 'HRM': case 'TRM': return plural(k.act_steps, 'reasoning step')
    case 'FRM': return plural(k.held_iters, 'iteration')
    case 'GRAM': return `${plural(k.act_steps, 'step')} per trajectory, ${plural(k.samples, 'sample')}`
    case 'EqR': return `depth ${k.depth}, ${plural(k.breadth, 'trajectory', 'trajectories')}`
    case 'TRMP': return `${plural(k.rollouts, 'rollout')}, at most ${plural(k.step_cap, 'step')} each`
    case 'EBR': return k.tau
      ? `stop when |∇E| < ${k.tau}, at most ${plural(k.depth, 'segment')}, ${plural(k.samples, 'sample')}`
      : `${plural(k.depth, 'segment')}, ${plural(k.samples, 'sample')}`
  }
  throw new Error(`no words for ${method}`)
}

const key = (r) => `${r.method}|${r.knob}|${r.setting}|${r.knobs.stop ?? ''}`
const runs = new Map()
for (const r of sweep.rows) {
  if (r.n !== 10000) throw new Error(`${key(r)} seed ${r.seed}: ${r.n} puzzles`)
  runs.set(key(r), [...(runs.get(key(r)) ?? []), r.solve_rate])
}
const round = (v, d) => Number(v.toPrecision(d))
const looped = Object.keys(NAMES).map((name) => {
  const pts = sweep.summary.filter((s) => s.method === name).map((s) => {
    const seeds = runs.get(key(s))
    if (seeds.length !== 3) throw new Error(`${key(s)}: ${seeds.length} seeds`)
    return { flop: round(s.mean_flop, 4), mean: round(s.solve_rate_mean, 6), lo: Math.min(...seeds), hi: Math.max(...seeds), setting: setting(name, s.knobs), ...(s.table1 ? { table1: true } : {}) }
  })
  return { name, full: NAMES[name], stops: STOPS.has(name), puzzles: 10000, points: frontier(pts) }
})

const caps = anytime.sets.first10k
if (anytime.n_puzzles.first10k !== 10000) throw new Error('CRAM first10k is not 10,000 puzzles')
const cram = {
  name: 'CRAM', full: 'Compact Reasoning Associative Memory', stops: true, puzzles: 10000,
  points: frontier(caps.filter((c) => c.solved_mean > 0).map((c) => ({
    flop: round(c.mean_flop, 4), mean: round(c.solved_mean, 6), lo: Math.min(...c.solved_per_seed), hi: Math.max(...c.solved_per_seed),
    setting: `each search capped at ${c.cap.toPrecision(2).replace('e+', 'e')} flop`,
  }))),
}

writeFileSync(new URL('../../pages/posts/compact-energies/data/compute-sweep.json', import.meta.url), JSON.stringify({
  about: 'Sudoku-Extreme solve rate against mean inference flop per puzzle, 10,000 test puzzles, three training runs per method; each method\'s frontier. Written by src/figures/compute-sweep/make-data.mjs.',
  source: { repository: 'github.com/Prefrontal-AI/energy-reasoning-sudoku-maze', commit, files: [SWEEP, ANYTIME] },
  cram, looped,
}) + '\n')
for (const m of [cram, ...looped]) console.log(m.name.padEnd(5), m.points.length, 'points, best', (100 * m.points.at(-1).mean).toFixed(3), '% at', m.points.at(-1).flop.toPrecision(3))
