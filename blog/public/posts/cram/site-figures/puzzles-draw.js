// Drawing shared by the CRAM post's puzzle figures (puzzles-figure.js, maze-hard-figure.js): the page's colours and
// font, canvas helpers, the drawings of the four kinds of puzzle and of a maze, and the energy plot. No state; DOM only
// through the canvases and elements passed in. Loaded with the figures' version query.

export const fmt = (x) => Math.round(x).toLocaleString('en-US')
export const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches
export const phone = () => matchMedia('(width <= 640px)').matches
export function hex(v) {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(v.trim())
  if (!m) return null
  const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1]
  return [0, 2, 4].map((k) => parseInt(h.slice(k, k + 2), 16))
}
export const rgba = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`
// The page's colours and figure font at `el` (the site's variables and those of puzzles-figure.css)
export function readColours(el) {
  const cs = getComputedStyle(el)
  const get = (name, fallback) => hex(cs.getPropertyValue(name)) ?? fallback
  return {
    ink: get('--ink', [17, 17, 17]), muted: get('--muted', [110, 103, 93]), line: get('--line', [231, 223, 210]), axis: get('--axis', [217, 207, 191]),
    paper: [255, 255, 255], secondary: get('--text-secondary', [72, 67, 60]),
    green: get('--pz-green', [60, 154, 95]), blue: get('--pz-blue', [47, 111, 176]), orange: get('--pz-orange', [232, 135, 58]), square: get('--pz-square', [241, 236, 228]),
    vertex: [get('--pz-c1', [106, 88, 176]), get('--pz-c2', [233, 196, 90]), get('--pz-c3', [217, 143, 180])], field: get('--pz-field', [106, 88, 176]),
    font: cs.getPropertyValue('--fig-sans').trim() || '"Google Sans Flex", system-ui, sans-serif',
  }
}

// A canvas sized to its box at the device's pixel ratio; returns its context in CSS pixels, and its width and height
export function fit(canvas) {
  const r = canvas.getBoundingClientRect()
  const dpr = Math.min(window.devicePixelRatio || 1, 3)
  const [w, h] = [Math.max(1, Math.round(r.width)), Math.max(1, Math.round(r.height))]
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr) }
  const ctx = canvas.getContext('2d')
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, w, h)
  return { ctx, w, h }
}
export function text(ctx, C, s, x, y, colour, size, align = 'left', weight = 400, base = 'middle') {
  ctx.font = `${weight} ${size}px ${C.font}`
  ctx.fillStyle = colour
  ctx.textAlign = align
  ctx.textBaseline = base
  ctx.fillText(s, x, y)
}

// ================================================================================== the four drawings
// Each draws `item` (a pool puzzle) with `board` (the shown chain's cell states, or null: the unsolved puzzle) in a
// square of side s. `solved`: the search stopped at an answer.
export function drawSudoku(ctx, C, s, item, board, solved) {
  const q = s / 9
  ctx.fillStyle = rgba(C.paper); ctx.fillRect(0, 0, s, s)
  for (let i = 0; i < 81; i++) {
    const clue = item.puzzle[i] !== '0'
    const right = +item.solution[i]
    const d = clue ? right : board ? board[i] + 1 : 0
    if (!d) continue
    const [x, y] = [(i % 9) * q, Math.floor(i / 9) * q]
    let colour = C.ink
    if (!clue) {
      colour = d === right ? C.green : C.blue
      ctx.fillStyle = rgba(colour, d === right ? 0.16 : 0.1); ctx.fillRect(x, y, q, q)
    }
    text(ctx, C, String(d), x + q / 2, y + q / 2 + 0.5, rgba(colour), Math.max(5, q * 0.6), 'center', clue ? 700 : 600)
  }
  ctx.lineWidth = 1; ctx.strokeStyle = rgba(C.line); ctx.beginPath()
  for (let k = 1; k < 9; k++) if (k % 3) { ctx.moveTo(k * q, 0); ctx.lineTo(k * q, s); ctx.moveTo(0, k * q); ctx.lineTo(s, k * q) }
  ctx.stroke()
  ctx.lineWidth = 1.5; ctx.strokeStyle = rgba(C.secondary); ctx.beginPath()
  for (const k of [3, 6]) { ctx.moveTo(k * q, 0); ctx.lineTo(k * q, s); ctx.moveTo(0, k * q); ctx.lineTo(s, k * q) }
  ctx.stroke()
  ctx.strokeRect(0.75, 0.75, s - 1.5, s - 1.5)
}

// letters: mark the start and the goal with the letters S and G on a dark disc (tokens 2 and 3 of the data) instead of
// the ring (S) and the ringed dot (G)
// The rows and columns of a maze to draw. The data has `side` of each. A Maze-Unique maze has 29 and is padded to 30
// with one more row and column of wall, which would show as a second border at the bottom and the right: when the
// last two rows and the last two columns are all wall, leave the last of each out
export function mazeShown(tokens, side) {
  for (let k = 0; k < side; k++) for (const i of [(side - 1) * side + k, (side - 2) * side + k, k * side + side - 1, k * side + side - 2]) if (+tokens[i] !== 0) return side
  return side - 1
}
export function drawMaze(ctx, C, s, item, board, solved, field = null, letters = false) {
  const side = 30, q = s / mazeShown(item.tokens, side) // a left-out row and column fall outside the canvas
  ctx.fillStyle = rgba(C.paper); ctx.fillRect(0, 0, s, s)
  const on = solved ? C.green : C.blue
  // field (Maze-Hard): a value in [0, 1] per cell (the hidden layer, 1 at G), drawn as a tint under the answers; -1: none
  if (field) for (let i = 0; i < side * side; i++) {
    if (field[i] < 0) continue
    ctx.fillStyle = rgba(C.field, 0.1 + 0.45 * field[i]); ctx.fillRect((i % side) * q, Math.floor(i / side) * q, q + 0.3, q + 0.3)
  }
  for (let i = 0; i < side * side; i++) {
    const tok = +item.tokens[i]
    const [x, y] = [(i % side) * q, Math.floor(i / side) * q]
    if (tok === 0) { ctx.fillStyle = rgba(C.ink, 0.82); ctx.fillRect(x, y, q + 0.3, q + 0.3) }
    else if (tok === 1 && board && board[i]) { ctx.fillStyle = rgba(on, solved ? 0.9 : 0.55); ctx.fillRect(x + 0.4, y + 0.4, q - 0.8, q - 0.8) }
  }
  // S and G: a disc each (ring for G)
  for (let i = 0; i < side * side; i++) {
    const tok = +item.tokens[i]
    if (tok < 2) continue
    const [cx, cy] = [(i % side + 0.5) * q, (Math.floor(i / side) + 0.5) * q]
    if (letters) {
      const r = Math.max(7, q * 0.95)
      const keep = (v) => Math.min(s - r - 1, Math.max(r + 1, v)) // the disc stays inside the drawing at a border cell
      const [x, y] = [keep(cx), keep(cy)]
      ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * Math.PI); ctx.fillStyle = rgba(C.ink); ctx.fill()
      ctx.lineWidth = 1.5; ctx.strokeStyle = rgba(C.paper); ctx.stroke()
      text(ctx, C, tok === 2 ? 'S' : 'G', x, y + 0.5, rgba(C.paper), r * 1.15, 'center', 700)
      continue
    }
    ctx.beginPath(); ctx.arc(cx, cy, q * 0.95, 0, 2 * Math.PI); ctx.fillStyle = rgba(C.ink); ctx.fill()
    ctx.beginPath(); ctx.arc(cx, cy, q * 0.42, 0, 2 * Math.PI); ctx.fillStyle = rgba(C.paper); ctx.fill()
    if (tok === 3) { ctx.beginPath(); ctx.arc(cx, cy, q * 0.2, 0, 2 * Math.PI); ctx.fillStyle = rgba(C.ink); ctx.fill() }
  }
  ctx.lineWidth = 1; ctx.strokeStyle = rgba(C.ink, 0.82); ctx.strokeRect(0.5, 0.5, s - 1, s - 1)
}

export function crown(ctx, cx, cy, r) {
  ctx.beginPath()
  ctx.moveTo(cx - r * 0.78, cy + r * 0.62)
  ctx.lineTo(cx - r * 0.92, cy - r * 0.42)
  ctx.lineTo(cx - r * 0.42, cy + r * 0.02)
  ctx.lineTo(cx, cy - r * 0.72)
  ctx.lineTo(cx + r * 0.42, cy + r * 0.02)
  ctx.lineTo(cx + r * 0.92, cy - r * 0.42)
  ctx.lineTo(cx + r * 0.78, cy + r * 0.62)
  ctx.closePath()
  ctx.fill()
  for (const dx of [-0.92, 0, 0.92]) { ctx.beginPath(); ctx.arc(cx + dx * r, cy + (dx ? -0.42 : -0.72) * r - r * 0.12, r * 0.13, 0, 2 * Math.PI); ctx.fill() }
}
export function drawQueens(ctx, C, s, item, board, solved, attacked) {
  const n = 8, q = s / n
  for (let i = 0; i < n * n; i++) {
    const [r, c] = [Math.floor(i / n), i % n]
    ctx.fillStyle = rgba((r + c) % 2 ? C.square : C.paper)
    ctx.fillRect(c * q, r * q, q, q)
  }
  const given = Array.from(item.givens, Number)
  const x = board ?? given
  const hit = attacked(n, x)
  for (let i = 0; i < n * n; i++) {
    if (!x[i]) continue
    const colour = given[i] ? C.ink : hit[i] ? C.orange : solved ? C.green : C.blue
    ctx.fillStyle = rgba(colour)
    crown(ctx, (i % n + 0.5) * q, (Math.floor(i / n) + 0.53) * q, q * 0.36)
  }
  ctx.lineWidth = 1; ctx.strokeStyle = rgba(C.axis); ctx.strokeRect(0.5, 0.5, s - 1, s - 1)
}

export function graphLayout(n, s) {
  return Array.from({ length: n }, (_, i) => {
    const a = -Math.PI / 2 + (2 * Math.PI * i) / n
    return [s / 2 + s * 0.37 * Math.cos(a), s / 2 + s * 0.37 * Math.sin(a)]
  })
}
export function drawGraph(ctx, C, s, item, board, solved, conflicts, pairs, n) {
  const P = graphLayout(n, s)
  const bad = board ? conflicts(n, item.edges, board) : []
  const rad = s * (n > 8 ? 0.056 : 0.062)
  pairs(n).forEach(([i, j], p) => {
    if (item.edges[p] !== '1') return
    ctx.strokeStyle = rgba(bad[p] ? C.orange : C.muted, bad[p] ? 1 : 0.55)
    ctx.lineWidth = bad[p] ? 3 : 1.4
    ctx.beginPath(); ctx.moveTo(...P[i]); ctx.lineTo(...P[j]); ctx.stroke()
  })
  for (let i = 0; i < n; i++) {
    const [x, y] = P[i]
    if (solved) { ctx.beginPath(); ctx.arc(x, y, rad + 3.5, 0, 2 * Math.PI); ctx.strokeStyle = rgba(C.green); ctx.lineWidth = 2; ctx.stroke() }
    ctx.beginPath(); ctx.arc(x, y, rad, 0, 2 * Math.PI)
    ctx.fillStyle = rgba(board ? C.vertex[board[i]] : C.paper); ctx.fill()
    ctx.lineWidth = 1.2; ctx.strokeStyle = rgba(board ? C.ink : C.muted, board ? 0.55 : 0.8); ctx.stroke()
    if (board) text(ctx, C, String(board[i] + 1), x, y + 0.5, rgba(board[i] === 0 ? C.paper : C.ink), Math.max(8, rad * 1.05), 'center', 600)
  }
}


// ================================================================================== the energy plot
export function nice(lo, hi, count) {
  const span = hi - lo || 1
  const step0 = span / count
  const mag = Math.pow(10, Math.floor(Math.log10(step0)))
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((k) => k >= step0)
  const ticks = []
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step) ticks.push(Math.abs(v) < step * 1e-9 ? 0 : v)
  return { ticks, step }
}
export const tickLabel = (v, step) => (Math.abs(v) >= 1e6 ? `${+(v / 1e6).toFixed(step >= 1e6 ? 0 : 1)}M` : Math.abs(v) >= 1e4 ? `${+(v / 1e3).toFixed(step >= 1e3 ? 0 : 1)}k` : `${+v.toFixed(Math.max(0, -Math.floor(Math.log10(step))))}`)
// The energy plot of a search, on `canvas`: energy against update step, every chain thin and the one shown thick, up to
// update `upto`; the stopping threshold when the stop is an energy threshold; a dot at the stop (`end`: 'solved' or
// 'failed'). With no trajectory: the axes and the lines of `hint`. o: { title, rule, tr, upto, end, hint, xLabel, yLabel,
// wideRule, colour (the line's [r, g, b]; default blue), marker (a dot at the shown step), endColour }
export function energyPlot(canvas, C, o) {
  const { ctx, w, h } = fit(canvas)
  const tr = o.tr
  const m = { l: 58, r: 14, t: 30, b: 34 }
  const [x0, x1, y0, y1] = [m.l, w - m.r, h - m.b, m.t]
  text(ctx, C, o.title, 0, 10, rgba(o.titleColour ?? C.ink), 13, 'left', o.titleColour ? 600 : 500)
  if (o.rule && w > (o.wideRule ?? 520)) text(ctx, C, o.rule, w, 10, rgba(C.muted), 12, 'right')
  let xs = { ticks: [], step: 1 }, ys = { ticks: [], step: 1 }, X = () => x0, Y = () => y0
  if (tr) {
    const E = tr.trace.E, c = tr.chains
    let lo = Infinity, hi = -Infinity
    for (const e of E) { if (e < lo) lo = e; if (e > hi) hi = e }
    if (tr.stopLine != null) { lo = Math.min(lo, tr.stopLine); hi = Math.max(hi, tr.stopLine) }
    const pad = (hi - lo || 1) * 0.06
    // room under the threshold line for its label
    const below = tr.stopLine != null ? Math.min(lo - pad, tr.stopLine - (hi - lo || 1) * 0.16) : lo - pad
    ys = nice(below, hi + pad, 5)
    const [ylo, yhi] = [Math.min(below, ys.ticks[0]), Math.max(hi + pad, ys.ticks.at(-1))]
    const xmax = Math.max(1, tr.moves)
    xs = nice(0, xmax, w < 420 ? 3 : 6)
    X = (t) => x0 + ((x1 - x0) * t) / xmax
    Y = (e) => y0 + ((y1 - y0) * (e - ylo)) / (yhi - ylo)
    void c
  }
  // axes: the frame's left and bottom lines, ticks, labels
  ctx.strokeStyle = rgba(C.axis); ctx.lineWidth = 1
  ctx.beginPath(); ctx.moveTo(x0, y1); ctx.lineTo(x0, y0); ctx.lineTo(x1, y0); ctx.stroke()
  for (const v of ys.ticks) {
    const y = Y(v)
    if (y < y1 - 1 || y > y0 + 1) continue
    ctx.strokeStyle = rgba(C.line); ctx.beginPath(); ctx.moveTo(x0 + 1, y); ctx.lineTo(x1, y); ctx.stroke()
    text(ctx, C, tickLabel(v, ys.step).replace('-', '−'), x0 - 6, y, rgba(C.muted), 10.5, 'right')
  }
  for (const v of xs.ticks) {
    const x = X(v)
    ctx.strokeStyle = rgba(C.axis); ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y0 + 4); ctx.stroke()
    text(ctx, C, tickLabel(v, xs.step), x, y0 + 13, rgba(C.muted), 10.5, 'center')
  }
  text(ctx, C, o.xLabel ?? 'update step', (x0 + x1) / 2, h - 6, rgba(C.muted), 11, 'center')
  ctx.save(); ctx.translate(11, (y0 + y1) / 2); ctx.rotate(-Math.PI / 2); text(ctx, C, o.yLabel ?? 'energy', 0, 0, rgba(C.muted), 11, 'center'); ctx.restore()
  if (!tr) {
    const msg = o.hint ?? []
    msg.forEach((m, k) => text(ctx, C, m, (x0 + x1) / 2, (y0 + y1) / 2 + (k - (msg.length - 1) / 2) * 17, rgba(C.muted), 12.5, 'center'))
    return
  }
  // the stopping threshold (Sudoku: the stop is an energy threshold)
  if (tr.stopLine != null) {
    const y = Y(tr.stopLine)
    ctx.save(); ctx.setLineDash([5, 4]); ctx.strokeStyle = rgba(C.green); ctx.lineWidth = 1.4
    ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke(); ctx.restore()
    text(ctx, C, 'stopping threshold', x1 - 2, y + 9, rgba(C.green), 11, 'right', 500)
  }
  // the chains up to the shown update: every chain thin, the one shown on the board thick
  const upto = o.upto ?? 0
  const T = tr.trace.t, E = tr.trace.E, c = tr.chains
  const line = (k, width, colour) => {
    ctx.strokeStyle = colour; ctx.lineWidth = width; ctx.lineJoin = 'round'; ctx.beginPath()
    for (let j = 0; j < T.length && T[j] <= upto; j++) { const [x, y] = [X(T[j]), Y(E[j * c + k])]; j ? ctx.lineTo(x, y) : ctx.moveTo(x, y) }
    ctx.stroke()
  }
  const hue = o.colour ?? C.blue
  for (let k = 0; k < c; k++) if (k !== tr.winner) line(k, 1, rgba(hue, 0.35))
  line(tr.winner, 2, rgba(hue))
  if (o.marker && !o.end) { // a dot at the shown step, moving with the playback
    let j = 0
    while (j + 1 < T.length && T[j + 1] <= upto) j++
    ctx.beginPath(); ctx.arc(X(T[j]), Y(E[j * c + tr.winner]), 4, 0, 2 * Math.PI)
    ctx.fillStyle = rgba(hue); ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = rgba(C.paper); ctx.stroke()
  }
  if (o.end) {
    let j = T.length - 1   // the stop: the last point, or the step o.endAt when the trace runs on past the stop
    if (o.endAt != null) { j = 0; while (j + 1 < T.length && T[j + 1] <= o.endAt) j++ }
    ctx.beginPath(); ctx.arc(X(T[j]), Y(E[j * c + tr.winner]), 4, 0, 2 * Math.PI)
    ctx.fillStyle = rgba(o.endColour ?? (o.end === 'solved' ? C.green : C.orange)); ctx.fill()
    ctx.lineWidth = 1.5; ctx.strokeStyle = rgba(C.paper); ctx.stroke()
  }
}
