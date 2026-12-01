// The CRAM post's puzzles figure (#fig-puzzles; markup in puzzles-figure.html, styles in puzzles-figure.css).
// Four panels, one per task of the paper (Sudoku-Extreme, Maze-Unique, N-Queens 8 x 8, graph colouring with 10
// vertices), each a puzzle from the task's test set, and one energy plot under them for the puzzle that plays.
// The searches are real: puzzles-worker.js runs puzzles-engine.js, the port of the paper's Python searches, on the
// trained weights in puzzles/<task>.json. A search runs to its stop first; then its recorded trajectory plays back at a
// readable pace (a long search shows only some of its updates). Each puzzle has a fixed seed, so it replays the same
// way until it is shuffled.
//
// Play runs the four puzzles in turn, left to right (on a phone, it also moves the cards); the panels that do not play
// are faint. A click on a panel plays that puzzle again and stops anything else. The shuffle button of a panel draws
// another puzzle from the task's pool and shows it unsolved; it does not play it. Nothing plays by itself.
// The data are fetched, and the worker started, when the figure comes near the viewport. An animation frame is
// requested only while a puzzle plays on screen. With prefers-reduced-motion a puzzle plays as five still steps.
//
// State for checks, on .pz-fig: data-pz-state (idle | playing | done) and data-pz-sequence (Play is running); on each .pz-panel: data-pz-status
// (loading | ready | searching | playing | paused | solved | failed).

// bhoov.com/blog change: the drawing module, the engine, the worker and the four data files are imported, so that the
// build bundles them (the site loads them by URL, with a version query). The deck's offline download, one HTML file
// opened from disk, can then hold them: a page opened from disk can fetch no file and start no worker from a file.
import * as Draw from './puzzles-draw.js'
import * as Engine from './puzzles-engine.js'
import PuzzlesWorker from './puzzles-worker.js?worker&inline'
import sudokuData from './puzzles/sudoku.json'
import mazeData from './puzzles/maze.json'
import nqueensData from './puzzles/nqueens.json'
import coloringData from './puzzles/coloring.json'
const DATA = { sudoku: sudokuData, maze: mazeData, nqueens: nqueensData, coloring: coloringData }
const TASKS = ['sudoku', 'maze', 'nqueens', 'coloring']
const SECONDS = { sudoku: 2.5, maze: 2.5, nqueens: 3, coloring: 3 } // the length of a playback, at most (author: Sudoku and maze fast)
const STEP_SECONDS = 0.35 // and at most this long per update shown (short searches)
const STILLS = [0, 0.25, 0.5, 0.75, 1] // with reduced motion: the moments of a search shown as still steps
const STILL_SECONDS = 0.8
const NAMES = { sudoku: 'Sudoku-Extreme', maze: 'Maze-Unique', nqueens: 'N-Queens', coloring: 'Graph colouring' }
const STOP_RULE = {
  sudoku: 'stops when a chain’s energy reaches the fitted threshold',
  maze: 'stops when no single-cell change lowers the energy',
  nqueens: 'stops when every free cell holds its lower-energy state by a fitted margin',
  coloring: 'stops when every pair and vertex term is within its fitted threshold',
}
const SHUFFLE_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7h3.5c2 0 3.2.9 4.3 2.5l2.4 5c1.1 1.6 2.3 2.5 4.3 2.5H21"/><path d="M18.5 14.5 21 17l-2.5 2.5"/><path d="M3 17h3.5c1.3 0 2.3-.4 3.1-1.1"/><path d="M14.4 8.1c.8-.7 1.8-1.1 3.1-1.1H21"/><path d="M18.5 4.5 21 7l-2.5 2.5"/></svg>'

// the shared drawing (puzzles-draw.js), loaded before init
let fmt, reduced, phone, rgba, readColours, fit, text, drawSudoku, drawMaze, drawQueens, drawGraph, energyPlot

