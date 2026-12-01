// The searches of the CRAM post's puzzles figure (#fig-puzzles), as plain JavaScript with no DOM: the trained energies
// of the paper's four tasks, and the search that the paper's evaluation runs on each. puzzles-worker.js runs them in
// the browser; tools/check-cram-puzzles.mjs runs them in Node and compares them with the Python code.
//
// The data files (puzzles/<task>.json, written by tools/export-cram-puzzles.py) hold the learned parameters as the
// checkpoints store them, the constants of each search, and puzzles from each test set. Each search below follows one
// Python function of the code repository (github.com/Prefrontal-AI/energy-reasoning-sudoku-maze, v2/):
//   sudoku    pairenergy/cram_sudoku_general.py GeneralSearch (focused heat-bath Gibbs, 4 chains, annealed temperature,
//             stop at E <= tau + tol)
//   maze      pairenergy/maze_unique.py gibbs (focused Gibbs at T = 0 from every open cell on; stop when no cell can
//             lower the energy)
//   nqueens   pairenergy/cram_nqueens.py solve (focused heat-bath Gibbs from the given queens; stop='local')
//   coloring  pairenergy/cram_graph_coloring.py solve (focused heat-bath Gibbs from random colourings; stop='terms')
//   maze-hard pairenergy/cram_maze_hard_graph.py GraphLatentEnergyMU with cram_he_run.evaluate (hidden-layer settle, then
//             the damped descent of maze_h3.descend; deterministic; see its section below)
// What differs from Python: the random numbers (a seeded generator here, Philox or torch's generator there), so a
// puzzle takes another path to its answer; arithmetic in float64 (float32 in Python, except graph colouring); the
// heat-bath draw by inverse CDF instead of the Gumbel maximum (the same distribution); for N-Queens and graph colouring,
// fewer chains (the caller chooses; Python runs 20); and a Sudoku search returns at the move where its first chain
// passes the test, where Python finishes the batch of 4,096 moves first (the returned board is the same: that chain
// is frozen at its passing move). A move is one update of one cell in every chain that is still running.
//
// Dimension names: n cells (or vertices), v cell states, c chains, k neighbour slots.

// --- how the figure runs each search: chains per puzzle (Python: Sudoku 4, Maze-Unique 1, N-Queens and graph colouring
// 20), and the move budget (Python: Sudoku 4e11 flop, about 134 million moves; the others as here)
export const CHAINS = { sudoku: 4, maze: 1, nqueens: 4, coloring: 4, 'maze-hard': 1 }
export const BUDGET = { sudoku: 4000000, maze: 20000, nqueens: 20000, coloring: 10000, 'maze-hard': 2048 }
// the seed of a puzzle's search: fixed per task and puzzle, so that a puzzle replays the same way (and the still of
// tools/make-cram-puzzles-still.mjs is the search the browser runs)
export const seedFor = (task, id) => (Math.imul(id + 1, 2654435761) ^ (['sudoku', 'maze', 'nqueens', 'coloring', 'maze-hard'].indexOf(task) * 40503)) >>> 0

// --- data
export function decode(t) {
  const bin = typeof atob === 'function' ? atob(t.b64) : Buffer.from(t.b64, 'base64').toString('binary')
  const bytes = new Uint8Array(bin.length)
  for (let k = 0; k < bin.length; k++) bytes[k] = bin.charCodeAt(k)
  const Type = { float32: Float32Array, uint8: Uint8Array, int32: Int32Array }[t.dtype]
  return Array.from(new Type(bytes.buffer))
}

// A seeded generator of uniform numbers in [0, 1) (sfc32, four 32-bit words of state)
export function makeRng(seed) {
  let a = 0x9e3779b9, b = 0x243f6a88, c = 0xb7e15162, d = seed >>> 0
  const next = () => {
    a >>>= 0; b >>>= 0; c >>>= 0; d >>>= 0
    let t = (a + b) | 0
    a = b ^ (b >>> 9)
    b = (c + (c << 3)) | 0
    c = (c << 21) | (c >>> 11)
    d = (d + 1) | 0
    t = (t + d) | 0
    c = (c + t) | 0
    return (t >>> 0) / 4294967296
  }
  for (let k = 0; k < 15; k++) next()
  return next
}

// Heat bath: a state drawn with probability proportional to exp(-L[off + s] / T), s < v
function heatBath(L, off, v, T, u) {
  let lo = Infinity
  for (let s = 0; s < v; s++) if (L[off + s] < lo) lo = L[off + s]
  let z = 0
  const w = heatBath.w
  for (let s = 0; s < v; s++) { w[s] = Math.exp(-(L[off + s] - lo) / T); z += w[s] }
  let r = u * z
  for (let s = 0; s < v - 1; s++) { r -= w[s]; if (r < 0) return s }
  return v - 1
}
heatBath.w = new Float64Array(16)

