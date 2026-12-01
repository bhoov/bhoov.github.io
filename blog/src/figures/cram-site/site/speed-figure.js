// The CRAM post's first figure (#fig-overview; markup in speed-figure.html, styles in speed-figure.css): the paper's
// Figure 1, redrawn on two canvases so that its boards and its energies can move. Its recipe (the two surfaces, the
// view, the marks, the labels and their arrangement) is that of the paper's script, scripts/figure1/make_overview.py.
//   Train    an energy landscape with a well. The solution's point is pulled down (green arrow) and the points of six
//            negative samples, copies of the solution with one cell changed, are pushed up (orange arrows; the paper
//            draws three arrows for its six raised places). Under it: the solved training puzzle, and a stack of its
//            copies with one wrong cell.
//   Reason   the landscape of a new puzzle. Several chains, random walkers, start at random points (blue) and descend
//            with noise; one goes into the well and stops at the stopping threshold (dashed green ring, near the
//            bottom of the well): the solved point. Under it: a stack of boards with random guesses in the blanks
//            (one per chain), and the solved board.
//
// What is measured: the two numbers in the headings (NUMBERS below). What is real: the boards (BOARDS below,
// Sudoku-Extreme rows). What is schematic: the two landscapes, the points on them and the paths. The real space has a
// dimension for every cell and digit; no surface here is computed from CRAM's energy, and each path is a line through
// chosen waypoints with noise added, not a search.
//
// The colours and the look of the shaded surface follow the post's next figure, the energy stepper (CRAM-blog
// src/figures/shared/canvas-kit.js), so that the two figures look alike.
//
// The still figure is drawn when the script loads: each canvas shows the end of its half. Until then, and without
// JavaScript, the fragment shows images of that same drawing (its <picture> elements; tools/make-cram-overview-still.mjs
// saves them from these canvases), which the script removes once it has drawn. Play runs training while
// the reasoning half is lighter, then reasoning while the training half is lighter, then both halves are still again.
//   Training   the solved board is there from the start, and the solution's point is pulled down slowly. Six negative
//              samples are made one after the other: a copy of the solution comes onto the stack, one of its cells
//              is lifted out of the board, its right digit changes to a wrong one, the digits of the board that now
//              conflict with it (the same digit in its row, column or box) are marked in a lighter orange, and the
//              cell goes back. Then that sample's point and arrow are drawn on the surface, and from then on its
//              ground rises. So every raised place on the surface has its negative sample, and the rises overlap.
//   Reasoning  the chains walk from their random starts. The line from the Random walker label follows the ball of
//              the main chain, the chain with the lowest energy, and the front board of the stack is that chain's
//              board: its digits change one cell at a time as the chain goes (the moves of BOARDS.test). When the
//              chain reaches the threshold ring it stops there, and the board is carried over to the Solved place.
// With prefers-reduced-motion each half shows as a few still frames instead of a motion. An animation frame is
// requested only during a play that is on screen.
//
// State for checks, on .sp-fig: data-sp-state (idle: the script has not run | ready | playing | done) and, during a
// play, data-sp-phase (train | reason).

// --- the numbers the figure shows (DATA below stands for CRAM-blog src/pages/posts/compact-energies/data)
const NUMBERS = {
  // "≥1,000×" is the paper's stated lower bound for the training speed-up (its Figure 1 and abstract; the post's title
  // line). It is not computed here. Check: in DATA/results-table.json (the paper's Table 2), every looped model's fit
  // time over CRAM's (rows[kind=looped].<task>.fit_s / rows[name=CRAM].<task>.fit_s) is far above it; the smallest
  // ratio is 7200 / 0.13, about 55,000 (EBR on Maze-Unique), and the smallest on Sudoku-Extreme is 4320 / 0.04 =
  // 108,000 (HRM).
  trainBound: 1000,
  // DATA/compute-sweep.json (Sudoku-Extreme, mean inference flop per puzzle), read as CRAM-blog
  // src/figures/compute-sweep/sweep.js does: for each looped model, the flop of its most accurate point over the flop
  // of CRAM's cheapest point that is at least as accurate. EBR gives the smallest ratio of the seven looped models.
  flop: {
    looped: 541500000000, // looped[name=EBR].points.at(-1).flop
    cram: 1919000000, // cram.points: the first point whose mean is at least that EBR point's mean
  },
}
NUMBERS.computeRatio = Math.floor(NUMBERS.flop.looped / NUMBERS.flop.cram) // 282

// --- the boards: Sudoku-Extreme rows, copied from DATA/energy-stepper.json (written by CRAM-blog
// src/figures/energy-stepper/make-boards.mjs), the boards the energy stepper also shows.
const BOARDS = {
  // train[0]: .puzzle (0 is a blank), .solution, and its six .negatives ([cell, wrong digit]: the solution with one
  // blank cell changed), in the order the animation makes them; the last one is the board in front of the stack
  train: {
    puzzle: '086200007900040600000006010200400700050070080003000004000520001030090040500004900',
    solution: '186259437927143658345786219218465793459372186673918524894527361732691845561834972',
    negatives: [[51, 6], [74, 6], [73, 1], [60, 9], [12, 4], [10, 5]],
  },
  // test: .puzzle, .solution, .start (every blank a random wrong digit) and .moves ([cell, digit], one cell at a
  // time, ending at the solution)
  test: {
    puzzle: '030070004004600000800002000010000490005090700003004001050030009006800050300005200',
    solution: '531978624724651938869342175612587493485193762973264581257436819146829357398715246',
    start: '832872874814617224818672647316169498515597739283594941554132199566831853314425229',
    moves: [[19, 2], [49, 1], [64, 7], [15, 1], [48, 2], [6, 7], [10, 8], [51, 5], [9, 1], [19, 6], [2, 3], [2, 1], [67, 2], [6, 6], [57, 4], [74, 8], [24, 1], [69, 3], [16, 5], [46, 7], [61, 1], [0, 1], [20, 2], [79, 5], [44, 3], [60, 1], [31, 8], [60, 8], [13, 5], [43, 6], [52, 8], [22, 4], [54, 4], [44, 2], [63, 1], [54, 2], [79, 4], [49, 6], [71, 7], [56, 7], [3, 9], [80, 6], [14, 1], [59, 6], [30, 5], [16, 3], [36, 5], [68, 9], [26, 5], [27, 6], [73, 9], [21, 3], [10, 2], [9, 7], [29, 9], [39, 1], [5, 8], [0, 5], [36, 4], [15, 9], [7, 2], [75, 7], [29, 2], [20, 9], [64, 4], [32, 7], [17, 8], [37, 8], [41, 3], [25, 7], [76, 1], [35, 3], [45, 9]],
  },
}

