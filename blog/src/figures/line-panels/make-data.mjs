// Writes three data files of the CRAM post, each drawn by LinePanels.svelte, from the frozen result files in the paper's
// data/ folder (~/Writing/26-energy-reasoning1/data; each file names its source in the code repository):
//   data/difficulty.json        the paper's Figure 3a: Sudoku-Extreme compute and accuracy per difficulty bin
//                               (sudoku-difficulty.json; as scripts/make_difficulty_data_efficiency.py)
//   data/data-efficiency.json   the paper's Figure 3b: test accuracy against unique training puzzles
//                               (sudoku-data-eff-de2-{cram,baselines}.json; as scripts/plot_looped_data_efficiency.py)
//   data/training-methods.json  the paper's Figure 4: development accuracy against training time, five objectives
//                               (alt-many.json; as scripts/make_alt_training.py, figure())
// Run: node src/figures/line-panels/make-data.mjs [path to the paper checkout]   (default ~/Writing/26-energy-reasoning1)
import { readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { median, mean, percentile } from './stats.js'

const paper = process.argv[2] ?? `${homedir()}/Writing/26-energy-reasoning1`
const read = (f) => JSON.parse(readFileSync(`${paper}/data/${f}`, 'utf8'))
const out = new URL('../../pages/posts/cram/data/', import.meta.url)
const write = (name, obj) => writeFileSync(new URL(name, out), JSON.stringify(obj) + '\n')
const r3 = (v) => Number(v.toPrecision(4))

// The color slot of each series: the slots of ComputeSweep.svelte (CRAM 0, HRM 1, TRM 2, GRAM 3, EqR 4, FRM 5, TRMP 6, EBR 7),
// except FRM, which takes amber (3) as in the paper's Figure 3: its dark green is hard to tell from TRM's green where the
// two curves cross, and GRAM is in none of these plots.
const SLOT = { CRAM: 0, TRM: 2, FRM: 3, EBR: 7 }

// Figure 3a: CRAM, EBR and FRM, each baseline at its most accurate compute-sweep setting (as the paper).
{
  const D = read('sudoku-difficulty.json')
  const labels = D.bins.map(([lo, hi]) => (hi > 1e6 ? `${lo}+` : hi - lo > 1 ? `${lo}–${hi - 1}` : `${lo}`))
  const names = ['CRAM', 'EBR', 'FRM']
  const varies = new Set(['CRAM', 'EBR'])
  const series = (f) => names.map((name) => ({ name, slot: SLOT[name], pts: D.models[name].bins.map((b, k) => f(b, k, name)) }))
  write('difficulty.json', {
    x: { label: 'difficulty rating of the puzzle (dataset)', scale: 'band', labels },
    panels: [
      { ylabel: 'FLOPs per puzzle', scale: 'log', domain: [1e7, 1e13], ticks: [1e7, 1e9, 1e11, 1e13],
        series: series((b, k, name) => [k, r3(b.flop_median), ...(varies.has(name) ? [r3(b.flop_p10), r3(b.flop_p90)] : [])]) },
      { ylabel: 'solved (%)', scale: 'linear', domain: [96, 100.2], ticks: [96, 97, 98, 99, 100],
        series: series((b, k) => [k, r3(median(b.solved_pct)), r3(Math.min(...b.solved_pct)), r3(Math.max(...b.solved_pct))]) },
    ],
    counts: D.bin_counts,
    source: 'data/sudoku-difficulty.json of the paper (code: v2/difficulty_export.py)',
  })
}

// Figure 3b: medians over six training runs at each number of unique puzzles; each run is a dot.
{
  const by = new Map()
  const add = (name, k, v) => by.set(`${name}|${k}`, [...(by.get(`${name}|${k}`) ?? []), v])
  for (const r of read('sudoku-data-eff-de2-cram.json').rows) if (r.test10k) add('CRAM', r.k, (100 * r.test10k.solved) / r.test10k.n)
  for (const r of read('sudoku-data-eff-de2-baselines.json').rows) {
    const t = r.method === 'EBR' ? r.test10k['gtan0.2-cap64-N5'] : r.test10k
    add(r.method, r.k, 100 * t.rate)
  }
  const names = ['CRAM', 'EBR', 'FRM', 'TRM']
  write('data-efficiency.json', {
    x: { label: 'unique training puzzles (100 boards each, log scale)', scale: 'log', domain: [0.8, 130000],
      ticks: [[1, '1'], [10, '10'], [100, '100'], [1000, '1k'], [10000, '10k'], [100000, '100k']] },
    panels: [{ ylabel: 'test puzzles solved (%)', scale: 'linear', domain: [-3, 103], ticks: [0, 25, 50, 75, 100], guide: 98,
      series: names.map((name) => {
        const ks = [...by.keys()].filter((key) => key.startsWith(`${name}|`)).map((key) => Number(key.split('|')[1])).sort((a, b) => a - b)
        const runs = ks.map((k) => by.get(`${name}|${k}`))
        if (runs.some((v) => v.length !== 6)) throw new Error(`${name}: a point without six runs`)
        return { name, slot: SLOT[name], pts: ks.map((k, i) => [k, r3(median(runs[i]))]), dots: ks.flatMap((k, i) => runs[i].map((v) => [k, r3(v)])) }
      }) }],
    source: 'data/sudoku-data-eff-de2-cram.json and data/sudoku-data-eff-de2-baselines.json of the paper (code: v2/DATAEFF-NOTES.md, Pilot DE2)',
  })
}

// Figure 4: the mean over 20 runs at each probed update, placed at the median of the runs' training times after their
// one-time start-up plus the time to fit the stopping threshold; a band from the 25th to the 75th percentile of the runs.
{
  const many = read('alt-many.json')
  const METHODS = [['pl', 'Pseudolikelihood', 0], ['mpf', 'Min. probability flow', 2], ['bptt1', 'One-step BPTT', 3], ['cd', 'Contrastive divergence', 1], ['bptt', 'Full BPTT', 6]]
  const startUp = (curve) => {
    const t = Object.fromEntries(curve.map(([x, , u]) => [u, x]))
    return t[1] - median(Array.from({ length: 20 }, (_, k) => t[k + 2] - t[k + 1]))
  }
  const series = METHODS.map(([key, name, slot]) => {
    const seeds = Object.values(many.tasks.sudoku[key])
    const ready = mean(many.ready_s.sudoku[key])
    const runs = seeds.map((sd) => {
      const s = startUp(sd.curve)
      return new Map(sd.curve.map(([x, y, u]) => [u, [x - s + ready, y]]))
    })
    const common = [...runs[0].keys()].filter((u) => runs.every((m) => m.has(u))).sort((a, b) => a - b)
    const pts = common.map((u) => {
      const ys = runs.map((m) => m.get(u)[1])
      return [r3(median(runs.map((m) => m.get(u)[0]))), r3(mean(ys)), r3(percentile(ys, 25)), r3(percentile(ys, 75))]
    })
    const hit = pts.find((p) => p[1] >= 99)
    return { name, slot, pts, mark: hit ? [hit[0], hit[1]] : null, runs: runs.length }
  })
  write('training-methods.json', {
    x: { label: 'training time on one H200 (log scale)', scale: 'log', domain: [0.008, 300],
      ticks: [[0.01, '10 ms'], [0.1, '100 ms'], [1, '1 s'], [10, '10 s'], [100, '100 s']] },
    panels: [{ ylabel: 'development puzzles solved (%)', scale: 'linear', domain: [-3, 103], ticks: [0, 25, 50, 75, 100], guide: 99, series }],
    source: 'data/alt-many.json of the paper (code: v2/ALT-TRAIN-NOTES.md, ALT1 amendment 11)',
  })
}
console.log('wrote difficulty.json, data-efficiency.json and training-methods.json')
