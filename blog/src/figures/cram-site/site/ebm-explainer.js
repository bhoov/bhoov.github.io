// Two dropdowns, From looping to energy (#what-is-an-energy-based-model, markup in ebm-explainer.html) and How
// does an energy-based model train? (#how-does-an-energy-based-model-train, ebm-training.html), styled by
// ebm-explainer.css: four drawings in all, each a loop that plays while its dropdown is open and on screen.
//
// - The steps (svg.ex-loop): a looped model's state, x(t+1) = p + A (x(t) - p), A a turn and a shrink, so the steps
//   spiral in to p. data-mode="rollout" only runs the steps, which come to rest at the answer. data-mode="bptt" runs
//   them to rest away from the answer, then 2 compares, 3 sends the error back through every step, last to first, and
//   4 updates the weights: p and the turn move, every step moves with them, and the last step ends closer to the answer.
//   No landscape: a looped model need not have one.
// - The landscape (canvas.ex-well): one schematic well, drawn as the post's other landscapes are (speed-figure.js),
//   and steps down it from the input to the answer at its bottom. The steps lie on the path of steepest descent, so each
//   is lower than the last; they shrink as they near the bottom, as the looped model's do.
// - Shaping a landscape (canvas.ex-shape): a flat sheet deforms into wells and hills.
// With reduced motion each drawing shows the end of its loop, still.

const BLUE = '#2f6fb0', GREEN = '#2a7148'
const clamp = (v) => Math.min(1, Math.max(0, v))
const ease = (v) => (v < 0.5 ? 2 * v * v : 1 - (-2 * v + 2) ** 2 / 2)
const lerp = (a, b, m) => [a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m]
const starPoints = ([x, y], outer, inner) => Array.from({ length: 10 }, (_, i) => {
  const r = i % 2 ? inner : outer, a = (Math.PI / 5) * i - Math.PI / 2
  return [x + r * Math.cos(a), y + r * Math.sin(a)]
})
// Times in ms within one loop of the steps
const T = 8, STEP = 260, ROLL = 400