// --- the trajectory a search returns: board frames and an energy trace, each thinned to at most `max` entries by
// keeping every stride-th move and doubling the stride when full; the move where the search stops is always kept
class Recorder {
  constructor(chains, n, maxFrames, maxPoints) {
    Object.assign(this, { chains, n, maxFrames, maxPoints, fStride: 1, pStride: 1 })
    this.frames = [] // { t, boards: Uint8Array(chains * n) }
    this.pt = [] // move of each energy point
    this.pe = [] // chains energies per point
  }
  frame(t, boards) {
    if (t % this.fStride) return
    this.frames.push({ t, boards: boards.slice() })
    if (this.frames.length >= 2 * this.maxFrames) { this.fStride *= 2; this.frames = this.frames.filter((f) => f.t % this.fStride === 0) }
  }
  point(t, E) {
    if (t % this.pStride) return
    this.pt.push(t)
    this.pe.push(...E)
    if (this.pt.length >= 2 * this.maxPoints) {
      this.pStride *= 2
      const keep = this.pt.map((x) => x % this.pStride === 0)
      this.pe = this.pe.filter((_, k) => keep[Math.floor(k / this.chains)])
      this.pt = this.pt.filter((_, k) => keep[k])
    }
  }
  last(t, boards, E) {
    if (!this.frames.length || this.frames.at(-1).t !== t) this.frames.push({ t, boards: boards.slice() })
    if (!this.pt.length || this.pt.at(-1) !== t) { this.pt.push(t); this.pe.push(...E) }
  }
  result(extra) {
    return { chains: this.chains, n: this.n, frameStride: this.fStride, frames: this.frames, trace: { t: Float64Array.from(this.pt), E: Float64Array.from(this.pe) }, ...extra }
  }
}

// ======================================================================================== Sudoku-Extreme
// E(y) = sum_(i<j) W_ij[y_i, y_j] + sum_i B_i[y_i]. S[i, j] = W_ij and S[j, i] = W_ij^T. The fields of a chain:
// G[i, a] = sum_j S[i, j, a, y_j]; the local energy of digit a at cell i is L = G[i, a] + B[i, a].
function buildSudoku(d) {
  const { n, v } = d.model
  const [I, J, A, Cc, w, B] = ['i', 'j', 'a', 'c', 'w', 'B'].map((k) => decode(d.model[k]))
  // coupled cells: any nonzero entry in the pair's table (pairenergy.cram_sudoku_general.neighbour_blocks)
  const blocks = new Map() // key m * n + i -> Float64Array(v * v): R[a, c] = S[m, i, a, c]
  const put = (m, i, a, c, x) => {
    const key = m * n + i
    if (!blocks.has(key)) blocks.set(key, new Float64Array(v * v))
    blocks.get(key)[a * v + c] = x
  }
  for (let e = 0; e < w.length; e++) { put(I[e], J[e], A[e], Cc[e], w[e]); put(J[e], I[e], Cc[e], A[e], w[e]) }
  const nbr = Array.from({ length: n }, () => [])
  for (const key of [...blocks.keys()].sort((x, y) => x - y)) nbr[key % n].push(Math.floor(key / n))
  const R = nbr.map((ms, i) => { const r = new Float64Array(ms.length * v * v); ms.forEach((m, k) => r.set(blocks.get(m * n + i), k * v * v)); return r })
  const D = Math.max(...nbr.map((x) => x.length))
  return { ...d, n, v, entries: { I, J, A, C: Cc, w }, B: Float64Array.from(B), nbr, R, D }
}

function sudokuEnergy(m, y) {
  const { I, J, A, C, w } = m.entries
  let E = 0
  for (let e = 0; e < w.length; e++) if (y[I[e]] === A[e] && y[J[e]] === C[e]) E += w[e]
  for (let i = 0; i < m.n; i++) E += m.B[i * m.v + y[i]]
  return E
}

function sudokuSolve(m, item, opt) {
  const { n, v, nbr, R, B } = m
  const s = m.search
  const C = opt.chains ?? s.chains
  const rng = makeRng(opt.seed)
  const sol = Array.from(item.solution, (ch) => +ch - 1)
  const free = Array.from(item.puzzle, (ch) => ch === '0')
  const freeList = free.flatMap((f, i) => (f ? [i] : []))
  const thr = s.theta + s.ebar
  const stopAt = s.tau + s.tol
  const y = new Uint8Array(C * n)
  const G = new Float64Array(C * n * v)
  const flag = new Uint8Array(C * n)
  const E = new Float64Array(C)
  for (let c = 0; c < C; c++) for (let i = 0; i < n; i++) y[c * n + i] = free[i] ? Math.floor(rng() * v) : sol[i]
  // exact fields, energies and focus flags of every chain (Search._refresh)
  const refresh = () => {
    G.fill(0)
    for (let c = 0; c < C; c++) {
      const yc = c * n
      for (let i = 0; i < n; i++) {
        const r = R[i], ms = nbr[i], yi = y[yc + i]
        for (let k = 0; k < ms.length; k++) { const g = (yc + ms[k]) * v, o = k * v * v + yi; for (let a = 0; a < v; a++) G[g + a] += r[o + a * v] }
      }
      let e = 0
      for (let i = 0; i < n; i++) {
        const own = G[(yc + i) * v + y[yc + i]] + B[i * v + y[yc + i]]
        e += 0.5 * G[(yc + i) * v + y[yc + i]] + B[i * v + y[yc + i]]
        flag[yc + i] = free[i] && own > thr ? 1 : 0
      }
      E[c] = e
    }
  }
  refresh()
  const rec = new Recorder(C, n, opt.maxFrames ?? 240, opt.maxPoints ?? 1200)
  const budget = Math.min(opt.budget ?? s.cap_moves, s.cap_moves)
  let t = 0, winner = -1, T = s.T_hi
  rec.frame(0, y); rec.point(0, E)
  const L = new Float64Array(v)
  const t0 = Date.now()
  while (winner < 0 && t < budget) {
    if (t % s.check === 0) T = s.T_hi * Math.pow(s.T_lo / s.T_hi, (t % s.period) / s.period) // one value per check
    for (let c = 0; c < C; c++) {
      const yc = c * n
      // the cell: a random free cell whose flag is set, else a random free cell
      let nf = 0
      for (let i = 0; i < n; i++) nf += flag[yc + i]
      let cell
      if (nf > 0) {
        let r = Math.floor(rng() * nf)
        for (cell = 0; cell < n; cell++) if (flag[yc + cell] && r-- === 0) break
      } else cell = freeList[Math.floor(rng() * freeList.length)]
      const gi = (yc + cell) * v
      for (let a = 0; a < v; a++) L[a] = G[gi + a] + B[cell * v + a]
      const old = y[yc + cell]
      const nw = heatBath(L, 0, v, T, rng())
      if (nw !== old) {
        const r = R[cell], ms = nbr[cell]
        for (let k = 0; k < ms.length; k++) {
          const mm = ms[k], g = (yc + mm) * v, o = k * v * v
          for (let a = 0; a < v; a++) G[g + a] += r[o + a * v + nw] - r[o + a * v + old]
          const ym = y[yc + mm]
          flag[yc + mm] = free[mm] && G[g + ym] + B[mm * v + ym] > thr ? 1 : 0
        }
        E[c] += L[nw] - L[old]
        y[yc + cell] = nw
      }
      flag[yc + cell] = L[nw] > thr ? 1 : 0
    }
    t++
    for (let c = 0; c < C; c++) if (E[c] <= stopAt) { winner = c; break } // the first chain to pass; ties: the lowest index
    if (t % s.refresh === 0) refresh() // as Python: removes the drift of the incremental fields every 4,096 moves
    rec.frame(t, y); rec.point(t, E)
    if (opt.onProgress && (t & 16383) === 0) opt.onProgress(t)
  }
  rec.last(t, y, E)
  const show = winner >= 0 ? winner : E.indexOf(Math.min(...E))
  const board = Array.from(y.subarray(show * n, show * n + n))
  return rec.result({ moves: t, stopped: winner >= 0, winner: show, energy: E[show], board, ms: Date.now() - t0,
    solved: board.every((d, i) => d === sol[i]), stopLine: stopAt })
}

