<!--
  The training objective on one line of answers (slice.js): the right half of the energy-blog's energy-fit figure, turned so that
  energy is the vertical axis. Each point along the horizontal axis is one possible Sudoku board; one of them is the
  real solution y (green, the truth role), and the others are fake solutions p⁻ (gray, the negative role), colored as
  the deck's math colors them (src/roles.js). The black curve is the energy E of each board.
  Training lowers the energy of the real solution (the green arrow, down) and raises the energy of every fake one in
  proportion to the probability the model gives it (gray arrows, up, opacity sqrt(p), at least 0.35 so the light gray shows), so the model's favorite fakes
  are pushed hardest. The energy axis is fixed over the whole run, so the well at the real solution is seen to deepen.
  Starts only when the reader presses play, and loops after STEPS steps. On a slide (medium="slide") it goes back to the
  first step, paused, each time its slide is shown. With `clicks` on a slide, the deck's next click plays it: a hidden .step
  span in the figure counts as one click of its slide (bloggie/lib/slides.js marks it .shown), and going back a click
  stops it at the first step again.
  The end-to-end check can read data-step, data-loss and data-argmin (the board with the lowest energy).

  <EnergySlice client:visible />
-->
<script>
  import { onMount, flushSync } from 'svelte'
  import { watchVisible } from '../../../bloggie/lib/visibility.js'
  import { ink } from '../../../bloggie/lib/colors.js'
  import { V, REAL, STEPS, newSlice, energies, probs, loss, trainStep, range } from './slice.js'

  let { medium = 'blog', clicks = false } = $props() // medium: 'slide' in a deck (bloggie/lib/slide-headings.js); clicks: the deck's next click plays it

  const PER_FRAME = 0.25 // training steps per animation frame (about 15 per second)
  const [LO, HI] = range()

  let s = newSlice()
  let frame = $state(0)
  let playing = $state(false)
  let mounted = $state(false)

  // --- geometry, in the SVG's own units
  const W = 1100
  const H = 400
  const P = { l: 70, r: 20, t: 24, b: 112 } // bottom: the row of boards and its labels
  const bx = (a) => P.l + 20 + (a * (W - P.l - P.r - 40)) / (V - 1)
  const ey = (e) => P.t + ((HI - e) / (HI - LO)) * (H - P.t - P.b)
  const ARROW = 46
  const rowY = H - P.b + 30 // the row of boards
  const view = $derived.by(() => {
    frame
    const e = energies(s)
    const p = probs(s)
    let best = 0
    for (let a = 1; a < V; a++) if (e[a] < e[best]) best = a
    const line = Array.from(e, (v, a) => `${a ? 'L' : 'M'}${bx(a).toFixed(1)},${ey(v).toFixed(1)}`).join('')
    const grey = []
    for (let a = 0; a < V; a++) if (a !== REAL && p[a] >= 0.005) grey.push({ x: bx(a), y: ey(e[a]), opacity: Math.max(0.35, Math.sqrt(p[a])) })
    return { line, grey, real: { x: bx(REAL), y: ey(e[REAL]) }, best, step: s.step, loss: loss(s) }
  })

  function reset() {
    s = newSlice()
    frame++
  }

  let root
  let stepMark
  onMount(() => {
    // The deck's click (clicks): play from the first step when the hidden step is shown, stop at the first step when it is not.
    const isShown = () => !!stepMark?.classList.contains('shown')
    const marked = new MutationObserver(() => {
      const shown = isShown()
      if (shown === playing) return
      reset()
      playing = shown
    })
    if (stepMark) marked.observe(stepMark, { attributes: true, attributeFilter: ['class'] })
    let visible = false
    const unwatch = watchVisible(root, (v) => {
      const arrived = v && !visible
      visible = v
      if (medium === 'slide' && arrived) { reset(); playing = isShown() }
    })
    let raf = 0
    let owed = 0
    let hold = 0 // frames to wait at the end of a run before looping
    const tick = () => {
      raf = requestAnimationFrame(tick)
      if (!visible || document.hidden || !playing) return
      if (s.step >= STEPS) {
        if (++hold < 90) return
        hold = 0
        reset()
      }
      owed += PER_FRAME
      const n = Math.floor(owed)
      if (n === 0) return
      owed -= n
      for (let k = 0; k < n && s.step < STEPS; k++) trainStep(s)
      frame++
      flushSync()
    }
    raf = requestAnimationFrame(tick)
    mounted = true
    return () => { cancelAnimationFrame(raf); unwatch(); marked.disconnect() }
  })
</script>