// --- the steps
function loopPanel(svg) {
  const bptt = svg.dataset.mode === 'bptt'
  const stages = [...(svg.parentElement.querySelectorAll('.ex-stages li'))]
  const NS = 'http://www.w3.org/2000/svg'
  const add = (tag, attrs, parent = svg) => {
    const node = document.createElementNS(NS, tag)
    for (const name in attrs) node.setAttribute(name, attrs[name])
    return parent.appendChild(node)
  }
  const START = [22, 118], ANSWER = [216, 100]
  const rollout = (rest, shrink, turn) => {
    const c = Math.cos(turn) * shrink, s = Math.sin(turn) * shrink, points = [START]
    let [x, y] = [START[0] - rest[0], START[1] - rest[1]]
    for (let t = 0; t < T; t++) { [x, y] = [c * x - s * y, s * x + c * y]; points.push([rest[0] + x, rest[1] + y]) }
    return points
  }
  const before = bptt ? rollout([132, 54], 0.72, 0.8) : rollout(ANSWER, 0.6, 0.6)
  const after = bptt ? rollout([165, 72], 0.71, 0.675) : before

  const COMPARE = ROLL + T * STEP + 150, BACK = COMPARE + 800, BSTEP = 240, UPDATE = BACK + T * BSTEP + 250, MORPH = 1300
  const FADE = bptt ? UPDATE + MORPH + 1900 : COMPARE + 2200, LOOP = FADE + 600

  const all = add('g', {})
  const ghost = add('polyline', { points: before.join(' '), fill: 'none', stroke: 'var(--muted)', 'stroke-width': 1, 'stroke-dasharray': '2 3', opacity: 0 }, all)
  const errLine = add('line', { stroke: 'var(--accent)', 'stroke-width': 1.5, 'stroke-dasharray': '3 3', opacity: 0 }, all)
  const errLabel = add('text', { class: 'ex-err-label', 'text-anchor': 'middle', opacity: 0 }, all)
  errLabel.textContent = 'error'
  const segs = before.slice(1).map(() => add('line', { 'stroke-width': 1.75, 'stroke-linecap': 'round' }, all))
  const dots = before.map((_, i) => add('circle', { r: i ? 3 : 4.5, fill: i ? BLUE : '#fff', stroke: BLUE, 'stroke-width': i ? 0 : 1.75 }, all))
  add('polygon', { points: starPoints(ANSWER, 7, 3).map((p) => p.map((v) => v.toFixed(2)).join(',')).join(' '), fill: GREEN }, all)
  const label = (text, x, y) => { add('text', { x, y, 'text-anchor': 'middle' }, all).textContent = text }
  label('input', START[0], START[1] + 20)
  label('answer', ANSWER[0], ANSWER[1] + 22)
  const pulse = add('circle', { r: 5, fill: 'var(--accent)', opacity: 0 }, all)

  function draw(time) {
    const moved = bptt ? ease(clamp((time - UPDATE) / MORPH)) : 0
    const points = before.map((p, i) => lerp(p, after[i], moved))
    const back = bptt ? clamp((time - BACK) / (T * BSTEP)) * T : 0 // how many steps the error has gone back through
    segs.forEach((seg, i) => {
      const shown = clamp((time - ROLL - i * STEP) / STEP), end = lerp(points[i], points[i + 1], shown)
      const lit = back >= T - i ? 1 - moved : 0 // the error has passed this step; the update uses it up
      seg.setAttribute('x1', points[i][0]); seg.setAttribute('y1', points[i][1])
      seg.setAttribute('x2', end[0]); seg.setAttribute('y2', end[1])
      seg.setAttribute('stroke', lit > 0.5 ? 'var(--accent)' : BLUE)
      seg.setAttribute('opacity', shown ? 0.3 + 0.7 * Math.max(lit, moved, !bptt || time < BACK ? 1 : 0) : 0)
      dots[i + 1].setAttribute('opacity', shown >= 1 ? 1 : 0)
      dots[i + 1].setAttribute('fill', bptt && back >= T - 1 - i && moved < 0.5 ? 'var(--accent)' : BLUE)
    })
    points.forEach(([x, y], i) => { dots[i].setAttribute('cx', x); dots[i].setAttribute('cy', y) })

    if (bptt) {
      const last = points[T], reach = clamp((time - COMPARE) / 500), tip = lerp(last, ANSWER, reach), mid = lerp(last, ANSWER, 0.5)
      errLine.setAttribute('x1', last[0]); errLine.setAttribute('y1', last[1])
      errLine.setAttribute('x2', tip[0]); errLine.setAttribute('y2', tip[1])
      errLine.setAttribute('opacity', reach ? 1 : 0)
      errLabel.setAttribute('x', mid[0] + 10); errLabel.setAttribute('y', mid[1] - 8)
      errLabel.setAttribute('opacity', clamp((time - COMPARE - 300) / 300) * (1 - moved))
      if (time >= BACK && back < T) {
        const i = T - 1 - Math.floor(back), at = lerp(points[i + 1], points[i], back % 1)
        pulse.setAttribute('cx', at[0]); pulse.setAttribute('cy', at[1]); pulse.setAttribute('opacity', 1)
      } else pulse.setAttribute('opacity', 0)
      ghost.setAttribute('opacity', 0.7 * clamp((time - UPDATE) / 300))
    }
    all.setAttribute('opacity', 1 - clamp((time - FADE) / 500))
    const stage = time >= FADE ? -1 : time >= UPDATE ? 3 : time >= BACK ? 2 : time >= COMPARE ? 1 : 0
    stages.forEach((li, i) => li.classList.toggle('on', i === stage))
  }
  return { draw, loop: LOOP, still: FADE - 1, done: () => stages.forEach((li) => li.classList.remove('on')) }
}

