// Writes the CRAM deck's picture of a Maze-Unique maze beside a Maze-Hard maze (src/pages/posts/cram/media/
// maze-unique-vs-hard.svg), each with its labeled path, from the test puzzles the post's puzzle figures use
// (public/posts/cram/site-figures/puzzles/maze.json and maze-hard.json; tokens: 0 wall, 1 open, 2 start S, 3 goal G;
// path: 1 on the labeled path). Maze-Unique has one path from S to G; Maze-Hard has loops, and its label is one
// shortest path.
// Run from the blog: node src/figures/maze-compare/make-svg.mjs [unique pool index] [hard pool index]
import { readFileSync, writeFileSync } from 'node:fs'

const DATA = 'public/posts/cram/site-figures/puzzles'
const OUT = 'src/pages/posts/cram/media/maze-unique-vs-hard.svg'
const [ui = 0, hi = 0] = process.argv.slice(2).map(Number)
const unique = JSON.parse(readFileSync(`${DATA}/maze.json`, 'utf8')).pool[ui]
const hard = JSON.parse(readFileSync(`${DATA}/maze-hard.json`, 'utf8')).pool[hi]

const N = 30
const CELL = 13
const SIZE = N * CELL
const GAP = 90
const LABEL = 56 // room above each maze for its name
const C = { wall: '#2d2b28', open: '#ffffff', path: '#18a372', ink: '#1f1d1a', muted: '#6e675d' } // path: the truth role's green (src/roles.js)

function maze(m, x0) {
  const parts = []
  for (let i = 0; i < N * N; i++) {
    const [r, c] = [Math.floor(i / N), i % N]
    const [x, y] = [x0 + c * CELL, LABEL + r * CELL]
    const t = m.tokens[i]
    if (t === '0') parts.push(`<rect x="${x}" y="${y}" width="${CELL}" height="${CELL}" fill="${C.wall}"/>`)
    else if (m.path[i] === '1' || t === '2' || t === '3') parts.push(`<rect x="${x + 2}" y="${y + 2}" width="${CELL - 4}" height="${CELL - 4}" rx="2" fill="${C.path}"/>`)
  }
  for (let i = 0; i < N * N; i++) {
    const t = m.tokens[i]
    if (t !== '2' && t !== '3') continue
    const [cx, cy] = [x0 + (i % N) * CELL + CELL / 2, LABEL + Math.floor(i / N) * CELL + CELL / 2]
    parts.push(`<circle cx="${cx}" cy="${cy}" r="${CELL * 0.95}" fill="${C.ink}"/><text x="${cx}" y="${cy}" dy="0.36em" text-anchor="middle" font-family="Inter, system-ui, sans-serif" font-size="${CELL * 1.25}" font-weight="700" fill="#fff">${t === '2' ? 'S' : 'G'}</text>`)
  }
  return `<rect x="${x0}" y="${LABEL}" width="${SIZE}" height="${SIZE}" fill="${C.open}" stroke="${C.wall}" stroke-width="1"/>${parts.join('')}`
}

const W = 2 * SIZE + GAP
const H = LABEL + SIZE
const title = (x, name, sub) => `<text x="${x + SIZE / 2}" y="32" text-anchor="middle" font-family="Inter, system-ui, sans-serif" font-size="30" font-weight="700" fill="${C.ink}">${name}<tspan font-weight="400" fill="${C.muted}"> · ${sub}</tspan></text>`
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="A Maze-Unique maze, with one path from S to G, beside a Maze-Hard maze, which has loops and is labeled with one shortest path">
${title(0, 'Maze-Unique', 'one path')}
${title(SIZE + GAP, 'Maze-Hard', 'loops')}
${maze(unique, 0)}
${maze(hard, SIZE + GAP)}
</svg>
`
writeFileSync(OUT, svg)
console.log(`wrote ${OUT}: Maze-Unique test maze ${unique.id}, Maze-Hard test maze ${hard.id}, ${(svg.length / 1024).toFixed(0)} KB`)
