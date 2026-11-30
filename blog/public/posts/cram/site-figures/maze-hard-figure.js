// The CRAM post's Maze-Hard figure (#fig-maze-hard; markup in maze-hard-figure.html, styles in maze-hard-figure.css).
// One Maze-Hard test maze and two plots of its search, one per phase. The search is real: puzzles-engine.js runs the paper's
// Maze-Hard model (CRAM+z, recipe CHE8-mu, seed 0) on the weights in puzzles/maze-hard.json, here on the page's thread
// (one search takes about 30 ms). It is deterministic, so a maze replays the same way.
//   Phase 1, hidden relaxation: the hidden layer (one neuron z per open cell) settles from z = 0 (about 130 Jacobi steps):
//      the maze is tinted purple by z, darker nearer the goal G, spreading out from G as the layer settles. Its plot draws
//      the number of hidden neurons not yet at their fixed point (to the stop test's tolerance), not the hidden energy E_z: E_z reaches its
//      minimum to machine precision after one step, because z falls by a factor of about 4e8 per step away from G
//      (tools/check-cram-puzzles.mjs checks this against Python), so a plot of it would be flat.
//   Phase 2, visible relaxation: the visible cells start on and follow the damped descent until the rounded board is a
//      fixed point (tested every 16 steps): blue cells are on; at the stop the path is green. Its plot draws their energy.
//   S and G are drawn as letters, from the maze's tokens (2: S, 3: G).
// Play (top left) and a click on the maze play the search; the shuffle button draws another maze from the pool and shows
// it unsolved. Nothing plays by itself. Data and code load when the figure nears the viewport; an animation frame is
// requested only while the search plays on screen. With prefers-reduced-motion it plays as still steps.
// Before the script has its data (and without JavaScript) the figure is the still in maze-hard-figure.html.
//
// State for checks, on .mh-fig: data-mh-state (idle | playing | done) and the class mh-live once the script runs it.

// Version of the files loaded with this script; tools/check-cram-puzzles.mjs checks it (the hash of the engine, worker,
// drawing module and data files, as puzzles-figure.js's VERSION)
const VERSION = '92ad0df380'
const SETTLE_SECONDS = 1.6 // the hidden layer's settle, played back
const HOLD_SECONDS = 0.35 // a short rest between the phases
const TAIL = 0.3 // each phase's plot runs on past its stop by this share of its steps, at the same rate: the state rests at its fixed point
const FLOW_SECONDS = 2.4 // the answers' descent, played back
const STILLS = [0, 0.25, 0.5, 0.75, 1] // with reduced motion: the moments of each phase shown as still steps
const STILL_SECONDS = 0.6
const SHUFFLE_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7h3.5c2 0 3.2.9 4.3 2.5l2.4 5c1.1 1.6 2.3 2.5 4.3 2.5H21"/><path d="M18.5 14.5 21 17l-2.5 2.5"/><path d="M3 17h3.5c1.3 0 2.3-.4 3.1-1.1"/><path d="M14.4 8.1c.8-.7 1.8-1.1 3.1-1.1H21"/><path d="M18.5 4.5 21 7l-2.5 2.5"/></svg>'