// --- the landscapes, drawn as the post's other landscapes are (speed-figure.js): a shaded surface E(x, y) over x, y in
// [-1, 1], drawn far to near on a canvas, with the energy axis at the back corner
const N = 40 // quads per side
const Z_AXIS = 0.34 // the height of the energy axis
const gauss = (x, y, c, s) => Math.exp(-((x - c[0]) ** 2 + (y - c[1]) ** 2) / (2 * s * s))
const grid = (f) => {
  const Z = new Float64Array((N + 1) * (N + 1))
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) Z[i * (N + 1) + j] = f((i / N) * 2 - 1, (j / N) * 2 - 1)
  return Z
}

// A canvas that draws a landscape: fit() sizes it and fits the view to `shape` (the landscape at its tallest and deepest)
function landscape(canvas, shape) {
  const css = getComputedStyle(canvas)
  const hex = (v, fallback) => { const m = /^#([0-9a-f]{6})$/i.exec(v.trim()); return m ? [0, 2, 4].map((k) => parseInt(m[1].slice(k, k + 2), 16)) : fallback }
  const C = { ink: hex(css.getPropertyValue('--ink'), [31, 29, 26]), muted: hex(css.getPropertyValue('--muted'), [110, 103, 93]), paper: [255, 255, 255],
    font: css.getPropertyValue('--fig-sans').trim() || 'system-ui, sans-serif' }
  const rgba = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`
  const mix = (a, b, v) => [0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * v)
  const L = { w: 0, h: 0, dpr: 1, view: null }

  // The projection of speed-figure.js, fitted to the landscape and its energy axis
  function makeView(az = -0.62, el = 0.74, zk = 1.15, pad = 8) {
    const [ca, sa] = [Math.cos(az), Math.sin(az)], { w, h } = L
    const raw = (x, y, z) => [x * ca - y * sa, -(x * sa + y * ca) * Math.sin(el) - z * Math.cos(el) * zk]
    const pts = [raw(-1, 1, Z_AXIS + 0.04)]
    for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) pts.push(raw((i / N) * 2 - 1, (j / N) * 2 - 1, 0), raw((i / N) * 2 - 1, (j / N) * 2 - 1, shape[i * (N + 1) + j]))
    const [x0, x1] = [Math.min(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[0]))]
    const [y0, y1] = [Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[1]))]
    const k = Math.min((w - 2 * pad) / (x1 - x0), (h - 2 * pad - 14) / (y1 - y0))
    const ox = (w - k * (x1 - x0)) / 2 - k * x0, oy = (h - 14 - k * (y1 - y0)) / 2 - k * y0
    const order = []
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) order.push([i, j, ((i + 0.5) / N * 2 - 1) * sa + ((j + 0.5) / N * 2 - 1) * ca])
    order.sort((a, b) => b[2] - a[2])
    return { zk, order, project: (x, y, z) => { const [u, v] = raw(x, y, z); return [ox + k * u, oy + k * v] } }
  }

  // Size the canvas to its box; true if that changed it (and so cleared it), null while it has no box
  // bhoov.com/blog change: draw in the canvas's layout size, and take a transform's scale (a slide enlarges the canvas
  // with one) into the resolution, so that the labels grow with the drawing; without a transform this is as before.
  L.fit = () => {
    const shown = canvas.getBoundingClientRect()
    if (!shown.width || !canvas.offsetWidth) return null
    const rect = { width: canvas.offsetWidth, height: canvas.offsetHeight }, dpr = (devicePixelRatio || 1) * (shown.width / rect.width)
    if (rect.width === L.w && rect.height === L.h && dpr === L.dpr) return false
    Object.assign(L, { w: rect.width, h: rect.height, dpr })
    canvas.width = Math.round(L.w * dpr); canvas.height = Math.round(L.h * dpr)
    L.view = makeView()
    return true
  }
  L.project = (x, y, z) => L.view.project(x, y, z)

  // The surface with heights Z (a grid) and the energy axis, on ctx (set to draw in CSS pixels)
  L.paint = (ctx, Z) => {
    const { zk, order, project } = L.view
    const z = (i, j) => Z[i * (N + 1) + j]
    const P = (i, j) => project((i / N) * 2 - 1, (j / N) * 2 - 1, z(i, j))
    const [ax, ay] = project(-1, 1, 0), [, ay1] = project(-1, 1, Z_AXIS)
    ctx.strokeStyle = rgba(C.muted); ctx.lineWidth = 1
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ax, ay1); ctx.lineTo(ax - 3, ay1 + 4); ctx.moveTo(ax, ay1); ctx.lineTo(ax + 3, ay1 + 4); ctx.stroke()
    ctx.font = `400 11px ${C.font}`; ctx.fillStyle = rgba(C.muted); ctx.textAlign = 'right'; ctx.textBaseline = 'middle'
    ctx.fillText('energy', ax - 6, (ay + ay1) / 2)
    const d = 2 / N, light = [-0.45, 0.55, 0.7], ln = Math.hypot(...light)
    ctx.lineWidth = 0.5
    for (const [i, j] of order) {
      const [z00, z10, z01, z11] = [z(i, j), z(i + 1, j), z(i, j + 1), z(i + 1, j + 1)]
      const gx = ((z10 - z00 + z11 - z01) / 2 / d) * zk, gy = ((z01 - z00 + z11 - z10) / 2 / d) * zk
      const shade = clamp((-gx * light[0] - gy * light[1] + light[2]) / Math.hypot(gx, gy, 1) / ln)
      const low = clamp(-(z00 + z11) / 2 / 0.6)
      ctx.fillStyle = rgba(mix(C.paper, C.ink, 0.035 + 0.2 * (1 - shade) + 0.16 * low))
      ctx.strokeStyle = rgba(C.ink, 0.09)
      ctx.beginPath(); ctx.moveTo(...P(i, j)); ctx.lineTo(...P(i + 1, j)); ctx.lineTo(...P(i + 1, j + 1)); ctx.lineTo(...P(i, j + 1)); ctx.closePath()
      ctx.fill(); ctx.stroke()
    }
  }
  // A label with a white halo, so it reads over the surface
  L.tag = (ctx, text, [x, y]) => {
    ctx.font = `400 11px ${C.font}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.strokeText(text, x, y)
    ctx.fillStyle = rgba(C.muted); ctx.fillText(text, x, y)
  }
  return L
}
const star = (ctx, at, colour) => { ctx.fillStyle = colour; ctx.beginPath(); starPoints(at, 7, 3).forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p))); ctx.fill() }

