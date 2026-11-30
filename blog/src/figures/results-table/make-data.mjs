// Writes the post's data/results-table.json, the rows of ResultsTable.svelte (the paper's Table 2: Sudoku-Extreme and
// Maze-Unique), from "Table 1: Sudoku-Extreme and Maze-Unique" of RESULTS.md in the code repository
// (github.com/Prefrontal-AI/energy-reasoning-sudoku-maze), its snapshot of the paper's generated table. RESULTS.md
// names the record behind each row.
// Run: node src/figures/results-table/make-data.mjs [path to the code checkout]   (default $ENERGY_CODE, then Hugh's)
import { readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { seconds } from './table.js'

const code = process.argv[2] ?? process.env.ENERGY_CODE ?? '/data/users/hugh/code/energy-reasoning-sudoku-maze'
const FILE = 'RESULTS.md'
const text = readFileSync(`${code}/${FILE}`, 'utf8')
const commit = execFileSync('git', ['-C', code, 'log', '-1', '--format=%h %cs', '--', FILE]).toString().trim()

const section = text.split('## Table 1: Sudoku-Extreme and Maze-Unique')[1].split('\n## ')[0]
// the first Markdown table of the section: its lines up to the first line that is not a table row
const start = section.split('\n').findIndex((l) => l.startsWith('|'))
const lines = []
for (const l of section.split('\n').slice(start)) { if (!l.startsWith('|')) break; lines.push(l) }
const header = lines[0].split('|').slice(1, -1).map((c) => c.trim())
const EXPECT = ['Model', 'Sudoku solved', 'Params', 'FLOPs/puzzle', 'Fit time', 'Maze solved', 'Params', 'FLOPs/puzzle', 'Fit time']
if (header.join() !== EXPECT.join()) throw new Error(`RESULTS.md Table 1 has the columns ${header}`)

// "54.62 ±4.18" or "96.10 (published)"
function solved(cell) {
  const m = /^([\d.]+) (?:±([\d.]+)|\(published\))$/.exec(cell)
  if (!m) throw new Error(`solved ${cell}`)
  return { solved: Number(m[1]), sd: m[2] === undefined ? null : Number(m[2]), published: m[2] === undefined }
}
const task = ([s, params, flop, fit]) => ({ ...solved(s), params, flop: Number(flop), fit, fit_s: seconds(fit) })

const NAMES = { 'CRAM, hand-set weights': 'CRAM, hand-set' }
const KIND = { CRAM: 'cram', 'CRAM, hand-set': 'hand' }
const rows = lines.slice(2).map((line) => {
  const cells = line.split('|').slice(1, -1).map((c) => c.trim().replace(/\*\*/g, ''))
  if (cells.length !== 9) throw new Error(`row ${line}`)
  const name = NAMES[cells[0]] ?? cells[0]
  return { name, kind: KIND[name] ?? 'looped', sudoku: task(cells.slice(1, 5)), maze: task(cells.slice(5, 9)) }
})

writeFileSync(new URL('../../pages/posts/compact-energies/data/results-table.json', import.meta.url), JSON.stringify({
  about: "The paper's Table 2 (Sudoku-Extreme and Maze-Unique). Written by src/figures/results-table/make-data.mjs.",
  source: { repository: 'github.com/Prefrontal-AI/energy-reasoning-sudoku-maze', commit, file: FILE },
  test_sets: { sudoku: '412,786 Sudoku-Extreme puzzles (the official test set less 10,000 development puzzles)', maze: '1,000 Maze-Unique mazes' },
  rows,
}, null, 1) + '\n')
console.log(rows.length, 'rows from', FILE, commit)