// ======================================================================================== Maze-Unique
// A cell is off (0) or on (1). The field (current) of cell i: g[i, a] = sum_d sum_c Wk[a, c, d] s_(i+d)[c] - b[a] at an
// open cell, with s the one-hot state (walls off; S and G on; zero beyond the grid). The kernel Wk holds T_d at offset d
// and T_d^T at -d (pairenergy.cram_maze.CRAMMazeFreeEnergy.kernel). E = 1/2 sum_i s_i . (Wk * s)_i - sum_(i open) s_i . b.
const WALL = 0, OPEN = 1
function buildMaze(d) {
  const T = decode(d.model.T), b = decode(d.model.b)
  const w = d.model.window, k = 2 * w + 1
  const Wk = new Float64Array(2 * 2 * k * k) // Wk[((a * 2 + c) * k + dr + w) * k + dc + w]
  d.model.offsets.forEach(([dr, dc], t) => {
    for (let a = 0; a < 2; a++) for (let c = 0; c < 2; c++) {
      Wk[((a * 2 + c) * k + w + dr) * k + w + dc] = T[t * 4 + a * 2 + c]
      Wk[((a * 2 + c) * k + w - dr) * k + w - dc] = T[t * 4 + c * 2 + a]
    }
  })
  return { ...d, side: d.model.side, w, k, Wk, b: Float64Array.from(b) }
}

// the state of every cell: the board at open cells, the givens elsewhere (walls off, S and G on)
function mazeState(item, board) {
  return Array.from(item.tokens, (ch, i) => (+ch === OPEN ? board[i] : +ch === WALL ? 0 : 1))
}

function mazeFields(m, item, s) {
  const { side, w, k, Wk, b } = m
  const g = new Float64Array(side * side * 2)
  for (let r = 0; r < side; r++) for (let c = 0; c < side; c++) {
    const i = r * side + c
    for (let a = 0; a < 2; a++) {
      let x = +item.tokens[i] === OPEN ? -b[a] : 0
      for (let dr = -w; dr <= w; dr++) for (let dc = -w; dc <= w; dc++) {
        const rr = r + dr, cc = c + dc
        if (rr < 0 || cc < 0 || rr >= side || cc >= side) continue
        x += Wk[((a * 2 + s[rr * side + cc]) * k + dr + w) * k + dc + w]
      }
      g[i * 2 + a] = x
    }
  }
  return g
}

function mazeEnergy(m, item, board) {
  const s = mazeState(item, board)
  const g0 = mazeFields(m, item, s)
  let E = 0
  for (let i = 0; i < s.length; i++) {
    const bias = +item.tokens[i] === OPEN ? m.b[s[i]] : 0
    E += 0.5 * (g0[i * 2 + s[i]] + bias) - bias // g includes -b: pair half is (g + b) / 2
  }
  return E
}