// --- the well: one elliptical well (a narrow and a broad Gaussian, as landscape.js), and the steps down it
const WELL = { c: [0.1, -0.1], sx: 0.62, sy: 0.3, turn: 0.6, depth: 0.55 }
function energy(x, y) {
  const dx = x - WELL.c[0], dy = y - WELL.c[1], c = Math.cos(WELL.turn), s = Math.sin(WELL.turn)
  const q = ((c * dx + s * dy) / WELL.sx) ** 2 + ((-s * dx + c * dy) / WELL.sy) ** 2
  return -WELL.depth * (Math.exp(-q / 2) + 0.35 * Math.exp(-q / 8))
}
// The steps: the path of steepest descent from the input, at points that shrink by DESCENT_SHRINK each step
const DESCENT_START = [-0.75, 0.2], DESCENT_SHRINK = 0.75
const descent = (() => {
  const path = [DESCENT_START], h = 1e-4
  let [x, y] = DESCENT_START
  for (let n = 0; n < 20000; n++) {
    const gx = (energy(x + h, y) - energy(x - h, y)) / 2 / h, gy = (energy(x, y + h) - energy(x, y - h)) / 2 / h
    if (Math.hypot(gx, gy) < 1e-4) break
    x -= 0.002 * gx / Math.hypot(gx, gy, 0.05); y -= 0.002 * gy / Math.hypot(gx, gy, 0.05)
    path.push([x, y])
  }
  const along = [0]
  for (let i = 1; i < path.length; i++) along.push(along[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]))
  const total = along.at(-1), points = []
  for (let k = 0; k <= T; k++) {
    const want = (total * (1 - DESCENT_SHRINK ** k)) / (1 - DESCENT_SHRINK ** T)
    points.push(path[Math.min(path.length - 1, along.findIndex((a) => a >= want - 1e-9))])
  }
  return points
})()
const BOTTOM = descent.at(-1)