// ================================================================================== the figure
function init(root) {
  const fig = root.querySelector('.pz-fig')
  const playBtn = fig.querySelector('.pz-play')
  const status = fig.querySelector('.pz-status')
  const row = fig.querySelector('.pz-row')
  const dots = [...fig.querySelectorAll('.pz-dots span')]
  const plot = fig.querySelector('.pz-plot')
  const panels = TASKS.map((task) => {
    const el = fig.querySelector(`.pz-panel[data-task="${task}"]`)
    return { task, el, hit: el.querySelector('.pz-hit'), canvas: el.querySelector('.pz-canvas'), note: el.querySelector('.pz-note'),
      index: 0, status: 'loading', shown: null, traj: null, progress: 0 }
  })
  let live = false
  let C = readColours(fig)
  let data = null, engine = null, worker = null
  const cache = new Map() // `${task}:${index}` -> Promise of the trajectory
  const waiting = new Map() // key -> { resolve, panel }
  let visible = false, raf = 0, lastT = 0
  let play = null // { panel, traj, clock, duration, sequence: bool }
  let sequence = null // the panels left to play after the current one (Play)
  let plotOf = null // the panel whose trajectory the plot shows

  const item = (p) => data[p.task].pool[p.index]
  const seedOf = (p) => engine.seedFor(p.task, item(p).id)
  const setStatus = (p, s) => { p.status = s; p.el.dataset.pzStatus = s }

  // ---------------------------------------------------------------- the searches
  function trajectory(p) {
    const key = `${p.task}:${p.index}`
    if (!cache.has(key)) {
      cache.set(key, new Promise((resolve) => {
        const msg = { type: 'solve', key, task: p.task, index: p.index, seed: seedOf(p) }
        if (worker) { waiting.set(key, { resolve }); worker.postMessage(msg) }
        else setTimeout(() => { const m = engine.build(data[p.task]); resolve(engine.solve(m, m.pool[p.index], { seed: msg.seed, chains: engine.CHAINS[p.task], budget: engine.BUDGET[p.task] })) }, 0)
      }))
    }
    return cache.get(key)
  }
  async function start() {
    engine = Engine // bhoov.com/blog change: imported (above), not loaded by URL
    data = Object.fromEntries(TASKS.map((t) => [t, DATA[t]]))
    try {
      worker = new PuzzlesWorker()
      worker.onmessage = ({ data: m }) => {
        const w = waiting.get(m.key)
        if (!w) return
        if (m.type === 'progress') { for (const p of panels) if (`${p.task}:${p.index}` === m.key && p.status === 'searching') { p.progress = m.moves; note(p) } return }
        waiting.delete(m.key); w.resolve(m.result)
      }
      worker.onerror = () => { // finish the searches it had on the page's own thread
        worker = null
        for (const [key, w] of waiting) {
          const [task, index] = key.split(':')
          setTimeout(() => { const m = engine.build(data[task]); w.resolve(engine.solve(m, m.pool[+index], { seed: engine.seedFor(task, m.pool[+index].id), chains: engine.CHAINS[task], budget: engine.BUDGET[task] })) }, 0)
        }
        waiting.clear()
      }
      worker.postMessage({ type: 'init', data })
    } catch { worker = null }
    enhance()
    for (const p of panels) { setStatus(p, 'ready'); p.shown = null; draw(p); note(p) }
    drawPlot()
    for (const p of panels) trajectory(p) // solve the four puzzles now, in order, so that Play starts at once
    if (deckSlide) syncSlide() // bhoov.com/blog change: the slide may have been shown, and clicked, before the data came
  }

  // ---------------------------------------------------------------- drawing
  function draw(p) {
    const { ctx, w } = fit(p.canvas)
    if (!data) { text(ctx, C, 'Loading…', w / 2, w / 2, rgba(C.muted), 12, 'center'); return }
    const it = item(p)
    const board = p.shown ? p.shown.board : null
    const solved = p.shown?.solved ?? false
    if (p.task === 'sudoku') drawSudoku(ctx, C, w, it, board, solved)
    else if (p.task === 'maze') drawMaze(ctx, C, w, it, board, solved)
    else if (p.task === 'nqueens') drawQueens(ctx, C, w, it, board, solved, engine.queensAttacked)
    else drawGraph(ctx, C, w, it, board, solved, engine.coloringConflicts, engine.pairsOf, data.coloring.model.n)
    p.hit.setAttribute('aria-label', `${describe(p)} Activate to play it.`)
  }
  function describe(p) {
    const it = item(p)
    const what = { sudoku: () => `Sudoku-Extreme test puzzle ${fmt(it.id - 9999)} of 412,786, ${[...it.puzzle].filter((c) => c !== '0').length} clues`,
      maze: () => `Maze-Unique test maze ${it.id + 1} of 1,000, 30 by 30 cells`,
      nqueens: () => `N-Queens 8 by 8 test puzzle with ${[...it.givens].filter((c) => c === '1').length} given queens`,
      coloring: () => `Graph-colouring test graph with ${data.coloring.model.n} vertices and ${[...it.edges].filter((c) => c === '1').length} edges, 3 colours` }[p.task]()
    const state = p.status === 'solved' ? `solved by the search after ${fmt(p.traj.moves)} updates`
      : p.status === 'failed' ? `not solved within ${fmt(p.traj.moves)} updates`
        : p.status === 'playing' ? 'being solved' : p.status === 'paused' ? 'paused part way' : 'unsolved'
    return `${what}: ${state}.`
  }
  function note(p) {
    const it = data ? item(p) : null
    let html = '&nbsp;'
    if (p.status === 'searching') html = `Searching… ${fmt(p.progress)} updates`
    else if (p.status === 'playing' && p.shown) html = `Update ${fmt(p.shown.t)} of ${fmt(p.traj.moves)}${p.traj.frameStride > 1 ? `<br>1 in ${fmt(p.traj.frameStride)} shown` : ''}`
    else if (p.status === 'paused' && p.shown) html = `Paused at update ${fmt(p.shown.t)}`
    else if (p.status === 'solved') html = `<b class="pz-ok">Solved</b> after ${fmt(p.traj.moves)} updates${p.task === 'sudoku' ? '<br>per chain, 4 chains' : p.traj.chains > 1 ? `<br>first of ${p.traj.chains} chains to stop` : ''}`
    else if (p.status === 'failed') html = `<b class="pz-fail">Not solved</b> in ${fmt(p.traj.moves)} updates`
    else if (it) html = { sudoku: () => `Test puzzle ${fmt(it.id - 9999)} of 412,786<br>${[...it.puzzle].filter((c) => c !== '0').length} clues`,
      maze: () => `Test maze ${it.id + 1} of 1,000<br>30 × 30 cells`,
      nqueens: () => `${[...it.givens].filter((c) => c === '1').length} queens given<br>${it.solutions} solution${it.solutions > 1 ? 's' : ''}`,
      coloring: () => `Test graph ${it.id + 1} of ${data.coloring.test_size}<br>${data.coloring.model.n} vertices, ${[...it.edges].filter((c) => c === '1').length} edges, 3 colours` }[p.task]()
    p.note.innerHTML = html
  }

  // the energy plot: energy against update step for the trajectory of `plotOf`, up to the shown update
  function drawPlot() {
    const p = plotOf
    const tr = p?.traj
    energyPlot(plot, C, {
      title: 'Energy of active search', // fixed (author): the active panel names the puzzle
      rule: p ? `It ${STOP_RULE[p.task]}.` : null, tr, upto: p?.shown ? p.shown.t : 0,
      end: p && (p.status === 'solved' || p.status === 'failed') ? p.status : null,
      hint: p?.status === 'searching' ? ['Searching…'] : plot.clientWidth > 540 ? ['Press Play, or click a puzzle, to see its energy fall during the search.'] : ['Press Play, or click a puzzle,', 'to see its energy fall during the search.'],
    })
    if (!tr) return
    const c = tr.chains, upto = p.shown ? p.shown.t : 0
    plot.setAttribute('aria-label', `Energy against update step for the ${NAMES[p.task]} search: ${c} chain${c > 1 ? 's' : ''}, `
      + `${p.status === 'solved' ? `stopped at update ${fmt(tr.moves)} at energy ${tr.energy.toFixed(2)}` : p.status === 'failed' ? `not stopped within ${fmt(tr.moves)} updates` : `shown up to update ${fmt(upto)} of ${fmt(tr.moves)}`}.`)
  }

  // ---------------------------------------------------------------- playing
  function dim() {
    const on = play?.panel
    for (const p of panels) { if (on && p !== on) p.el.dataset.pzDim = ''; else delete p.el.dataset.pzDim }
    fig.dataset.pzState = on ? 'playing' : panels.some((p) => p.traj) ? 'done' : 'idle'
    const seq = Boolean(sequence || play?.sequence)
    if (seq) fig.dataset.pzSequence = ''; else delete fig.dataset.pzSequence
    playBtn.querySelector('.pz-play-label').textContent = seq ? 'Stop' : 'Play'
    playBtn.setAttribute('aria-label', seq ? 'Stop playing' : 'Play all four puzzles, one at a time')
  }
  function frameAt(traj, t) {
    const f = traj.frames
    let lo = 0, hi = f.length - 1
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (f[mid].t <= t) lo = mid; else hi = mid - 1 }
    return f[lo]
  }
  function show(p, frame) {
    const n = p.traj.n
    p.shown = { t: frame.t, board: Array.from(frame.boards.subarray(p.traj.winner * n, p.traj.winner * n + n)), solved: false }
  }
  function finish(p) {
    const tr = p.traj
    p.shown = { t: tr.moves, board: tr.board, solved: tr.stopped && tr.solved }
    setStatus(p, tr.stopped && tr.solved ? 'solved' : 'failed')
    draw(p); note(p); drawPlot()
  }
  function stopPlay(pause = true) {
    if (play && play.panel.status === 'playing') { setStatus(play.panel, pause ? 'paused' : 'ready'); note(play.panel); draw(play.panel) }
    play = null; sequence = null
    cancelAnimationFrame(raf); raf = 0
    dim()
  }
  async function playPanel(p, isSequence) {
    if (!data) return
    play = { panel: p, sequence: isSequence, token: {} }
    const token = play.token
    plotOf = p
    p.traj = null; p.shown = null; p.progress = 0
    setStatus(p, 'searching'); note(p); draw(p); dim(); drawPlot()
    announce(`${isSequence ? `Playing ${TASKS.indexOf(p.task) + 1} of 4: ` : 'Playing: '}${NAMES[p.task]}.`)
    if (phone()) scrollTo(p)
    const traj = await trajectory(p)
    if (play?.token !== token) return // stopped, or another puzzle started, while it searched
    p.traj = traj
    setStatus(p, 'playing')
    const shownFrames = Math.max(1, traj.frames.length - 1)
    play.duration = reduced() ? STILLS.length * STILL_SECONDS : Math.min(SECONDS[p.task], Math.max(1.2, STEP_SECONDS * Math.min(shownFrames, traj.moves)))
    play.clock = 0
    show(p, traj.frames[0]); draw(p); note(p); drawPlot()
    lastT = performance.now()
    tick()
  }
  function tick() {
    raf = 0
    if (!play || play.panel.status !== 'playing') return
    if (!visible) return // resumes when the figure is on screen again
    const now = performance.now()
    play.clock += Math.min(0.1, (now - lastT) / 1000)
    lastT = now
    const p = play.panel, tr = p.traj
    const u = Math.min(1, play.clock / play.duration)
    if (u >= 1) {
      finish(p)
      const next = play.sequence ? panels[panels.indexOf(p) + 1] : null
      play = null
      if (next) { playPanel(next, true); return }
      sequence = null
      announce(`${NAMES[p.task]}: ${p.status === 'solved' ? 'solved' : 'not solved'}.${panels.every((q) => q.status === 'solved') ? ' All four puzzles are solved.' : ''}`)
      dim()
      return
    }
    const v = reduced() ? STILLS[Math.min(STILLS.length - 1, Math.floor(u * STILLS.length))] : u
    show(p, frameAt(tr, v * tr.moves))
    draw(p); note(p); drawPlot()
    raf = requestAnimationFrame(tick)
  }
  function announce(s) { status.innerHTML = s.replace(/^([^:]+:)/, '<b>$1</b>') }

  // The controls, once the data are here: the figure goes live (its canvases replace the still), Play shows, each
  // panel's drawing becomes a button and gets its shuffle button. Before that, and if the data cannot be loaded, the
  // figure is the still of puzzles-figure.html, with no control that would do nothing.
  function enhance() {
    for (const p of panels) {
      const hit = document.createElement('button')
      hit.type = 'button'
      hit.className = 'pz-hit'
      hit.append(...p.hit.childNodes)
      p.hit.replaceWith(hit)
      p.hit = hit
      hit.addEventListener('click', () => { stopTogether(); stopPlay(true); playPanel(p, false) }) // bhoov.com/blog change: stopTogether (a slide's four at once)
      const shuffle = document.createElement('button')
      shuffle.type = 'button'
      shuffle.className = 'pz-shuffle'
      shuffle.setAttribute('aria-label', `Another ${NAMES[p.task]} puzzle from the test set`)
      shuffle.innerHTML = SHUFFLE_ICON
      shuffle.addEventListener('click', () => shufflePanel(p))
      p.el.prepend(shuffle)
    }
    // the word "shuffle" in the caption becomes a button that shuffles all four puzzles
    const word = document.querySelector('#fig-puzzles [data-shuffle]')
    if (word) {
      const b = document.createElement('button')
      b.type = 'button'; b.className = 'cram-cap-shuffle'; b.innerHTML = SHUFFLE_ICON + word.textContent
      b.setAttribute('aria-label', 'Another puzzle from the test set for each of the four tasks')
      b.addEventListener('click', () => { for (const p of panels) shufflePanel(p); announce('Another puzzle from the test set for each task, unsolved.') })
      word.replaceWith(b)
    }
    // bhoov.com/blog change: on a slide, where the caption (and its "shuffle") and the Play bar are hidden, a faint Shuffle button
    // in the figure's corner draws another test puzzle for each of the four tasks, unsolved (styled in cram-site.css).
    if (fig.closest('.slide')) {
      const all = document.createElement('button')
      all.type = 'button'; all.className = 'pz-shuffle-all'; all.innerHTML = SHUFFLE_ICON + '<span>Shuffle</span>'
      all.setAttribute('aria-label', 'Another puzzle from the test set for each of the four tasks')
      all.addEventListener('click', () => { stopTogether(); stopPlay(true); for (const p of panels) shufflePanel(p); announce('Another puzzle from the test set for each task, unsolved.') })
      fig.append(all)
    }
    playBtn.hidden = false
    status.textContent = ''
    fig.classList.add('pz-live')
    live = true
    markDot()
  }
  function shufflePanel(p) {
    if (play?.panel === p || play?.sequence) stopPlay(true)
    const n = data[p.task].pool.length
    p.index = (p.index + 1 + Math.floor(Math.random() * (n - 1))) % n
    p.traj = null; p.shown = null; setStatus(p, 'ready')
    if (plotOf === p) { plotOf = null; drawPlot() }
    draw(p); note(p)
    announce(`${NAMES[p.task]}: another puzzle from the test set, unsolved.`)
    trajectory(p)
  }

  // bhoov.com/blog change: on a slide of the deck, the deck's clicks play the figure (SiteFigure.astro steps={n} puts n
  // hidden .cram-step elements beside it, which bloggie/lib/slides.js marks .shown one click at a time). When the slide
  // comes, the four puzzles are unsolved. The last click plays them in turn with the energy plot, as Play does
  // (data-pz-turns on the figure shows the plot); with steps={2}, the first click plays all four at once, without the
  // plot. Going back a click plays that click's animation again, and leaving the slide stops everything.
  const deckSlide = root.closest('.slide')
  const marks = deckSlide ? [...root.parentElement.querySelectorAll(':scope > .cram-step')] : []
  let together = null, togetherRaf = 0, togetherT = 0 // the four puzzles playing at once: { token, runs: [{ p, clock, duration, done }] }
  let stage = null
  function stopTogether() { together = null; cancelAnimationFrame(togetherRaf); togetherRaf = 0 }
  function syncSlide() {
    const now = deckSlide.classList.contains('active') ? marks.filter((m) => m.classList.contains('shown')).length : -1
    if (now === stage || !data) return
    stage = now
    fig.dataset.pzStage = String(Math.max(0, now))
    const turns = marks.length > 0 && now >= marks.length
    if (turns) fig.dataset.pzTurns = ''
    else delete fig.dataset.pzTurns
    stopTogether(); stopPlay(false)
    for (const p of panels) { p.shown = null; p.traj = null; setStatus(p, 'ready'); delete p.el.dataset.pzDim; draw(p); note(p) }
    plotOf = null; drawPlot(); dim()
    if (turns) { sequence = true; playPanel(panels[0], true) }
    else if (now >= 1) playTogether()
  }
  async function playTogether() {
    const token = {}
    together = { token, runs: [] }
    for (const p of panels) { setStatus(p, 'searching'); note(p) }
    fig.dataset.pzState = 'playing'
    announce('Playing: all four puzzles at once.')
    const trajs = await Promise.all(panels.map(trajectory)) // solved in the background when the data came, so this is quick
    if (together?.token !== token) return
    together.runs = panels.map((p, k) => {
      const traj = trajs[k]
      p.traj = traj
      setStatus(p, 'playing')
      show(p, traj.frames[0]); draw(p); note(p)
      const shownFrames = Math.max(1, traj.frames.length - 1)
      return { p, clock: 0, done: false, duration: reduced() ? STILLS.length * STILL_SECONDS : Math.min(SECONDS[p.task], Math.max(1.2, STEP_SECONDS * Math.min(shownFrames, traj.moves))) }
    })
    togetherT = performance.now()
    togetherRaf = requestAnimationFrame(tickTogether)
  }
  function tickTogether() {
    togetherRaf = 0
    if (!together) return
    const now = performance.now()
    const dt = Math.min(0.1, (now - togetherT) / 1000)
    togetherT = now
    for (const run of together.runs) {
      if (run.done) continue
      run.clock += dt
      const u = Math.min(1, run.clock / run.duration)
      if (u >= 1) { finish(run.p); run.done = true; continue }
      const v = reduced() ? STILLS[Math.min(STILLS.length - 1, Math.floor(u * STILLS.length))] : u
      show(run.p, frameAt(run.p.traj, v * run.p.traj.moves))
      draw(run.p); note(run.p)
    }
    if (together.runs.some((run) => !run.done)) { togetherRaf = requestAnimationFrame(tickTogether); return }
    together = null
    dim()
    announce(panels.every((q) => q.status === 'solved') ? 'All four puzzles are solved.' : 'Done.')
  }
  if (deckSlide) {
    const watch = new MutationObserver(syncSlide)
    for (const el of [deckSlide, ...marks]) watch.observe(el, { attributes: true, attributeFilter: ['class'] })
  }

  playBtn.addEventListener('click', () => {
    if (play?.sequence) { stopPlay(true); announce('Stopped.'); return }
    stopPlay(true)
    for (const p of panels) { p.shown = null; p.traj = null; setStatus(p, 'ready'); draw(p); note(p) }
    sequence = true
    playPanel(panels[0], true)
  })

  // ---------------------------------------------------------------- the phone's cards
  // the cards snap to the centre (puzzles-figure.css); a card's centre is at offsetLeft + width / 2 in the row
  function scrollTo(p) {
    const left = p.el.offsetLeft + p.el.offsetWidth / 2 - row.clientWidth / 2
    row.scrollTo({ left, behavior: reduced() ? 'auto' : 'smooth' })
  }
  function markDot() {
    const mid = row.scrollLeft + row.clientWidth / 2
    const dist = panels.map((p) => Math.abs(p.el.offsetLeft + p.el.offsetWidth / 2 - mid))
    const k = dist.indexOf(Math.min(...dist))
    dots.forEach((d, j) => { if (j === k) d.dataset.on = ''; else delete d.dataset.on })
  }
  row.addEventListener('scroll', markDot, { passive: true })
  markDot()

  // ---------------------------------------------------------------- when to start, redraw and pause
  let started = false // bhoov.com/blog change: on a slide (deckSlide), the data load at once, since the deck hides the slides it does not show
  new IntersectionObserver((es) => { if (deckSlide || es.some((e) => e.isIntersecting)) { if (!started) { started = true; start().catch((e) => { console.error('puzzles figure:', e); if (!live) status.textContent = 'A still: each puzzle as the trained model solved it. The models could not be loaded to run here.' }) } } }, { rootMargin: '600px 0px' }).observe(fig)
  new IntersectionObserver((es) => {
    visible = es.some((e) => e.isIntersecting)
    if (visible && play?.panel.traj && !raf) { lastT = performance.now(); raf = requestAnimationFrame(tick) }
  }).observe(fig)
  let resized = 0
  new ResizeObserver(() => { if (!live) return; cancelAnimationFrame(resized); resized = requestAnimationFrame(() => { C = readColours(fig); for (const p of panels) draw(p); drawPlot(); markDot() }) }).observe(fig)
}