function mazeSolve(m, item, opt) {
  const { side, w, k, Wk } = m
  const N = side * side
  const rng = makeRng(opt.seed)
  const free = Array.from(item.tokens, (ch) => +ch === OPEN)
  const target = Array.from(item.path, Number)
  const s = mazeState(item, Array(N).fill(1)) // every open cell on
  const g = mazeFields(m, item, s)
  let E = mazeEnergy(m, item, s)
  const rec = new Recorder(1, N, opt.maxFrames ?? 240, opt.maxPoints ?? 1200)
  const budget = Math.min(opt.budget ?? m.search.cap_moves, m.search.cap_moves)
  const board = Uint8Array.from(s)
  const Ev = [E]
  rec.frame(0, board); rec.point(0, Ev)
  const bad = new Int32Array(N)
  let t = 0, stopped = false
  const t0 = Date.now()
  for (;;) {
    // the free cells whose state is not the lower-field one (theta 0): disagreement > 0
    let nb = 0
    for (let i = 0; i < N; i++) if (free[i] && g[i * 2 + s[i]] - Math.min(g[i * 2], g[i * 2 + 1]) > 0) bad[nb++] = i
    if (nb === 0) { stopped = true; break }
    if (t >= budget) break
    const cell = bad[Math.floor(rng() * nb)]
    const nw = g[cell * 2 + 1] < g[cell * 2] ? 1 : 0 // T = 0: the lowest (argmin takes the first on a tie)
    const old = s[cell]
    t++
    if (nw !== old) {
      E += g[cell * 2 + nw] - g[cell * 2 + old]
      // the field of cell q - d changes by Wk[:, :, d] (s_new - s_old)
      const r = Math.floor(cell / side), c = cell % side
      for (let dr = -w; dr <= w; dr++) for (let dc = -w; dc <= w; dc++) {
        const rr = r - dr, cc = c - dc
        if (rr < 0 || cc < 0 || rr >= side || cc >= side || (dr === 0 && dc === 0)) continue
        const q = rr * side + cc
        for (let a = 0; a < 2; a++) g[q * 2 + a] += Wk[((a * 2 + nw) * k + dr + w) * k + dc + w] - Wk[((a * 2 + old) * k + dr + w) * k + dc + w]
      }
      s[cell] = nw
      board[cell] = nw
    }
    Ev[0] = E
    rec.frame(t, board); rec.point(t, Ev)
  }
  rec.last(t, board, Ev)
  const out = Array.from(board)
  return rec.result({ moves: t, stopped, winner: 0, energy: E, board: out, ms: Date.now() - t0,
    solved: out.every((x, i) => !free[i] || x === target[i]), stopLine: null })
}

// ======================================================================================== N-Queens
// x_i = 1 for a queen. E(x) = sum_(i<j) J[d(i, j)] x_i x_j + h sum_i x_i. The field of cell i: g[i, 0] = 0,
// g[i, 1] = h + sum_(j != i) J[d(i, j)] x_j.
function buildQueens(d) {
  const n = d.model.n, cells = n * n
  const J = decode(d.model.J), h = decode(d.model.h)[0]
  const index = new Map(d.model.offsets.map(([dr, dc], t) => [dr * 100 + dc, t]))
  const Jm = new Float64Array(cells * cells)
  for (let i = 0; i < cells; i++) for (let j = i + 1; j < cells; j++) {
    const t = index.get((Math.floor(j / n) - Math.floor(i / n)) * 100 + (j % n) - (i % n))
    Jm[i * cells + j] = Jm[j * cells + i] = J[t]
  }
  return { ...d, n, cells, Jm, h }
}

function queensEnergy(m, x) {
  let E = 0
  for (let i = 0; i < m.cells; i++) {
    if (!x[i]) continue
    E += m.h
    for (let j = i + 1; j < m.cells; j++) if (x[j]) E += m.Jm[i * m.cells + j]
  }
  return E
}

function queensSolve(m, item, opt) {
  const { cells, Jm, h } = m
  const s = m.search
  const C = opt.chains ?? 4
  const rng = makeRng(opt.seed)
  const given = Array.from(item.givens, Number)
  const free = given.map((q) => !q)
  const delta = s.delta - s.margin
  const x = new Uint8Array(C * cells)
  const g1 = new Float64Array(C * cells) // g[i, 1]; g[i, 0] = 0
  const E = new Float64Array(C)
  const done = new Int32Array(C).fill(-1)
  for (let c = 0; c < C; c++) {
    for (let i = 0; i < cells; i++) x[c * cells + i] = given[i]
    for (let i = 0; i < cells; i++) { let f = h; for (let j = 0; j < cells; j++) if (x[c * cells + j]) f += Jm[i * cells + j]; g1[c * cells + i] = f }
    E[c] = queensEnergy(m, given)
  }
  // stop='local': every free cell holds the lower-field state by at least delta - margin
  const passes = (c) => {
    for (let i = 0; i < cells; i++) {
      if (!free[i]) continue
      const f = g1[c * cells + i], own = x[c * cells + i] ? f : 0, other = x[c * cells + i] ? 0 : f
      if (!(other - own >= delta)) return false
    }
    return true
  }
  for (let c = 0; c < C; c++) if (passes(c)) done[c] = 0
  const rec = new Recorder(C, cells, opt.maxFrames ?? 240, opt.maxPoints ?? 1200)
  const budget = Math.min(opt.budget ?? s.cap_moves, s.cap_moves)
  rec.frame(0, x); rec.point(0, E)
  const pool = new Int32Array(cells)
  const L = new Float64Array(2)
  let t = 0
  const t0 = Date.now()
  const first = () => { let b = -1; for (let c = 0; c < C; c++) if (done[c] >= 0 && (b < 0 || done[c] < done[b])) b = c; return b }
  while (first() < 0 && t < budget) {
    t++
    for (let c = 0; c < C; c++) {
      if (done[c] >= 0) continue
      const o = c * cells
      // the cell: a free cell whose state has the higher field (flipping it lowers E), else any free cell
      let np = 0
      for (let i = 0; i < cells; i++) if (free[i] && (x[o + i] ? g1[o + i] > 0 : 0 > g1[o + i])) pool[np++] = i
      if (np === 0) for (let i = 0; i < cells; i++) if (free[i]) pool[np++] = i
      const cell = pool[Math.floor(rng() * np)]
      L[0] = 0; L[1] = g1[o + cell]
      const nw = heatBath(L, 0, 2, s.T, rng())
      const old = x[o + cell]
      if (nw !== old) {
        E[c] += L[nw] - L[old]
        const dx = nw - old
        for (let i = 0; i < cells; i++) g1[o + i] += Jm[i * cells + cell] * dx
        x[o + cell] = nw
      }
      if (passes(c)) done[c] = t
    }
    rec.frame(t, x); rec.point(t, E)
  }
  rec.last(t, x, E)
  const win = first()
  const show = win >= 0 ? win : E.indexOf(Math.min(...E))
  const board = Array.from(x.subarray(show * cells, show * cells + cells))
  return rec.result({ moves: t, stopped: win >= 0, winner: show, energy: E[show], board, ms: Date.now() - t0,
    solved: queensValid(m.n, board) && board.every((q, i) => q >= given[i]), stopLine: null })
}