function wellPanel(canvas) {
  const SHAPE = grid(energy), L = landscape(canvas, SHAPE)
  const surface = document.createElement('canvas') // the surface, painted once for each size
  const FADE = ROLL + T * STEP + 2400, LOOP = FADE + 600
  let last = 0
  function draw(time) {
    last = time
    const fitted = L.fit()
    if (fitted === null) return
    if (fitted) {
      surface.width = canvas.width; surface.height = canvas.height
      const s = surface.getContext('2d')
      s.setTransform(L.dpr, 0, 0, L.dpr, 0, 0); L.paint(s, SHAPE)
    }
    const ctx = canvas.getContext('2d')
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.drawImage(surface, 0, 0)
    ctx.setTransform(L.dpr, 0, 0, L.dpr, 0, 0)
    const at = ([x, y]) => L.project(x, y, energy(x, y) + 0.012)
    ctx.globalAlpha = 1 - clamp((time - FADE) / 500)
    const bottom = at(BOTTOM), start = at(descent[0])
    star(ctx, bottom, GREEN)
    L.tag(ctx, 'answer', [bottom[0] + 10, bottom[1] + 18])
    ctx.lineWidth = 1.75; ctx.lineCap = 'round'; ctx.strokeStyle = BLUE
    for (let i = 0; i < T; i++) {
      const shown = clamp((time - ROLL - i * STEP) / STEP)
      if (!shown) break
      const a = at(descent[i]), b = at(lerp(descent[i], descent[i + 1], shown))
      ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke()
      if (shown >= 1) { ctx.fillStyle = BLUE; ctx.beginPath(); ctx.arc(...at(descent[i + 1]), 3, 0, 2 * Math.PI); ctx.fill() }
    }
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(...start, 4.5, 0, 2 * Math.PI); ctx.fill(); ctx.stroke()
    L.tag(ctx, 'input', [start[0], start[1] - 14])
    ctx.globalAlpha = 1
  }
  new ResizeObserver(() => draw(last)).observe(canvas)
  return { draw, loop: LOOP, still: FADE - 1, done: () => {} }
}

// --- shaping a landscape: a flat sheet deforms into wells of different depths, with hills between them. Which states
// training lowers and which it raises is left to How CRAM works (#fig-summary)
const DIPS = [[-0.5, 0.35, 1], [0.42, 0.42, 0.75], [0, -0.45, 0.9]] // x, y and relative depth
const HILLS = [[-0.2, 0.56], [0.72, 0.63], [0.3, -0.24], [-0.55, -0.3]]
const shaped = (x, y) => -0.42 * DIPS.reduce((e, [cx, cy, d]) => e + d * (gauss(x, y, [cx, cy], 0.2) + 0.3 * gauss(x, y, [cx, cy], 0.4)), 0)
  + 0.3 * HILLS.reduce((e, c) => e + gauss(x, y, c, 0.15), 0)

function shapePanel(canvas) {
  const SHAPED = grid(shaped), L = landscape(canvas, SHAPED), Z = new Float64Array(SHAPED.length)
  const GROW = 700, GROWN = GROW + 2600, FADE = GROWN + 1900, LOOP = FADE + 600
  let last = 0
  function draw(time) {
    last = time
    if (L.fit() === null) return
    const amp = ease(clamp((time - GROW) / (GROWN - GROW)))
    for (let k = 0; k < Z.length; k++) Z[k] = amp * SHAPED[k]
    const ctx = canvas.getContext('2d')
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.setTransform(L.dpr, 0, 0, L.dpr, 0, 0)
    ctx.globalAlpha = 1 - clamp((time - FADE) / 500)
    L.paint(ctx, Z)
    ctx.globalAlpha = 1
  }
  new ResizeObserver(() => draw(last)).observe(canvas)
  return { draw, loop: LOOP, still: FADE - 1, done: () => {} }
}