// --- how the animation plays (not data). Seconds of the reader's time
const PLAY = {
  train: 11.4, reason: 9.5, // the length of each half
  hold: 0.6, // the pause on the end of a half
  stills: { train: [0.254, 0.69, 1], reason: [0.05, 0.45, 0.85, 1] }, // with reduced motion: the moments of each half that show, as still frames
  still: 1.3, // and how long each one shows
}
// The making of a negative sample, in seconds of the training half: the steps of the first one, and how much shorter
// the same steps are for the ones after it
const NEGATIVE = {
  first: 0.6, // when the first one starts
  steps: { comes: 0.4, waits: 0.3, lifts: 0.4, holds: 0.2, changes: 0.6, shows: 0.45, returns: 0.3 }, // the copy comes onto the stack; one cell is lifted out of it; its digit changes; the digits that conflict with it are marked; the cell goes back
  later: 0.45, // the factor on the steps of the later ones
  rise: 2, // from then on, how long its ground takes to rise
}
// What a screen reader hears when a half starts to play (the line is not visible)
const STATUS = {
  train: 'Training plays: the solution’s energy is pulled down, and the energy of negative samples is pushed up.',
  reason: 'Reasoning plays: random walkers descend from random starts, with noise, until one reaches the stopping threshold.',
}