// The rules, for display and checks only (the search never reads them): queens on a shared row, column or diagonal
export function queensAttacked(n, x) {
  const hit = new Uint8Array(n * n)
  for (let i = 0; i < n * n; i++) for (let j = i + 1; j < n * n; j++) {
    if (!x[i] || !x[j]) continue
    const [ri, ci, rj, cj] = [Math.floor(i / n), i % n, Math.floor(j / n), j % n]
    if (ri === rj || ci === cj || ri - ci === rj - cj || ri + ci === rj + cj) hit[i] = hit[j] = 1
  }
  return hit
}
export function queensValid(n, x) {
  return x.reduce((a, q) => a + q, 0) === n && !queensAttacked(n, x).some(Boolean)
}

// ======================================================================================== graph colouring
// E(y) = sum_i B_i[y_i] + sum_(p = (i<j)) K_p[y_i, y_j], K_p = W0_p + sum_t a_t D_(p, t) for the graph's edge indicators a.
function buildColoring(d) {
  const D = new Float64Array(d.model.D_shape.reduce((x, y) => x * y, 1)) // stored sparse: flat index and value
  const [idx, val] = [decode(d.model.D_index), decode(d.model.D_value)]
  idx.forEach((k, e) => { D[k] = val[e] })
  return { ...d, n: d.model.n, V: d.model.colors, W0: decode(d.model.W0), D, B: decode(d.model.B),
    tpair: decode(d.model.tpair), tvert: decode(d.model.tvert) }
}
export function pairsOf(n) {
  const P = []
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) P.push([i, j])
  return P
}
// the cost table of every vertex pair of one graph, and S[i, j] (n x n x V x V) with S[j, i] = K_p^T
function coloringTables(m, item) {
  const { n, V, W0, D } = m
  const P = pairsOf(n), np = P.length, a = Array.from(item.edges, Number)
  const K = new Float64Array(np * V * V)
  for (let p = 0; p < np; p++) for (let e = 0; e < V * V; e++) {
    let x = W0[p * V * V + e]
    for (let t = 0; t < np; t++) if (a[t]) x += D[(p * np + t) * V * V + e]
    K[p * V * V + e] = x
  }
  const S = new Float64Array(n * n * V * V)
  P.forEach(([i, j], p) => {
    for (let c = 0; c < V; c++) for (let dd = 0; dd < V; dd++) {
      S[((i * n + j) * V + c) * V + dd] = K[p * V * V + c * V + dd]
      S[((j * n + i) * V + dd) * V + c] = K[p * V * V + c * V + dd]
    }
  })
  return { P, a, K, S }
}

function coloringEnergy(m, item, y, tables = coloringTables(m, item)) {
  const { V, B } = m
  let E = 0
  for (let i = 0; i < m.n; i++) E += B[i * V + y[i]]
  tables.P.forEach(([i, j], p) => { E += tables.K[p * V * V + y[i] * V + y[j]] })
  return E
}

function coloringSolve(m, item, opt) {
  const { n, V, B, tpair, tvert } = m
  const s = m.search
  const C = opt.chains ?? 4
  const rng = makeRng(opt.seed)
  const tb = coloringTables(m, item)
  const { P, a, K, S } = tb
  const y = new Uint8Array(C * n)
  const g = new Float64Array(C * n * V)
  const E = new Float64Array(C)
  const done = new Int32Array(C).fill(-1)
  for (let c = 0; c < C * n; c++) y[c] = Math.floor(rng() * V)
  for (let c = 0; c < C; c++) {
    for (let i = 0; i < n; i++) for (let k = 0; k < V; k++) {
      let f = B[i * V + k]
      for (let j = 0; j < n; j++) f += S[((i * n + j) * V + k) * V + y[c * n + j]]
      g[(c * n + i) * V + k] = f
    }
    E[c] = coloringEnergy(m, item, y.subarray(c * n, c * n + n), tb)
  }
  // stop='terms': every pair term and every input cost at most its fitted threshold
  const passes = (c) => {
    const yc = y.subarray(c * n, c * n + n)
    for (let p = 0; p < P.length; p++) if (!(K[p * V * V + yc[P[p][0]] * V + yc[P[p][1]]] <= tpair[p * 2 + a[p]] + s.pair_tol)) return false
    for (let i = 0; i < n; i++) if (!(B[i * V + yc[i]] <= tvert[i] + s.vertex_tol)) return false
    return true
  }
  for (let c = 0; c < C; c++) if (passes(c)) done[c] = 0
  const rec = new Recorder(C, n, opt.maxFrames ?? 240, opt.maxPoints ?? 1200)
  const budget = Math.min(opt.budget ?? s.cap_moves, s.cap_moves)
  rec.frame(0, y); rec.point(0, E)
  const hot = new Int32Array(n)
  const L = new Float64Array(V)
  let t = 0
  const t0 = Date.now()
  const first = () => { let b = -1; for (let c = 0; c < C; c++) if (done[c] >= 0 && (b < 0 || done[c] < done[b])) b = c; return b }
  while (first() < 0 && t < budget) {
    t++
    for (let c = 0; c < C; c++) {
      if (done[c] >= 0) continue
      const o = c * n
      // the vertex: a random one whose own local energy is above ebar + theta hbar, else any vertex
      let nh = 0
      for (let i = 0; i < n; i++) if (g[(o + i) * V + y[o + i]] > s.focus_at) hot[nh++] = i
      const v = nh > 0 ? hot[Math.floor(rng() * nh)] : Math.floor(rng() * n)
      for (let k = 0; k < V; k++) L[k] = g[(o + v) * V + k]
      const nw = heatBath(L, 0, V, s.T, rng())
      const old = y[o + v]
      if (nw !== old) {
        E[c] += L[nw] - L[old]
        for (let i = 0; i < n; i++) for (let k = 0; k < V; k++) g[(o + i) * V + k] += S[((i * n + v) * V + k) * V + nw] - S[((i * n + v) * V + k) * V + old]
        y[o + v] = nw
      }
      if (passes(c)) done[c] = t
    }
    rec.frame(t, y); rec.point(t, E)
  }
  rec.last(t, y, E)
  const win = first()
  const show = win >= 0 ? win : E.indexOf(Math.min(...E))
  const board = Array.from(y.subarray(show * n, show * n + n))
  return rec.result({ moves: t, stopped: win >= 0, winner: show, energy: E[show], board, ms: Date.now() - t0,
    solved: coloringConflicts(n, item.edges, board).every((x) => !x), stopLine: null })
}