// --- in each dropdown, each drawing plays from the start when the dropdown opens, and only while it is open and on screen
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
for (const details of document.querySelectorAll('details.cram-explainer')) {
  // bhoov.com/blog change: on a slide (a SiteFigure in the deck), each drawing plays once from the start each time its
  // slide is shown (SiteFigure sends toggle then), and holds the last frame before its fade; a click on it plays it again.
  const onSlide = !!details.closest('.slide')
  // With SiteFigure steps={1} (a hidden .cram-step beside the figure), the deck's click plays the drawing: the slide comes
  // with it on its first frame, its click plays it once, and arriving after the click (from a later slide) shows its end.
  const marks = onSlide ? [...(details.closest('.cram-slide')?.querySelectorAll(':scope > .cram-step') ?? [])] : []
  const els = [...details.querySelectorAll('.ex-loop, .ex-well, .ex-shape')]
  const panels = els.map((el) => (el.matches('.ex-loop') ? loopPanel : el.matches('.ex-well') ? wellPanel : shapePanel)(el))
  const seen = new Set()
  let frame = 0, began = 0
  const tick = (now) => {
    const t = now - began
    panels.forEach((panel, i) => seen.has(els[i]) && panel.draw(onSlide ? Math.min(t, panel.still) : t % panel.loop))
    if (onSlide && panels.every((panel) => t >= panel.still)) return // played once: hold the last frame
    frame = requestAnimationFrame(tick)
  }
  const sync = () => {
    cancelAnimationFrame(frame)
    if (!details.open) return
    if (reduced) { panels.forEach((panel) => { panel.draw(panel.still); panel.done() }); return }
    if (seen.size) frame = requestAnimationFrame(tick)
  }
  els.forEach((el) => new IntersectionObserver(([e]) => { e.isIntersecting ? seen.add(el) : seen.delete(el); sync() }).observe(el))
  details.addEventListener('toggle', () => { if (marks.length) return; began = performance.now(); sync() })
  // On a slide, faint Play and Reset buttons stand beside each drawing (styled in cram-site.css): Play plays it once
  // from the start, Reset stops it on its first frame. A click on the drawing itself also plays it.
  if (marks.length) {
    const slide = details.closest('.slide')
    let last = '', wasActive = false
    const syncClick = () => {
      const active = slide.classList.contains('active'), clicked = marks.every((m) => m.classList.contains('shown'))
      const state = active + ':' + clicked
      if (state === last) return
      last = state
      const arrived = active && !wasActive
      wasActive = active
      cancelAnimationFrame(frame)
      if (!active) return
      if (!clicked) { panels.forEach((panel) => { panel.draw(0) }); return }
      if (arrived || reduced) { panels.forEach((panel) => { panel.draw(panel.still) }); return }
      began = performance.now(); sync()
    }
    const watch = new MutationObserver(syncClick)
    for (const el of [slide, ...marks]) watch.observe(el, { attributes: true, attributeFilter: ['class'] })
    syncClick()
  }
  if (onSlide) {
    const play = () => { began = performance.now(); sync() }
    const reset = () => { cancelAnimationFrame(frame); panels.forEach((panel) => panel.draw(0)) }
    els.forEach((el) => {
      el.style.cursor = 'pointer'
      el.title = 'Click to play again'
      el.addEventListener('click', play)
      const bar = document.createElement('div')
      bar.className = 'ex-replay'
      bar.innerHTML = '<button type="button" data-act="play" title="Play" aria-label="Play">▶</button><button type="button" data-act="reset" title="Reset" aria-label="Reset">↺</button>'
      bar.addEventListener('click', (event) => {
        const act = event.target.closest('button')?.dataset.act
        if (act === 'play') play()
        if (act === 'reset') reset()
      })
      el.parentElement.append(bar)
    })
  }
  panels.forEach((panel) => panel.draw(0))
}