// --- small helpers; colours are [r, g, b]
const clamp = (v) => Math.max(0, Math.min(1, v))
const lerp = (a, b, v) => a + (b - a) * v
const mix = (a, b, v) => [0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * v)
const rgba = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`
const ease = (v) => (v < 0.5 ? 4 * v * v * v : 1 - Math.pow(-2 * v + 2, 3) / 2)
const seg = (p, from, to) => ease(clamp((p - from) / (to - from))) // 0 before `from`, 1 after `to`, eased between
const slow = (p, from, to) => { const v = clamp((p - from) / (to - from)); return v * v * (3 - 2 * v) } // the same with a gentler ease, for a long motion: its middle is not rushed
const digits = (s) => Array.from(s, Number)
function mulberry32(seed) { // CRAM-blog bloggie/lib/math.js
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const normal = (rng) => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng())
function hex(v) {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(v.trim())
  if (!m) return null
  const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1]
  return [0, 2, 4].map((k) => parseInt(h.slice(k, k + 2), 16))
}
// The page's colours and figure font at `el` (the CSS variables of the site and of speed-figure.css)
function readColours(el) {
  const cs = getComputedStyle(el)
  const get = (name, fallback) => hex(cs.getPropertyValue(name)) ?? fallback
  return {
    ink: get('--ink', [31, 29, 26]), paper: get('--surface-1', [255, 255, 255]), grid: get('--line', [231, 223, 210]),
    green: get('--sp-green', [46, 133, 89]), orange: get('--sp-orange', [224, 123, 0]), orangeText: get('--sp-orange-text', [173, 93, 0]), blue: get('--sp-blue', [47, 111, 176]),
    font: cs.getPropertyValue('--fig-sans').trim() || '"Google Sans Flex", system-ui, sans-serif',
  }
}

// --- the two surfaces E(u, v), for u, v in [-LIM, LIM]: the functions of make_overview.py
const LIM = 2.4
const g = (u, v, cu, cv, s) => Math.exp(-((u - cu) ** 2 + (v - cv) ** 2) / (2 * s * s))
// Training. Before it: gently uneven ground. After it: a well at the solution (0, 0), and raised ground at its
// one-cell neighbours, six points around it: neighbour k is negative sample k of BOARDS.train. `pull` in [0, 1] is
// how far the solution has been pulled down, and push[k] how far neighbour k has been pushed up; all 1 is the
// paper's surface.
const T_RING = Array.from({ length: 6 }, (_, k) => [0.9 * Math.cos((Math.PI * k) / 3), 0.9 * Math.sin((Math.PI * k) / 3)])
const trainEnergy = (pull, push) => (u, v) => {
  let e = 0.6 + 0.22 * Math.sin(1.3 * u + 0.5) * Math.cos(1.1 * v) + 0.12 * Math.sin(2.3 * v - 0.4 * u) - 1.7 * pull * g(u, v, 0, 0, 0.48)
  for (let k = 0; k < 6; k++) if (push[k]) e += 0.5 * push[k] * g(u, v, T_RING[k][0], T_RING[k][1], 0.3)
  return e
}
const TRAINED = trainEnergy(1, [1, 1, 1, 1, 1, 1])
// Reasoning: the energy for one new puzzle. High ground where the random fills are, a shallow dip, a hump, and the
// solution's well
const R_WELL = [1.4, 0.25]
const reasonEnergy = (u, v) => 0.75 - 0.13 * u + 0.06 * v * v
  + 0.10 * Math.sin(1.9 * v + 0.6 * u) + 0.08 * Math.cos(2.3 * u - 0.7 * v)
  - 0.30 * g(u, v, -0.75, 0.25, 0.45) + 0.25 * g(u, v, 0.35, 0, 0.4) - 1.30 * g(u, v, R_WELL[0], R_WELL[1], 0.48)
// The stopping threshold: a level a little above the bottom of the well (the paper's figure draws it higher). The
// ring is where the energy equals it: a small ring near the bottom.
const R_TAU = reasonEnergy(R_WELL[0], R_WELL[1]) + 0.26
const R_RING = Array.from({ length: 60 }, (_, k) => {
  const [c, s] = [Math.cos((2 * Math.PI * k) / 60), Math.sin((2 * Math.PI * k) / 60)]
  let [lo, hi] = [0, 1.2]
  for (let n = 0; n < 40; n++) { const r = (lo + hi) / 2; if (reasonEnergy(R_WELL[0] + r * c, R_WELL[1] + r * s) < R_TAU) lo = r; else hi = r }
  return [R_WELL[0] + lo * c, R_WELL[1] + lo * s]
})
// A chain's path: n points along the line through the waypoints, each moved by Gaussian noise of deviation sd; with
// `settle` the noise fades toward the end
function noisyPath(way, n, sd, rng, settle) {
  const m = way.length - 1
  return Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1)
    const a = Math.min(m - 1, Math.floor(t * m))
    const amp = settle ? 1 - t ** 3 : 1
    return [lerp(way[a][0], way[a + 1][0], t * m - a) + sd * amp * normal(rng), lerp(way[a][1], way[a + 1][1], t * m - a) + sd * amp * normal(rng)]
  })
}
// The chains. The main one goes through the paper's waypoints to the well. The three others stay on high ground (the
// paper's others go lower): with these waypoints the main chain has the lowest energy of the four at every moment
// of the walk, so the chain that the figure follows is always the leading one.
const CHAINS = (() => {
  const rng = mulberry32(4)
  const others = [
    [[-2.25, -1.7], [-1.9, -1.9], [-1.5, -1.8], [-1.1, -2.0]],
    [[-2.25, 1.7], [-2.0, 1.45], [-1.75, 1.55], [-1.5, 1.35]],
    [[-1.5, 2.3], [-1.1, 2.35], [-0.8, 2.3], [-0.4, 2.35]],
  ].map((way, k) => ({ path: noisyPath(way, 22, 0.07, rng, false), fade: [0.6, 0.4, 0.25][k] })) // the chains that the search leaves where they are
  const main = noisyPath([[-2.2, 0.9], [-1.6, 0.6], [-1.0, 0.35], [-0.6, 0.3], [-0.1, 0.35], [0.4, 0.3], [0.9, 0.3], R_WELL], 46, 0.07, rng, true) // the chain that reaches the well
  // the search stops when this chain's energy is the threshold: its path ends where it meets the ring
  const below = main.findIndex(([u, v]) => reasonEnergy(u, v) < R_TAU)
  let [a, b] = [main[below - 1], main[below]]
  for (let n = 0; n < 30; n++) { const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (reasonEnergy(mid[0], mid[1]) < R_TAU) b = mid; else a = mid }
  return { main: [...main.slice(0, below), b], others }
})()

// --- the view of make_overview.py (elevation 24 degrees, azimuth -82 degrees, box 1.6 : 1 : 0.75), without perspective
const ZLIM = [-1.2, 2.0]
const BOX = [1.6, 1, 0.75]
const [EL, AZ] = [(24 * Math.PI) / 180, (-82 * Math.PI) / 180]
const RIGHT = [-Math.sin(AZ), Math.cos(AZ)] // the screen's right, in the box
const UP = [-Math.cos(AZ) * Math.sin(EL), -Math.sin(AZ) * Math.sin(EL), Math.cos(EL)] // the screen's up
const NEAR = [Math.cos(AZ) * Math.cos(EL), Math.sin(AZ) * Math.cos(EL)] // toward the viewer
const SCALE = [BOX[0] / (2 * LIM), BOX[1] / (2 * LIM), BOX[2] / (ZLIM[1] - ZLIM[0])]
// (u, v, z) on the screen, in box units: x to the right, y down
const raw = (u, v, z) => {
  const [a, b, c] = [u * SCALE[0], v * SCALE[1], (z - ZLIM[0]) * SCALE[2] - BOX[2] / 2]
  return [a * RIGHT[0] + b * RIGHT[1], -(a * UP[0] + b * UP[1] + c * UP[2])]
}
const [NU, NV] = [60, 40] // quads along u and v
const [WU, WV] = [4, 4] // a line of the mesh every so many quads
const U = (i) => -LIM + (2 * LIM * i) / NU
const V = (j) => -LIM + (2 * LIM * j) / NV
const ORDER = [] // the quads, far to near (painter's order)
for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) ORDER.push([i, j, -(U(i + 0.5) * SCALE[0] * NEAR[0] + V(j + 0.5) * SCALE[1] * NEAR[1])])
ORDER.sort((a, b) => b[2] - a[2])
const X_EXTENT = [raw(-LIM, -LIM, 0)[0], raw(LIM, LIM, 0)[0]]
const topOf = (E) => { let y = Infinity; for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++) y = Math.min(y, raw(U(i), V(j), E(U(i), V(j)))[1]); return y }
const TOPS = { train: topOf(TRAINED), reason: topOf(reasonEnergy) }
// The projection that fits a surface's width in a canvas w wide, with the surface's highest point `pad` under the
// canvas's top: as in the paper, both surfaces have one size and their tops are level
function makeView(w, top, pad) {
  const k = (0.97 * w) / (X_EXTENT[1] - X_EXTENT[0])
  const ox = w / 2 - (k * (X_EXTENT[0] + X_EXTENT[1])) / 2
  const oy = pad - k * top
  return { k, project: (u, v, z) => { const [a, b] = raw(u, v, z); return [ox + k * a, oy + k * b] } }
}

// --- drawing
function text(ctx, C, s, x, y, colour, size, align = 'left', weight = 500, halo = 0) {
  ctx.font = `${weight} ${size}px ${C.font}`
  ctx.textAlign = align
  ctx.textBaseline = 'middle'
  if (halo) { ctx.lineJoin = 'round'; ctx.lineWidth = halo; ctx.strokeStyle = rgba(C.paper, 0.9); ctx.strokeText(s, x, y) }
  ctx.fillStyle = colour
  ctx.fillText(s, x, y)
}

// The surface E(u, v), as in canvas-kit.js: quads drawn far to near, each shaded by its slope and by how low it lies,
// and over them the lines of a coarse mesh
function drawSurface(ctx, C, view, E) {
  const n = NV + 1
  const z = new Float64Array((NU + 1) * n), px = new Float64Array((NU + 1) * n), py = new Float64Array((NU + 1) * n)
  for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++) {
    const at = i * n + j
    z[at] = E(U(i), V(j));
    [px[at], py[at]] = view.project(U(i), V(j), z[at])
  }
  const light = [-0.45, 0.55, 0.7]
  const ln = Math.hypot(...light)
  const [du, dv] = [(2 * LIM) / NU, (2 * LIM) / NV]
  const wire = rgba(C.ink, 0.085)
  ctx.save()
  ctx.lineJoin = 'round'
  for (const [i, j] of ORDER) {
    const [a, b, c, d] = [i * n + j, (i + 1) * n + j, (i + 1) * n + j + 1, i * n + j + 1]
    const gx = ((z[b] - z[a] + z[c] - z[d]) / 2 / du) * (SCALE[2] / SCALE[0])
    const gy = ((z[d] - z[a] + z[c] - z[b]) / 2 / dv) * (SCALE[2] / SCALE[1])
    const shade = clamp((-gx * light[0] - gy * light[1] + light[2]) / Math.hypot(gx, gy, 1) / ln)
    const low = clamp((0.9 - (z[a] + z[c]) / 2) / 2)
    const fill = rgba(mix(C.paper, C.ink, 0.03 + 0.24 * (1 - shade) + 0.3 * low))
    ctx.beginPath()
    ctx.moveTo(px[a], py[a]); ctx.lineTo(px[b], py[b]); ctx.lineTo(px[c], py[c]); ctx.lineTo(px[d], py[d]); ctx.closePath()
    ctx.fillStyle = fill; ctx.fill()
    ctx.strokeStyle = fill; ctx.lineWidth = 0.8; ctx.stroke() // closes the seams between quads
    // the mesh lines on this quad's edges; a line between two quads is drawn with each, so the later quad does not cover it
    ctx.beginPath()
    if (i % WU === 0) { ctx.moveTo(px[a], py[a]); ctx.lineTo(px[d], py[d]) }
    if ((i + 1) % WU === 0) { ctx.moveTo(px[b], py[b]); ctx.lineTo(px[c], py[c]) }
    if (j % WV === 0) { ctx.moveTo(px[a], py[a]); ctx.lineTo(px[b], py[b]) }
    if ((j + 1) % WV === 0) { ctx.moveTo(px[d], py[d]); ctx.lineTo(px[c], py[c]) }
    ctx.strokeStyle = wire; ctx.lineWidth = 0.6; ctx.stroke()
  }
  ctx.restore()
}
// A point on a surface: a disc with a light edge, which separates it from the shaded surface
function dot(ctx, C, [x, y], r, colour, alpha = 1, edge = 0) {
  if (alpha <= 0.01) return
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * Math.PI)
  ctx.fillStyle = rgba(colour); ctx.fill()
  if (edge) { ctx.lineWidth = edge; ctx.strokeStyle = rgba(mix(C.paper, colour, 0.3)); ctx.stroke() }
  ctx.restore()
}
// An arrow from a to b on the screen, with a filled head
function arrow(ctx, a, b, width, colour, alpha = 1) {
  if (alpha <= 0.01) return
  const len = Math.hypot(b[0] - a[0], b[1] - a[1])
  if (len < 1) return
  const [ux, uy] = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]
  const head = Math.min(len, 3.4 * width)
  const [hx, hy] = [b[0] - ux * head, b[1] - uy * head]
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.strokeStyle = ctx.fillStyle = rgba(colour)
  ctx.lineWidth = width; ctx.lineCap = 'round'
  ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(hx, hy); ctx.stroke()
  ctx.beginPath(); ctx.moveTo(b[0], b[1]); ctx.lineTo(hx - uy * 1.55 * width, hy + ux * 1.55 * width); ctx.lineTo(hx + uy * 1.55 * width, hy - ux * 1.55 * width); ctx.closePath(); ctx.fill()
  ctx.restore()
}
// A thin line from a label to the point on the surface that it names
function leader(ctx, from, to, colour, width, alpha = 1) {
  if (alpha <= 0.01) return
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.strokeStyle = rgba(colour); ctx.lineWidth = width
  ctx.beginPath(); ctx.moveTo(from[0], from[1]); ctx.lineTo(to[0], to[1]); ctx.stroke()
  ctx.restore()
}

// A 9 x 9 Sudoku at { x, y, s } with its frame and boxes in the colour `frame`; cells: 81 x { d (0 empty), colour,
// bold, fill (a colour behind the digit), mark (a square around the cell) }
function board(ctx, C, r, cells, frame, alpha = 1) {
  if (alpha <= 0.01) return
  const { x, y, s } = r
  const q = s / 9
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.fillStyle = rgba(C.paper)
  ctx.fillRect(x, y, s, s)
  for (let i = 0; i < 81; i++) {
    const cell = cells[i]
    if (!cell.d) continue
    const [cx, cy] = [x + (i % 9) * q, y + Math.floor(i / 9) * q]
    if (cell.fill) { ctx.fillStyle = rgba(cell.fill); ctx.fillRect(cx, cy, q, q) }
    text(ctx, C, String(cell.d), cx + q / 2, cy + q / 2 + q * 0.04, rgba(cell.colour), q * 0.68, 'center', cell.bold ? 700 : 500)
  }
  ctx.lineWidth = Math.max(0.5, s / 280)
  ctx.strokeStyle = rgba(C.grid)
  ctx.beginPath()
  for (let k = 1; k < 9; k++) { if (k % 3) { ctx.moveTo(x + k * q, y); ctx.lineTo(x + k * q, y + s); ctx.moveTo(x, y + k * q); ctx.lineTo(x + s, y + k * q) } }
  ctx.stroke()
  ctx.lineWidth = Math.max(1, s / 90)
  ctx.strokeStyle = rgba(frame)
  ctx.beginPath()
  for (const k of [3, 6]) { ctx.moveTo(x + k * q, y); ctx.lineTo(x + k * q, y + s); ctx.moveTo(x, y + k * q); ctx.lineTo(x + s, y + k * q) }
  ctx.stroke()
  ctx.strokeRect(x, y, s, s)
  cells.forEach((cell, i) => { if (cell.mark) { ctx.strokeStyle = rgba(cell.mark); ctx.lineWidth = Math.max(1, s / 110); ctx.strokeRect(x + (i % 9) * q + q * 0.06, y + Math.floor(i / 9) * q + q * 0.06, q * 0.88, q * 0.88) } })
  ctx.restore()
}
// A board behind the front one of a stack: only a strip of it shows, so its frame and boxes only, in the colour
// `frame` at the opacity `fade` over the page
function outline(ctx, C, r, frame, fade, alpha = 1) {
  if (alpha <= 0.01) return
  const { x, y, s } = r
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.fillStyle = rgba(C.paper)
  ctx.fillRect(x, y, s, s)
  ctx.lineWidth = Math.max(1, s / 90)
  ctx.strokeStyle = rgba(mix(C.paper, frame, fade))
  ctx.beginPath()
  for (const k of [3, 6]) { ctx.moveTo(x + (k * s) / 9, y); ctx.lineTo(x + (k * s) / 9, y + s); ctx.moveTo(x, y + (k * s) / 9); ctx.lineTo(x + s, y + (k * s) / 9) }
  ctx.stroke()
  ctx.strokeRect(x, y, s, s)
  ctx.restore()
}
// The label over a board, centred on cx: a bold line and, under it, a smaller one. A label of one line stands where
// the smaller line would
function label(ctx, C, L, cx, title, sub, colour, alpha = 1) {
  if (alpha <= 0.01) return
  ctx.save()
  ctx.globalAlpha = alpha
  if (sub) {
    text(ctx, C, title, cx, L.labelTop + L.f1 / 2, rgba(colour), L.f1, 'center', 700, 3)
    text(ctx, C, sub, cx, L.labelTop + L.f1 + 3 + L.f2 / 2, rgba(colour), L.f2, 'center', 500, 3)
  } else text(ctx, C, title, cx, L.labelTop + L.f1 + 3 + L.f2 - L.f1 / 2, rgba(colour), L.f1, 'center', 700, 3)
  ctx.restore()
}

// --- layout of one drawing w wide: a surface at the top; under it two boards, each a stack or a single board, at a
// quarter and three quarters of the width; over each board its label. Returns the drawing's height as h.
const FADES = [0.6, 0.4, 0.25] // the boards behind the front one of a stack, nearest first: their opacity (and that of the chains they stand for)
const OFF = [0.055, 0.02] // each one's offset to the right and up, in board sides
function layout(w) {
  const unit = Math.max(0.62, Math.min(1, w / 462)) // the scale of the marks
  const f1 = Math.max(12.5, Math.min(16, 0.036 * w)), f2 = Math.max(11, Math.min(13, 0.029 * w)) // the label's two lines
  const s = Math.max(0.3 * w, Math.min(0.42 * w, 108)) // a board's side: three tenths of the width, and more than that on a narrow canvas, so that its digits stay legible
  const [dx, dy] = [s * OFF[0], s * OFF[1]]
  const pad = 14 * unit + 2
  const views = { train: makeView(w, TOPS.train, pad), reason: makeView(w, TOPS.reason, pad) }
  // the labels start a little under the lowest point of the training surface, the bottom of its well, as in the paper
  const labelTop = views.train.project(0, 0, TRAINED(0, 0))[1] + 7 * unit + 16 * unit
  const top = labelTop + f1 + 3 + f2 + 5 * unit + FADES.length * dy
  const slot = (n) => ({ x: (w / 4) * (1 + 2 * n) - s / 2, y: top, s })
  return { w, h: Math.ceil(top + s + 2), unit, f1, f2, s, dx, dy, labelTop, left: slot(0), right: slot(1), views }
}
// The figure draws one of two compositions, scaled to the width of its box: the wide one, and for a viewport up to
// 900 px the narrow one, which has larger boards and labels for its width. A drawing is always a scaled copy of one
// of these two, so the stills of the fragment (images of these drawings) fit at any width. speed-figure.css gives the
// box their shapes: 461 x 383 and 271 x 265.
const COMPOSITION = { wide: layout(461), narrow: layout(271) }
const NARROW = '(width <= 900px)'
const behind = (L, r, depth) => ({ x: r.x + depth * L.dx, y: r.y - depth * L.dy, s: r.s })
const lerpRect = (a, b, v) => ({ x: lerp(a.x, b.x, v), y: lerp(a.y, b.y, v), s: lerp(a.s, b.s, v) })

// --- the training half at progress p in [0, 1]; p = 1 is the still figure
const TRAIN = (() => {
  const { puzzle, solution, negatives } = BOARDS.train
  const sol = digits(solution)
  const clue = Array.from(puzzle, (c) => c !== '0')
  // when each step of the making of negative b starts and ends, and when its arrow is drawn (seconds)
  let t = NEGATIVE.first
  const events = negatives.map((_, b) => {
    const e = {}
    for (const [step, d] of Object.entries(NEGATIVE.steps)) { e[step] = [t, t + d * (b ? NEGATIVE.later : 1)]; t = e[step][1] }
    return { ...e, arrow: t }
  })
  // for each negative sample, the cells that conflict with its wrong digit: the other cells of the changed cell's
  // row, column or box that hold that digit (a solution has it once in each, so two or three cells)
  const together = (i, j) => Math.floor(i / 9) === Math.floor(j / 9) || i % 9 === j % 9 || (Math.floor(i / 27) === Math.floor(j / 27) && Math.floor((i % 9) / 3) === Math.floor((j % 9) / 3))
  const clashes = negatives.map(([cell, wrong]) => sol.flatMap((d, i) => (i !== cell && d === wrong && together(i, cell) ? [i] : [])))
  return { sol, clue, negatives, events, clashes }
})()
// On a cell with an orange tint, a digit is the orange of the labels made a little darker, for its contrast (4.8 on
// the changed cell's tint, 5.1 on a conflicting cell's)
const onTint = (C) => mix(C.orangeText, C.ink, 0.15)
// The cell of a negative sample that differs from the solution, drawn over its board at { x, y, s }: lifted out of
// the board by `lift` in [0, 1] (larger, with its frame, and kept inside the canvas of L), its digit `old` changed
// to `wrong` by `change` in [0, 1]
function changedCell(ctx, C, L, r, cell, old, wrong, lift, change, alpha = 1) {
  const q = r.s / 9
  const k = 1 + 1.4 * lift
  const half = 0.44 * q * k
  const cx = Math.max(half + 2, Math.min(L.w - half - 2, r.x + (cell % 9 + 0.5) * q))
  const cy = Math.min(L.h - half - 2, r.y + (Math.floor(cell / 9) + 0.5) * q)
  const marked = Math.max(lift, change)
  ctx.save()
  ctx.globalAlpha = alpha
  if (marked > 0) {
    ctx.fillStyle = rgba(mix(C.paper, C.orange, 0.2 * change)); ctx.fillRect(cx - half, cy - half, 2 * half, 2 * half)
    ctx.globalAlpha = alpha * Math.min(1, marked * 2)
    ctx.strokeStyle = rgba(C.orange); ctx.lineWidth = Math.max(1, r.s / 110) * (1 + 0.5 * lift); ctx.strokeRect(cx - half, cy - half, 2 * half, 2 * half)
  }
  // the right digit leaves upward as the wrong one comes from below
  ctx.beginPath(); ctx.rect(cx - half, cy - half, 2 * half, 2 * half); ctx.clip()
  const size = q * 0.68 * k
  ctx.globalAlpha = alpha * (1 - change)
  text(ctx, C, String(old), cx, cy + q * 0.04 * k - change * half, rgba(C.green), size, 'center', 500)
  ctx.globalAlpha = alpha * change
  text(ctx, C, String(wrong), cx, cy + q * 0.04 * k + (1 - change) * half, rgba(onTint(C)), size, 'center', 700)
  ctx.restore()
}
function drawTrain(ctx, C, L, p) {
  const view = L.views.train
  const m = L.unit
  const t = p * PLAY.train // seconds
  const during = ([from, to]) => seg(t, from, to)
  const { events, negatives } = TRAIN
  const pull = slow(t, 0.3, 7)
  const push = events.map((e) => slow(t, e.arrow, e.arrow + NEGATIVE.rise))
  const E = trainEnergy(pull, push)
  drawSurface(ctx, C, view, E)
  // the solution's point and its pull down: the arrow's head follows the point into the well
  const z0 = E(0, 0)
  const sol = view.project(0, 0, z0 + 0.02)
  dot(ctx, C, sol, 7 * m, C.green, 1, 2 * m)
  arrow(ctx, view.project(0, 0, lerp(z0 + 0.5, TRAINED(0, 0) + 1.3, pull)), view.project(0, 0, z0 + 0.12), 4.6 * m, C.green)
  // each negative sample's point and arrow, from the moment it is made; the arrow grows as the point rises
  const points = events.map((e, k) => {
    const [u, v] = T_RING[k]
    const z = E(u, v)
    const at = view.project(u, v, z + 0.02)
    const drawn = seg(t, e.arrow, e.arrow + 0.25)
    dot(ctx, C, at, 6 * m, C.orange, drawn, 2 * m)
    arrow(ctx, view.project(u, v, z + 0.1), view.project(u, v, z + 0.1 + lerp(0.25, 0.55, push[k])), 3.6 * m, C.orange, drawn)
    return at
  })

  // the boards. Left: the solved training puzzle. Right: the stack of negative samples. Each new one comes in front,
  // and the ones before it step back; behind the front board only the frames of three show
  board(ctx, C, L.left, TRAIN.sol.map((d, i) => (TRAIN.clue[i] ? { d, colour: C.ink, bold: true } : { d, colour: C.green })), C.green)
  const front = events.findLastIndex((e) => t >= e.comes[0])
  if (front >= 0) {
    // negative b: the solution, its changed cell left empty (changedCell draws it), and the cells that conflict with
    // the wrong digit marked by `clash` in [0, 1]: a pale orange ground and an orange digit, lighter than the changed cell
    const copy = (b, clash) => TRAIN.sol.map((d, i) => {
      if (i === negatives[b][0]) return { d: 0 }
      const base = TRAIN.clue[i] ? { d, colour: C.ink, bold: true } : { d, colour: C.green }
      if (!clash || !TRAIN.clashes[b].includes(i)) return base
      return { d, colour: mix(base.colour, onTint(C), clash), bold: base.bold || clash > 0.5, fill: mix(C.paper, C.orange, 0.13 * clash) }
    })
    const came = during(events[front].comes)
    const fade = (depth) => lerp([1, ...FADES, 0][Math.floor(depth)], [1, ...FADES, 0][Math.ceil(depth)], depth - Math.floor(depth))
    for (let b = Math.max(0, front - FADES.length - 1); b < front; b++) {
      const depth = front - b - (1 - came)
      if (depth > FADES.length) continue
      const place = behind(L, L.right, depth)
      if (b === front - 1 && came < 1) { // the board that was in front, until the new one covers it
        board(ctx, C, place, copy(b, 1), C.orange)
        changedCell(ctx, C, L, place, negatives[b][0], TRAIN.sol[negatives[b][0]], negatives[b][1], 0, 1)
      } else outline(ctx, C, place, C.orange, fade(depth))
    }
    const [cell, wrong] = negatives[front]
    const e = events[front]
    const clash = seg(t, e.shows[0], lerp(e.shows[0], e.shows[1], 0.6)) // right after the digit has changed
    board(ctx, C, L.right, copy(front, clash), C.orange, came)
    if (clash > 0 && clash < 1) { // as they are marked, a thin frame closes on each conflicting cell
      const q = L.s / 9
      ctx.save()
      ctx.globalAlpha = 4 * clash * (1 - clash)
      ctx.strokeStyle = rgba(C.orange); ctx.lineWidth = Math.max(1, L.s / 130)
      for (const i of TRAIN.clashes[front]) { const half = (q / 2) * (1.7 - 0.7 * clash); ctx.strokeRect(L.right.x + (i % 9 + 0.5) * q - half, L.right.y + (Math.floor(i / 9) + 0.5) * q - half, 2 * half, 2 * half) }
      ctx.restore()
    }
    changedCell(ctx, C, L, L.right, cell, TRAIN.sol[cell], wrong, during(e.lifts) * (1 - during(e.returns)), during(e.changes), came)
  }

  // the labels. The line from Push up goes to the point of the first negative sample, as in the paper
  const lcx = L.left.x + L.s / 2
  const rcx = L.right.x + (L.s + FADES.length * L.dx) / 2 // the centre of the stack
  leader(ctx, [lcx, L.labelTop - 3 * m], sol, C.green, 1.3 * m)
  leader(ctx, [rcx, L.labelTop - 3 * m], points[0], C.orange, 1.3 * m, seg(t, events[0].arrow, events[0].arrow + 0.25))
  label(ctx, C, L, lcx, 'Pull down', 'solution’s energy', C.green)
  label(ctx, C, L, rcx, 'Push up', 'negative samples', C.orangeText, front >= 0 ? during(events[0].comes) : 0)
}

// --- the reasoning half at progress p in [0, 1]; p = 1 is the still figure
const TEST = (() => {
  const { puzzle, solution, start, moves } = BOARDS.test
  return { sol: digits(solution), clue: Array.from(puzzle, (c) => c !== '0'), start: digits(start), moves,
    settled: new Map(moves.map(([i], n) => [i, n + 1])) } // settled: the move at which each blank takes its final, right digit
})()
const FADE = 4 // a cell that turned right goes from the colour of a guess to full blue over this many moves
function drawReason(ctx, C, L, p) {
  const view = L.views.reason
  const m = L.unit
  const at = ([u, v]) => view.project(u, v, reasonEnergy(u, v) + 0.04)
  const went = slow(p, 0.04, 0.8) // how far the chains have walked
  const done = seg(p, 0.8, 0.84) // the main chain has reached the threshold ring and stopped there: its point turns green
  const carry = seg(p, 0.86, 0.94) // its board goes over to the Solved place
  const solved = seg(p, 0.9, 0.95) // the Solved label
  const back = seg(p, 0.95, 1) // the stack's front board and the walker's ball show at the random start again, as in the still figure
  drawSurface(ctx, C, view, reasonEnergy)
  // the threshold ring, dashed
  ctx.save()
  ctx.strokeStyle = rgba(C.green); ctx.lineWidth = 2 * m; ctx.setLineDash([5 * m, 3 * m])
  ctx.beginPath()
  R_RING.forEach(([u, v], k) => { const [x, y] = view.project(u, v, R_TAU + 0.02); if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y) })
  ctx.closePath(); ctx.stroke()
  ctx.restore()
  // the chains, random walkers: each one's start, its path so far with a small point at every step, and its ball at
  // the end of it. All chains walk together; the search stops them all when the main chain reaches the ring
  const chain = (path, alpha, width, step, start) => {
    const k = went * (path.length - 1)
    const whole = Math.min(path.length - 2, Math.floor(k))
    const pts = path.slice(0, whole + 1).map(at)
    const head = at([lerp(path[whole][0], path[whole + 1][0], k - whole), lerp(path[whole][1], path[whole + 1][1], k - whole)])
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.strokeStyle = rgba(C.blue); ctx.lineWidth = width; ctx.lineJoin = 'round'; ctx.lineCap = 'round'
    ctx.beginPath()
    pts.forEach(([x, y], n) => (n ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
    ctx.lineTo(head[0], head[1]); ctx.stroke()
    ctx.restore()
    for (const pt of pts.slice(1)) dot(ctx, C, pt, step, C.blue, alpha)
    dot(ctx, C, pts[0], start, C.blue, alpha * 0.8) // where it started: a small mark
    return head
  }
  // the other chains are lighter and their points smaller; the main chain, which leads, is at full strength
  for (const { path, fade } of CHAINS.others) dot(ctx, C, chain(path, fade, 1.5 * m, 1.3 * m, 2.6 * m), 3.2 * m, C.blue, fade)
  const head = chain(CHAINS.main, 1, 2.2 * m, 2.1 * m, 2.9 * m)
  dot(ctx, C, head, 6 * m, mix(C.blue, C.green, done), 1, 2 * m)
  const first = at(CHAINS.main[0])
  dot(ctx, C, first, 6 * m, C.blue, back, 2 * m) // the walker's ball at its random start: where it rests in the still figure, and where the walk begins

  // the boards. Left: the stack of the chains' boards; the front one is the main chain's, and its digits are the
  // search's: they change one cell at a time as the chain walks (a guess is light blue, a digit that is right full
  // blue), and all are right when the chain stops. Right: the Solved place, empty until that board is carried over
  const guess = mix(C.paper, C.blue, 0.62)
  for (let depth = FADES.length; depth >= 1; depth--) outline(ctx, C, behind(L, L.left, depth), C.blue, FADES[depth - 1])
  const started = TEST.start.map((d, i) => (TEST.clue[i] ? { d, colour: C.ink, bold: true } : { d, colour: guess }))
  const moved = went * (TEST.moves.length + FADE)
  const cur = [...TEST.start]
  for (let n = 0; n < Math.min(TEST.moves.length, Math.floor(moved)); n++) cur[TEST.moves[n][0]] = TEST.moves[n][1]
  const now = cur.map((d, i) => {
    if (TEST.clue[i]) return { d, colour: C.ink, bold: true }
    return { d, colour: d !== TEST.sol[i] ? guess : mix(guess, C.blue, clamp((moved - TEST.settled.get(i)) / FADE)) }
  })
  if (back > 0) board(ctx, C, L.left, started, C.blue)
  board(ctx, C, L.left, now, C.blue, 1 - back)
  if (carry < 1) outline(ctx, C, L.right, C.ink, 0.14) // the empty place
  if (carry > 0) board(ctx, C, lerpRect(L.left, L.right, carry), now, mix(C.blue, C.green, carry))

  const lcx = L.left.x + (L.s + FADES.length * L.dx) / 2 // the centre of the stack
  const rcx = L.right.x + L.s / 2
  // the line from the stack's label goes to the walker's ball and follows it: the ball of the leading chain. It goes
  // out as the ball comes down to the ring (there it would cross the ring's label, and the Solved label takes over).
  // In the still figure, and so at the start and at the end of the half, it goes to the ball at the random start
  const from = [lcx - 0.12 * L.w, L.labelTop - 3 * m]
  leader(ctx, from, head, C.blue, 1.3 * m, 1 - slow(went, 0.86, 0.95))
  leader(ctx, from, first, C.blue, 1.3 * m, back)
  leader(ctx, [rcx, L.labelTop + L.f1 + 3 + L.f2 - L.f1 - 3 * m], head, C.green, 1.3 * m, solved)
  label(ctx, C, L, lcx, 'Random walker', 'clues clamped', C.blue)
  label(ctx, C, L, rcx, 'Solved', null, C.green, solved)
  // the two names on the surface: over the hump before the well, and left of the ring and of the point where the
  // walker stops on it
  const hump = view.project(0.4, 0.25, reasonEnergy(0.4, 0.25))
  text(ctx, C, 'Noisy descent', hump[0] + 0.02 * L.w, hump[1] - 12 * m - 2 - L.f1 / 2, rgba(C.blue), L.f1, 'center', 500, 3)
  const left = Math.min(...R_RING.map(([u, v]) => view.project(u, v, R_TAU)[0]), at(CHAINS.main.at(-1))[0])
  text(ctx, C, 'Stopping threshold', left - 0.016 * L.w - 11 * m, L.labelTop - 7 * m - L.f1 / 2, rgba(C.green), L.f1, 'right', 500, 3)
}

// --- the figure
function init(fig) {
  const root = fig.querySelector('.sp-fig')
  const button = root?.querySelector('.sp-play')
  const buttonLabel = root?.querySelector('.sp-play-label')
  const status = root?.querySelector('.sp-status')
  const halves = {
    train: { panel: root?.querySelector('.sp-panel-train'), canvas: root?.querySelector('.sp-canvas-train'), draw: drawTrain, L: null, p: 1, drawn: -1 },
    reason: { panel: root?.querySelector('.sp-panel-reason'), canvas: root?.querySelector('.sp-canvas-reason'), draw: drawReason, L: null, p: 1, drawn: -1 },
  }
  for (const half of Object.values(halves)) half.box = half.canvas?.closest('.sp-draw')
  if (![button, buttonLabel, status, ...Object.values(halves).flatMap((half) => [half.panel, half.canvas, half.box])].every(Boolean)) {
    console.warn('speed-figure.js: #fig-overview does not have the markup of speed-figure.html; run tools/import-cram.py again')
    return
  }
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const narrow = matchMedia(NARROW)
  const C = readColours(root)
  for (const node of root.querySelectorAll('.sp-panel-train .sp-num')) node.textContent = `≥${NUMBERS.trainBound.toLocaleString('en-US')}×`
  for (const node of root.querySelectorAll('.sp-panel-reason .sp-num')) node.textContent = `≥${NUMBERS.computeRatio}×`

  let state = 'idle'
  let phase = null // during a play: train | reason
  let tau = 0 // seconds of the play so far
  let raf = 0, then = null

  const setState = (s) => { state = s; root.dataset.spState = s }
  const paint = (half, force = false) => {
    if (!half.L || (!force && half.drawn === half.p)) return
    const ctx = half.canvas.getContext('2d')
    ctx.clearRect(0, 0, half.L.w, half.L.h + 1)
    half.draw(ctx, C, half.L, half.p)
    half.drawn = half.p
  }
  // A canvas fills its box: a composition scaled to the box's width, at the screen's density
  const size = (half) => {
    const width = half.box.getBoundingClientRect().width
    if (!width) return
    const L = COMPOSITION[narrow.matches ? 'narrow' : 'wide']
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    if (half.L === L && half.width === width && half.dpr === dpr) return
    Object.assign(half, { L, width, dpr })
    half.canvas.width = Math.round(width * dpr)
    half.canvas.height = Math.round(((width * L.h) / L.w) * dpr)
    half.canvas.getContext('2d').setTransform((dpr * width) / L.w, 0, 0, (dpr * width) / L.w, 0, 0)
    paint(half, true)
  }

  // Which half plays (null: none), and so which is lighter; .sp-status says it in words to a screen reader
  function setPhase(next) {
    if (phase === next) return
    phase = next
    if (next) root.dataset.spPhase = next; else delete root.dataset.spPhase
    halves.train.panel.toggleAttribute('data-sp-dim', next === 'reason')
    halves.reason.panel.toggleAttribute('data-sp-dim', next === 'train')
    status.textContent = next ? STATUS[next] : ''
  }
  // The play at `tau` seconds: [phase, progress of that half]
  function moment() {
    const stepped = reduced.matches
    const [dTrain, dReason] = stepped ? [PLAY.stills.train.length * PLAY.still, PLAY.stills.reason.length * PLAY.still] : [PLAY.train + PLAY.hold, PLAY.reason + PLAY.hold]
    if (tau >= dTrain + dReason) return [null, 1]
    const [name, t, d] = tau < dTrain ? ['train', tau, dTrain] : ['reason', tau - dTrain, dReason]
    if (stepped) return [name, PLAY.stills[name][Math.min(PLAY.stills[name].length - 1, Math.floor(t / PLAY.still))]]
    return [name, clamp(t / (d - PLAY.hold))]
  }
  function render() {
    const [name, p] = moment()
    setPhase(name)
    for (const [key, half] of Object.entries(halves)) { half.p = key === name ? p : 1; paint(half) }
    return name !== null
  }
  function stop(next) {
    cancelAnimationFrame(raf)
    raf = 0; then = null
    tau = Infinity
    render() // both halves at their end, neither lighter
    setState(next)
    buttonLabel.textContent = next === 'done' ? 'Replay' : 'Play'
  }
  function frame(now) {
    raf = 0
    if (then !== null) tau += Math.min(0.1, (now - then) / 1000) // a long frame counts as 0.1 s at most
    then = now
    if (!render()) return stop('done')
    raf = requestAnimationFrame(frame)
  }
  function play() {
    cancelAnimationFrame(raf)
    tau = 0; then = null
    setState('playing')
    buttonLabel.textContent = 'Stop'
    render()
    raf = requestAnimationFrame(frame)
  }

  // --- wiring: the still figure now, and again when a box's size or the font changes. Each canvas is drawn while
  // the fragment's still shows; then the canvas shows in its place. If a drawing fails, the still stays
  for (const half of Object.values(halves)) size(half)
  for (const half of Object.values(halves)) { half.canvas.hidden = false; half.box.querySelector('.sp-still')?.remove() }
  const sizes = new ResizeObserver(() => { for (const half of Object.values(halves)) size(half) })
  for (const half of Object.values(halves)) sizes.observe(half.box)
  document.fonts?.ready.then(() => { for (const half of Object.values(halves)) paint(half, true) }) // the canvas text, once the site font has loaded
  setState('ready')
  button.addEventListener('click', () => (state === 'playing' ? stop('ready') : play()))
  // a play holds while the figure is off screen
  new IntersectionObserver((seen) => {
    const visible = seen.at(-1).isIntersecting
    if (state !== 'playing') return
    if (visible && !raf) { then = null; raf = requestAnimationFrame(frame) }
    if (!visible && raf) { cancelAnimationFrame(raf); raf = 0 }
  }).observe(root)
}

const fig = document.getElementById('fig-overview')
if (fig) init(fig)