// The rule, for display and checks only: an edge whose two vertices have the same colour
export function coloringConflicts(n, edges, y) {
  return pairsOf(n).map(([i, j], p) => edges[p] === '1' && y[i] === y[j])
}

// ======================================================================================== Maze-Hard (CRAM+z)
// pairenergy/cram_maze_hard_graph.py GraphLatentEnergyMU (recipe CHE8-mu) and cram_he_run.evaluate:
//   1. The hidden layer settles: one linear neuron z_i per open cell, energy (4 + m)/2 sum z_i^2 - sum_(i~j) z_i z_j - z_G.
//      Its Jacobi update, in psi = -log z (z spans thousands of nats): psi_i <- log(4 + m) - log(sum_(j~i) e^(-psi_j) +
//      [i = G]), from psi = +inf (z = 0), checked every 8 steps, until no psi changes by more than 1e-6 (1 + |psi|).
//   2. Attention a[k][i] = softmax_k(beta_k - psi_(i + d_k)) over the window aoffs (self first), keys with z = 0 left out.
//   3. The answers p_i in [0, 1] (walls 0, S and G 1, clamped) follow the damped descent of their logits u from u = 3:
//      u <- u + eta (field(sigmoid(u)) - u), field = -dE/dp of E = Maze-Unique energy - sum_i sum_k kappa_k a_ik p_i p_(i+d_k)
//      (+ the entropy, whose gradient is the -u). Every 16 steps the rounded board (u > 0) is tested: it stops when no
//      single flip lowers E (flip_delta >= -1e-6). Deterministic: no random numbers.
function buildMazeHard(d) {
  const M = d.model
  const T = decode(M.T), mu = decode(M.mu)[0]
  const Wk = new Float64Array(2 * 2 * 9) // the Maze-Unique kernel, window 1: Wk[((a * 2 + c) * 3 + dr + 1) * 3 + dc + 1]
  M.mu_offsets.forEach(([dr, dc], t) => {
    for (let a = 0; a < 2; a++) for (let c = 0; c < 2; c++) {
      Wk[((a * 2 + c) * 3 + 1 + dr) * 3 + 1 + dc] = T[t * 4 + a * 2 + c]
      Wk[((a * 2 + c) * 3 + 1 - dr) * 3 + 1 - dc] = T[t * 4 + c * 2 + a]
    }
  })
  const la = mu + Math.log1p(4 * Math.exp(-mu)) // log(4 + e^mu), as logaddexp(log 4, mu)
  return { ...d, side: M.side, Wk, b: decode(M.b), beta: decode(M.beta), kappa: decode(M.kappa), la, big: M.big, aoffs: M.aoffs, zoffs: M.zoffs }
}

// psi* of the hidden layer; onStep(t, psi) sees each state. Returns { psi, steps }
export function mazeHardSettle(m, item, onStep) {
  const side = m.side, N = side * side, s = m.search
  const tok = Array.from(item.tokens, Number)
  let psi = new Float64Array(N).fill(Infinity), nw = new Float64Array(N)
  let steps = s.settle_max
  const terms = new Float64Array(5)
  for (let t = 1; t <= s.settle_max; t++) {
    for (let i = 0; i < N; i++) {
      if (tok[i] === 0) { nw[i] = Infinity; continue }
      const r = Math.floor(i / side), c = i % side
      let k = 0
      for (const [dr, dc] of m.zoffs) {
        const rr = r + dr, cc = c + dc
        terms[k++] = rr < 0 || cc < 0 || rr >= side || cc >= side || tok[rr * side + cc] === 0 ? -Infinity : -psi[rr * side + cc]
      }
      terms[k++] = tok[i] === 3 ? 0 : -Infinity
      let hi = -Infinity
      for (let j = 0; j < k; j++) if (terms[j] > hi) hi = terms[j]
      if (hi === -Infinity) { nw[i] = Infinity; continue }
      let z = 0
      for (let j = 0; j < k; j++) z += Math.exp(terms[j] - hi)
      nw[i] = m.la - (hi + Math.log(z))
    }
    // the stop test's residual: open cells whose psi still changes by more than tol (1 + |psi|) (checked every 8 steps)
    let moving = 0
    for (let i = 0; i < N; i++) if (tok[i] !== 0 && !(nw[i] === psi[i] || Math.abs(nw[i] - psi[i]) <= s.settle_tol * (1 + Math.abs(nw[i])))) moving++
    if (onStep) onStep(t, nw, moving)
    if (t % s.settle_check === 0 && moving === 0) { steps = t; [psi, nw] = [nw, psi]; break }
    [psi, nw] = [nw, psi]
  }
  return { psi, steps }
}