<figure class="viz es-fig" bind:this={root} data-medium={medium} data-step={view.step} data-loss={view.loss.toFixed(4)} data-argmin={view.best}>
  <div class="controls fig-controls es-controls">
    <div class="fig-transport">
      <button class="fig-play" disabled={!mounted} onclick={() => (playing = !playing)} aria-label="play" title={playing ? 'Pause' : 'Play'}>{playing ? '❚❚' : '▶'}</button>
    </div>
    <button class="fig-icon" disabled={!mounted} onclick={() => { playing = false; reset() }} aria-label="reset" title="Reset">↺</button>
    <span class="es-read">training step <b>{view.step}</b></span>
  </div>
  {#if clicks && medium === 'slide'}<span class="step es-step" hidden bind:this={stepMark}></span>{/if}
  <svg viewBox="0 0 {W} {H}" role="img" aria-label="The energy of every possible board, with the real solution pulled down and the fake solutions pushed up">
    <defs>
      <marker id="es-head-green" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path d="M0,0L6,3L0,6z" style:fill="var(--role-truth)" /></marker>
      <marker id="es-head-grey" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path d="M0,0L6,3L0,6z" style:fill="var(--role-negative)" /></marker>
    </defs>
    <!-- energy axis -->
    <line x1={P.l} y1={P.t} x2={P.l} y2={H - P.b} style:stroke={ink.grid} stroke-width="2" />
    <text transform="translate({P.l - 22} {(P.t + H - P.b) / 2}) rotate(-90)" text-anchor="middle" class="es-label" style:fill={ink.secondary}>Energy <tspan class="es-var">E</tspan></text>
    <!-- the energy of each board, and the pulls of training -->
    <path d={view.line} fill="none" style:stroke={ink.primary} stroke-width="4" stroke-linejoin="round" />
    {#each view.grey as g}
      <line x1={g.x} y1={g.y - 4} x2={g.x} y2={g.y - 4 - ARROW} style:stroke="var(--role-negative)" stroke-width="3" opacity={g.opacity} marker-end="url(#es-head-grey)" />
    {/each}
    <line x1={view.real.x} y1={view.real.y + 6} x2={view.real.x} y2={view.real.y + 6 + ARROW} style:stroke="var(--role-truth)" stroke-width="5" marker-end="url(#es-head-green)" />
    <circle cx={view.real.x} cy={view.real.y} r="8" style:fill="var(--role-truth)" style:stroke={ink.surface} stroke-width="2" />
    <!-- the boards: one real solution, every other board fake -->
    <line x1={bx(0)} y1={rowY} x2={bx(V - 1)} y2={rowY} style:stroke={ink.grid} stroke-width="2" />
    {#each Array.from({ length: V }, (_, a) => a) as a}
      {#if a !== REAL}<circle cx={bx(a)} cy={rowY} r="5" style:fill="var(--role-negative)" />{/if}
    {/each}
    <circle cx={bx(REAL)} cy={rowY} r="10" style:fill="var(--role-truth)" />
    <text x={bx(REAL)} y={rowY + 46} text-anchor="middle" class="es-label es-real">real solution <tspan class="es-sym">y</tspan></text>
    <text x={bx(12)} y={rowY + 46} text-anchor="middle" class="es-label es-fake">fake solutions <tspan class="es-sym">p</tspan><tspan class="es-sup" dy="-14">−</tspan></text>
  </svg>
  <figcaption>
    <b>Training shapes the energy of every board.</b> Along the horizontal axis lie the possible Sudoku boards; one is the real solution (green), and every other board is a fake solution (grey). The blue curve is the energy of each board. Each training step lowers the energy of the real solution and raises the energy of each fake one in proportion to its probability under the model, until the real solution sits at the bottom of a well.
  </figcaption>
</figure>

<style>
  .es-fig svg {
    display: block;
    width: 100%;
    height: auto;
  }
  .es-read {
    color: var(--text-secondary);
    font-variant-numeric: tabular-nums;
  }
  .es-read b {
    color: var(--text-primary);
    display: inline-block;
    min-width: 2.6em;
  }
  .es-label {
    font: 600 30px var(--sans);
  }
  :global(.es-fig .es-real) {
    fill: var(--role-truth);
  }
  :global(.es-fig .es-fake) {
    fill: var(--role-negative);
  }
  /* the symbols as the slides' math sets them: bold italic for a board, italic for the scalar energy */
  .es-sym {
    font: italic 700 34px KaTeX_Math, serif;
  }
  .es-var {
    font: italic 400 32px KaTeX_Math, serif;
  }
  .es-sup {
    font: 400 22px KaTeX_Main, serif;
  }

  /* On a slide the figure fills the stage, so it needs no frame. */
  :global(.slide) .es-fig {
    border: 0;
  }
</style>