async function init(root) {
  const base = new URL('.', import.meta.url)
  const D = await import(new URL(`puzzles-draw.js?v=${VERSION}`, base).href)
  const fig = root.querySelector('.mh-fig')
  const status = fig.querySelector('.mh-status')
  const playBtn = fig.querySelector('.mh-play')
  const panel = fig.querySelector('.mh-panel')
  const canvas = fig.querySelector('.mh-canvas')
  const note = fig.querySelector('.mh-note')
  const plot1 = fig.querySelector('.mh-plot-1'), plot2 = fig.querySelector('.mh-plot-2')
  const phase1 = fig.querySelector('.mh-phase-1'), phase2 = fig.querySelector('.mh-phase-2')
  let C = D.readColours(fig)
  let data = null, E = null, model = null, hit = null
  let index = 0, traj = null, shown = null, state = 'ready' // ready | playing | solved | failed
  let play = null, raf = 0, visible = false, lastT = 0
  const cache = new Map()
  const item = () => data.pool[index]

  // the hidden layer as a tint in [0, 1]: 1 at G, falling linearly in psi to 0 at the farthest cell it reaches (the
  // settled range); -1 where it has not reached
  function field(psi, final) {
    let lo = Infinity, hi = -Infinity
    for (const v of final) if (Number.isFinite(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v) }
    return Array.from(psi, (v) => (Number.isFinite(v) ? 1 - (v - lo) / (hi - lo || 1) : -1))
  }
  function draw() {
    const { ctx, w } = D.fit(canvas)
    const it = item()
    let f = null, board = null, solved = false
    if (shown?.phase === 'settle') f = field(shown.psi, traj.settle.psi)
    else if (shown) { f = field(traj.settle.psi, traj.settle.psi).map((v) => (v < 0 ? v : v * 0.45)); board = shown.board; solved = shown.solved }
    D.drawMaze(ctx, C, w, it, board, solved, f, true)
    hit.setAttribute('aria-label', `Maze-Hard test maze ${it.id + 1} of ${data.test_size}, 30 by 30 cells: ${state === 'solved' ? `solved after the hidden layer settled in ${traj.settle.steps} steps and the answers in ${traj.moves}` : state === 'failed' ? 'not solved' : state === 'playing' ? 'being solved' : 'unsolved'}. Activate to play it.`)
  }
  function writeNote() {
    const it = item()
    note.innerHTML = state === 'solved' ? `<b class="pz-ok">Solved</b>: phase 1 took ${D.fmt(traj.settle.steps)} steps,<br>phase 2 took ${D.fmt(traj.moves)} steps`
      : state === 'failed' ? `<b class="pz-fail">Not solved</b> in ${D.fmt(traj.moves)} phase-2 steps`
        : state === 'playing' && shown?.phase === 'settle' ? `<b class="mh-p1">Phase 1</b>: step ${D.fmt(shown.t)} of ${D.fmt(traj.settle.steps)}<br>&nbsp;`
          : state === 'playing' ? `Phase 1 done in ${D.fmt(traj.settle.steps)} steps.<br><b class="mh-p2">Phase 2</b>: step ${D.fmt(shown.t)} of ${D.fmt(traj.moves)}`
            : `Test maze ${it.id + 1} of ${D.fmt(data.test_size)}<br>30 × 30 cells, S start, G goal`
  }
  // the two phases' plots: phase 1 the hidden neurons not yet at their fixed point per hidden step (purple), phase 2 the visible
  // cells' energy per visible step (blue, green dot at the stop); the phase that plays is at full strength, the other faint
  function drawPlot() {
    const settle = shown?.phase === 'settle', flow = shown?.phase === 'flow'
    // each trace runs on past its stop: phase 1 with every neuron at its fixed point (0 not settled), phase 2 with the
    // energies of the descent's further steps (puzzles-engine.js, tail)
    const tail1 = traj ? Math.ceil(traj.settle.steps * TAIL) : 0
    const s1 = traj && shown ? { trace: { t: Float64Array.from({ length: traj.settle.away.length + tail1 }, (_, k) => k + 1), E: Float64Array.from({ length: traj.settle.away.length + tail1 }, (_, k) => traj.settle.away[k] ?? 0) }, chains: 1, winner: 0, moves: traj.settle.steps + tail1 } : null
    const s2 = traj ? { ...traj, moves: traj.moves + traj.tail.length, trace: { t: Float64Array.from([...traj.trace.t, ...Array.from(traj.tail, (_, k) => traj.moves + k + 1)]), E: Float64Array.from([...traj.trace.E, ...traj.tail]) } } : null
    const at = shown ? (state === 'solved' || state === 'failed' ? Infinity : shown.tp ?? shown.t) : 0
    D.energyPlot(plot1, C, {
      title: 'Phase 1: hidden relaxation', titleColour: C.field, colour: C.field, yLabel: 'neurons not settled', xLabel: 'hidden update step',
      tr: s1, upto: settle ? at : flow ? Infinity : 0, marker: settle && at < traj.settle.steps, end: flow || state === 'solved' || (settle && at >= traj.settle.steps) ? 'solved' : null, endAt: traj?.settle.steps, endColour: C.field,
      hint: ['Press Play, or click the maze'],
    })
    D.energyPlot(plot2, C, {
      title: 'Phase 2: visible relaxation', titleColour: C.blue, xLabel: 'visible update step',
      tr: flow ? s2 : null, upto: flow ? at : 0, marker: flow && state === 'playing' && at < traj.moves, end: state === 'solved' || state === 'failed' ? state : flow && at >= traj.moves ? (traj.solved ? 'solved' : 'failed') : null, endAt: traj?.moves,
      hint: settle ? ['Starts when phase 1 has settled'] : ['Press Play, or click the maze'],
    })
    if (settle) { delete phase1.dataset.mhDim; phase2.dataset.mhDim = '' } else if (flow && state === 'playing') { phase1.dataset.mhDim = ''; delete phase2.dataset.mhDim } else { delete phase1.dataset.mhDim; delete phase2.dataset.mhDim }
    plot1.setAttribute('aria-label', s1 ? `Phase 1, hidden relaxation: the number of hidden neurons not yet at their fixed point, against hidden update step; it falls to 0 at step ${traj.settle.steps}.` : 'Phase 1 plot: nothing has played yet.')
    plot2.setAttribute('aria-label', flow ? `Phase 2, visible relaxation: energy of the visible cells against visible update step, ${state === 'solved' ? `stopped at step ${traj.moves}` : `shown up to step ${shown.t} of ${traj.moves}`}.` : 'Phase 2 plot: nothing has played yet.')
  }
  const redraw = () => { draw(); writeNote(); drawPlot() }
  const announce = (s) => { status.innerHTML = s.replace(/^([^:]+:)/, '<b>$1</b>') }
  function setState(s) {
    state = s
    fig.dataset.mhState = s === 'playing' ? 'playing' : s === 'ready' ? 'idle' : 'done'
    playBtn.querySelector('.mh-play-label').textContent = s === 'playing' ? 'Stop' : 'Play'
    playBtn.setAttribute('aria-label', s === 'playing' ? 'Stop the Maze-Hard search' : 'Play the Maze-Hard search')
  }
  function solve() {
    if (!cache.has(index)) cache.set(index, E.solve(model, data.pool[index], { maxFrames: 240 }))
    return cache.get(index)
  }

  function start() {
    traj = solve()
    setState('playing')
    play = { clock: 0 }
    shown = { phase: 'settle', t: 0, psi: new Float64Array(900).fill(Infinity) }
    redraw()
    announce('Phase 1: hidden relaxation. The hidden neurons settle.')
    lastT = performance.now()
    if (!raf) raf = requestAnimationFrame(tick)
  }
  function stop(why) {
    play = null
    cancelAnimationFrame(raf); raf = 0
    if (why === 'reset') { shown = null; setState('ready') } else setState('ready')
    redraw()
  }
  function tick() {
    raf = 0
    if (!play || !visible) return
    const now = performance.now()
    play.clock += Math.min(0.1, (now - lastT) / 1000)
    lastT = now
    const still = D.reduced()
    const [s1, s2] = still ? [STILLS.length * STILL_SECONDS, STILLS.length * STILL_SECONDS] : [SETTLE_SECONDS * (1 + TAIL), FLOW_SECONDS * (1 + TAIL)]
    const run = still ? 1 : 1 + TAIL   // the share of each phase's playback that passes its stop is the tail
    const hold = still ? 0 : HOLD_SECONDS
    const step = (u) => (still ? STILLS[Math.min(STILLS.length - 1, Math.floor(u * STILLS.length))] : u)
    if (play.clock < s1 + hold) {
      const f = traj.settle.frames
      const u = step(Math.min(1, play.clock / s1)) * run   // 1 at the stop, more in the tail and the rest after it
      const k = Math.min(f.length - 1, Math.floor(Math.min(1, u) * (f.length - 1)))
      shown = { phase: 'settle', t: f[k].t, tp: u * traj.settle.steps, psi: f[k].psi }
    } else if (play.clock < s1 + hold + s2) {
      const tp = step((play.clock - s1 - hold) / s2) * run * traj.moves
      const t = Math.min(tp, traj.moves)
      const fr = traj.frames
      let lo = 0, hi = fr.length - 1
      while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (fr[mid].t <= t) lo = mid; else hi = mid - 1 }
      if (shown?.phase !== 'flow') announce('Phase 2: visible relaxation. The visible cells turn off until the path is left.')
      shown = { phase: 'flow', t: fr[lo].t, tp, board: Array.from(fr[lo].boards), solved: false }
    } else {
      play = null
      shown = { phase: 'flow', t: traj.moves, board: traj.board, solved: traj.solved }
      setState(traj.solved ? 'solved' : 'failed')
      redraw()
      announce(traj.solved ? `Maze-Hard: solved. Phase 1 took ${traj.settle.steps} steps, phase 2 ${traj.moves}.` : 'Maze-Hard: not solved.')
      return
    }
    redraw()
    raf = requestAnimationFrame(tick)
  }

  // the controls, once the data are here (before that the still shows, with no control that would do nothing)
  function enhance() {
    hit = document.createElement('button')
    hit.type = 'button'
    hit.className = 'mh-hit'
    const old = fig.querySelector('.mh-hit')
    hit.append(...old.childNodes)
    old.replaceWith(hit)
    hit.addEventListener('click', () => { stop(); start() })
    const shuffle = document.createElement('button')
    shuffle.type = 'button'
    shuffle.className = 'mh-shuffle'
    shuffle.setAttribute('aria-label', 'Another Maze-Hard test maze')
    shuffle.innerHTML = SHUFFLE_ICON
    shuffle.addEventListener('click', () => {
      stop('reset')
      index = (index + 1 + Math.floor(Math.random() * (data.pool.length - 1))) % data.pool.length
      traj = null; shown = null; setState('ready'); redraw()
      announce('Maze-Hard: another maze from the test set, unsolved.')
    })
    panel.prepend(shuffle)

    // the word "shuffle" in the caption becomes a button that does the same
    const word = document.querySelector('#fig-maze-hard [data-shuffle]')
    if (word) {
      const b = document.createElement('button')
      b.type = 'button'; b.className = 'cram-cap-shuffle'; b.innerHTML = SHUFFLE_ICON + word.textContent
      b.setAttribute('aria-label', 'Another Maze-Hard test maze')
      b.addEventListener('click', () => shuffle.click())
      word.replaceWith(b)
    }
    playBtn.hidden = false
    playBtn.addEventListener('click', () => { if (state === 'playing') { stop(); announce('Stopped.') } else start() })
    status.textContent = ''
    fig.classList.add('mh-live')
  }

  async function load() {
    const [json, eng] = await Promise.all([
      fetch(new URL(`puzzles/maze-hard.json?v=${VERSION}`, base)).then((r) => { if (!r.ok) throw new Error(r.status); return r.json() }),
      import(new URL(`puzzles-engine.js?v=${VERSION}`, base).href),
    ])
    data = json; E = eng; model = E.build(json)
    enhance()
    setState('ready')
    redraw()
    syncSlide() // bhoov.com/blog change: the slide may have been shown, and clicked, before the data came
  }

  // bhoov.com/blog change: on a slide of the deck, a click of the deck plays the search (SiteFigure.astro steps={1} puts
  // a hidden .cram-step beside the figure, which bloggie/lib/slides.js marks .shown): the slide comes with the maze
  // unsolved, its click plays it, and going back a click or leaving the slide stops it. Play and a click on the maze
  // still work as on the post.
  const deckSlide = root.closest('.slide')
  const marks = deckSlide ? [...root.parentElement.querySelectorAll(':scope > .cram-step')] : []
  let stage = null
  function syncSlide() {
    if (!marks.length || !data) return
    const now = deckSlide.classList.contains('active') ? marks.filter((m) => m.classList.contains('shown')).length : -1
    if (now === stage) return
    stage = now
    stop('reset')
    redraw()
    if (now >= 1) start()
  }
  if (marks.length) {
    const watch = new MutationObserver(syncSlide)
    for (const el of [deckSlide, ...marks]) watch.observe(el, { attributes: true, attributeFilter: ['class'] })
  }
  let started = false
  new IntersectionObserver((es) => {
    if (!started && es.some((e) => e.isIntersecting)) {
      started = true
      load().catch((e) => { console.error('maze-hard figure:', e); if (!fig.classList.contains('mh-live')) status.textContent = 'A still: one search, run with this figure’s code. The model could not be loaded to run here.' })
    }
  }, { rootMargin: '600px 0px' }).observe(fig)
  new IntersectionObserver((es) => {
    visible = es.some((e) => e.isIntersecting)
    if (visible && play && !raf) { lastT = performance.now(); raf = requestAnimationFrame(tick) }
  }).observe(fig)
  let resized = 0
  new ResizeObserver(() => { if (!data) return; cancelAnimationFrame(resized); resized = requestAnimationFrame(() => { C = D.readColours(fig); redraw() }) }).observe(fig)
}

// bhoov.com/blog change: the slide editor (npm run dev) redraws a changed slide from the server's render, which brings
// a new copy of this figure that no script has started, and it would show its still: start each new copy too.
const started = new WeakSet()
const start = (root) => {
  if (!root || started.has(root)) return
  started.add(root)
  Promise.resolve(document.fonts?.ready).then(() => init(root)).catch((e) => console.error('maze-hard figure:', e))
}
start(document.getElementById('fig-maze-hard'))
new MutationObserver(() => start(document.getElementById('fig-maze-hard'))).observe(document.body, { childList: true, subtree: true })