// E_z at psi: (4 + m)/2 sum_i z_i^2 - sum_(i~j) z_i z_j - z_G, z = e^(-psi), the energy whose Jacobi descent the settle is
// (it decreases at every step; after the first step its changes are below 1e-16 of its value, since z falls by about
// 1 / (4 + m) ~ 3e-9 per step away from G)
export function mazeHardHiddenEnergy(m, item, psi) {
  const side = m.side, N = side * side, A = Math.exp(m.la)
  let E = 0
  for (let i = 0; i < N; i++) {
    const z = Math.exp(-psi[i])
    if (!z) continue
    E += 0.5 * A * z * z - (item.tokens[i] === '3' ? z : 0)
    const r = Math.floor(i / side), c = i % side
    if (r + 1 < side) E -= z * Math.exp(-psi[i + side])
    if (c + 1 < side) E -= z * Math.exp(-psi[i + 1])
  }
  return E
}

// a[k * N + i]: the attention of cell i over the window (GraphLatentEnergy.att_scores and couplings)
export function mazeHardAttention(m, psi) {
  const side = m.side, N = side * side, K = m.aoffs.length
  const a = new Float64Array(K * N), sc = new Float64Array(K)
  for (let i = 0; i < N; i++) {
    const r = Math.floor(i / side), c = i % side
    let any = false
    const ok = m.aoffs.map(([dr, dc]) => r + dr >= 0 && c + dc >= 0 && r + dr < side && c + dc < side)
    const nb = m.aoffs.map(([dr, dc], k) => (ok[k] ? psi[(r + dr) * side + c + dc] : Infinity))
    for (let k = 0; k < K; k++) if (ok[k] && Number.isFinite(nb[k])) any = true
    let hi = -Infinity
    for (let k = 0; k < K; k++) {
      const lat = !any ? 0 : ok[k] && Number.isFinite(nb[k]) ? -nb[k] : -Infinity
      sc[k] = ok[k] ? m.beta[k] + lat : -Infinity
      if (sc[k] > hi) hi = sc[k]
    }
    let z = 0
    for (let k = 0; k < K; k++) z += sc[k] === -Infinity ? 0 : Math.exp(sc[k] - hi)
    for (let k = 0; k < K; k++) a[k * N + i] = sc[k] === -Infinity ? 0 : Math.exp(sc[k] - hi) / z
  }
  return a
}

// the parts of the answer energy at nu (clamped): out, in, self (maze_h3.H3Energy.support) and g1 - g0 (Maze-Unique current)
function mazeHardParts(m, tok, nu, a) {
  const side = m.side, N = side * side, K = m.aoffs.length, Wk = m.Wk
  const nc = new Float64Array(N)
  for (let i = 0; i < N; i++) nc[i] = tok[i] === 1 ? nu[i] : tok[i] >= 2 ? 1 : 0
  const out = new Float64Array(N), inn = new Float64Array(N), sf = new Float64Array(N), dg = new Float64Array(N), pair = new Float64Array(N)
  for (let i = 0; i < N; i++) {
    const r = Math.floor(i / side), c = i % side
    sf[i] = m.kappa[0] * a[i]
    for (let k = 1; k < K; k++) {
      const [dr, dc] = m.aoffs[k]
      let rr = r + dr, cc = c + dc
      if (rr >= 0 && cc >= 0 && rr < side && cc < side) out[i] += m.kappa[k] * a[k * N + i] * nc[rr * side + cc]
      rr = r - dr; cc = c - dc
      if (rr >= 0 && cc >= 0 && rr < side && cc < side) { const j = rr * side + cc; inn[i] += m.kappa[k] * a[k * N + j] * nc[j] }
    }
    // conv of s = (1 - nc, nc) with Wk at i, for both states a
    let g0 = 0, g1 = 0
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const rr = r + dr, cc = c + dc
      if (rr < 0 || cc < 0 || rr >= side || cc >= side) continue
      const p = nc[rr * side + cc], q = ((dr + 1) * 3 + dc + 1)
      g0 += Wk[(0 * 3) * 3 + q] * (1 - p) + Wk[(1 * 3) * 3 + q] * p
      g1 += Wk[(2 * 3) * 3 + q] * (1 - p) + Wk[(3 * 3) * 3 + q] * p
    }
    pair[i] = 0.5 * ((1 - nc[i]) * g0 + nc[i] * g1)
    const free = tok[i] === 1
    dg[i] = g1 - g0 - (free ? m.b[1] - m.b[0] : 0)
  }
  return { nc, out, inn, sf, dg, pair }
}
function mazeHardField(m, tok, nu, a) {
  const P = mazeHardParts(m, tok, nu, a)
  return P.nc.map((x, i) => (tok[i] === 1 ? P.out[i] + P.inn[i] + 2 * P.sf[i] * x - P.dg[i] : tok[i] >= 2 ? m.big : -m.big))
}
function mazeHardFlipOk(m, tok, h, a, tol) {
  const P = mazeHardParts(m, tok, h, a)
  for (let i = 0; i < h.length; i++) {
    if (tok[i] !== 1) continue
    const dl = 1 - 2 * P.nc[i]
    if (-dl * (P.out[i] + P.inn[i] + P.sf[i]) + dl * P.dg[i] < -tol) return false
  }
  return true
}
// E(nu) with the entropy of the free cells (GraphLatentEnergyMU.energy)
export function mazeHardEnergy(m, item, nu, a) {
  const tok = Array.from(item.tokens, Number)
  const P = mazeHardParts(m, tok, nu, a)
  const eps = 1e-12
  let E = 0
  for (let i = 0; i < tok.length; i++) {
    const x = P.nc[i], free = tok[i] === 1
    if (free) E += x * Math.log(x + eps) + (1 - x) * Math.log(1 - x + eps) - ((1 - x) * m.b[0] + x * m.b[1])
    E += -x * P.out[i] - P.sf[i] * x * x + P.pair[i]
  }
  return E
}