// "See Maze-Hard": scroll smoothly to the Maze-Hard figure (an instant jump with prefers-reduced-motion), its top just
// under the site's fixed band; then focus the figure and set the URL's hash. Without JavaScript the link's href jumps.
function scrollToMazeHard(e) {
  const target = document.getElementById('fig-maze-hard')
  if (!target) return
  e.preventDefault()
  const band = document.querySelector('.apparatus-band')
  const pos = band ? getComputedStyle(band).position : ''
  const below = band && (pos === 'fixed' || pos === 'sticky') ? Math.max(0, band.getBoundingClientRect().bottom) : 0
  const instant = matchMedia('(prefers-reduced-motion: reduce)').matches
  const go = (smooth) => window.scrollTo({ top: target.getBoundingClientRect().top + window.scrollY - below - 12, behavior: smooth ? 'smooth' : 'auto' })
  go(!instant)
  // the figures between here and there may load and change height during the scroll: when it ends, measure again and
  // finish the way (at most three times)
  let tries = 0
  const settle = () => {
    const off = target.getBoundingClientRect().top - below - 12
    if (Math.abs(off) > 4 && tries++ < 3) { go(!instant); wait() }
  }
  const wait = () => {
    let done = false
    const end = () => { if (!done) { done = true; window.removeEventListener('scrollend', end); setTimeout(settle, 60) } }
    window.addEventListener('scrollend', end)
    setTimeout(end, 1200) // where scrollend is not supported
  }
  wait()
  if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1')
  target.focus({ preventScroll: true })
  history.replaceState(null, '', '#fig-maze-hard')
}
document.querySelector('#fig-puzzles .pz-more')?.addEventListener('click', scrollToMazeHard)

const root = document.getElementById('fig-puzzles')
if (root) {
  Promise.all([document.fonts?.ready, Draw]).then(([, D]) => {
    ({ fmt, reduced, phone, rgba, readColours, fit, text, drawSudoku, drawMaze, drawQueens, drawGraph, energyPlot } = D)
    init(root)
  }).catch((e) => console.error('puzzles figure:', e)) // the still stays
}