function mazeHardSolve(m, item, opt) {
  const side = m.side, N = side * side, s = m.search
  const tok = Array.from(item.tokens, Number)
  const target = Array.from(item.path, Number)
  const t0 = Date.now()
  // 1. the hidden layer, every state kept (about 130 steps)
  const settleFrames = [], moving = [], Ez = []
  const { psi, steps: settleSteps } = mazeHardSettle(m, item, (t, p, k) => { settleFrames.push({ t, psi: Float64Array.from(p) }); moving.push(k); Ez.push(mazeHardHiddenEnergy(m, item, p)) })
  // the residual plotted for phase 1: per step, the open cells not yet at their fixed point (|psi_t - psi*| >
  // tol (1 + |psi*|), or not yet reached where psi* is finite); it falls to 0 as the layer settles
  const away = settleFrames.map((f) => {
    let k = 0
    for (let i = 0; i < N; i++) {
      if (tok[i] === 0 || !Number.isFinite(psi[i])) continue
      if (!(Math.abs(f.psi[i] - psi[i]) <= s.settle_tol * (1 + Math.abs(psi[i])))) k++
    }
    return k
  })
  const a = mazeHardAttention(m, psi)
  // 2. the answers
  const u = new Float64Array(N).fill(s.margin)
  const nu = new Float64Array(N)
  const sig = () => { for (let i = 0; i < N; i++) nu[i] = 1 / (1 + Math.exp(-u[i])); return nu }
  const rec = new Recorder(1, N, opt.maxFrames ?? 240, opt.maxPoints ?? 1200)
  const board = new Uint8Array(N)
  const round = () => { for (let i = 0; i < N; i++) board[i] = u[i] > 0 ? 1 : 0; return board }
  const E = [mazeHardEnergy(m, item, sig(), a)]
  rec.frame(0, round()); rec.point(0, E)
  let used = s.steps, stopped = false
  for (let t = 1; t <= s.steps; t++) {
    const f = mazeHardField(m, tok, sig(), a)
    for (let i = 0; i < N; i++) u[i] += s.eta * (f[i] - u[i])
    E[0] = mazeHardEnergy(m, item, sig(), a)
    rec.frame(t, round()); rec.point(t, E)
    if (t % s.certify_every === 0 && mazeHardFlipOk(m, tok, round(), a, s.certify_tol)) { used = t; stopped = true; break }
  }
  rec.last(used, round(), E)
  const out = Array.from(board), energy = E[0]
  // for display only: the same descent run on past the stop, to show that the state stays at its fixed point
  // (the energy of each further step; the result above is the state at the stop)
  const tail = []
  for (let t = 0; t < Math.ceil(used * (opt.tail ?? 0.3)); t++) {
    const f = mazeHardField(m, tok, sig(), a)
    for (let i = 0; i < N; i++) u[i] += s.eta * (f[i] - u[i])
    tail.push(mazeHardEnergy(m, item, sig(), a))
  }
  return rec.result({ moves: used, stopped, winner: 0, energy, board: out, ms: Date.now() - t0, stopLine: null, tail: Float64Array.from(tail),
    solved: stopped && out.every((x, i) => x === target[i]), settle: { steps: settleSteps, frames: settleFrames, psi: Float32Array.from(psi), moving, away, Ez, open: tok.filter((x) => x !== 0).length } })
}

// ======================================================================================== by task
const KINDS = {
  sudoku: { build: buildSudoku, energy: (m, item, b) => sudokuEnergy(m, b), solve: sudokuSolve },
  maze: { build: buildMaze, energy: mazeEnergy, solve: mazeSolve },
  nqueens: { build: buildQueens, energy: (m, item, b) => queensEnergy(m, b), solve: queensSolve },
  coloring: { build: buildColoring, energy: coloringEnergy, solve: coloringSolve },
  // a Maze-Hard board is the answers p (900 values in [0, 1]); its energy reads the settled hidden layer
  'maze-hard': { build: buildMazeHard, energy: (m, item, p) => mazeHardEnergy(m, item, p, mazeHardAttention(m, mazeHardSettle(m, item).psi)), solve: mazeHardSolve },
}
export function build(data) { return { ...KINDS[data.task].build(data), task: data.task } }
// The energy of a whole board (no incremental bookkeeping): Sudoku digits 0-8 for all 81 cells; Maze 0/1 for all
// 900 cells (clamped cells are taken from the maze); N-Queens 0/1 for 64 cells; colouring 0-2 for each vertex
export function energy(model, item, board) { return KINDS[model.task].energy(model, item, board) }
// A search: { seed, chains, budget (moves), maxFrames, maxPoints, onProgress(t) } -> the trajectory (see Recorder)
export function solve(model, item, opt) { return KINDS[model.task].solve(model, item, opt) }
