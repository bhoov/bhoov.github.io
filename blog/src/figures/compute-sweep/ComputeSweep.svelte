<!--
  The paper's Figure 2a: the share of 10,000 Sudoku-Extreme test puzzles solved (y) against the mean inference flop
  per puzzle (x, log scale), for CRAM and the seven looped models. Each method is its frontier (sweep.js): at each
  budget, its most accurate setting. Points are means over three training runs; bars span the lowest to the highest
  run. The upper panel zooms into the top 2% (shaded in the lower panel); a horizontal arrow at EBR's best accuracy runs from
  EBR's most accurate point to the flop count of CRAM's cheapest point that solves at least as many puzzles. Hovering a point shows its numbers and highlights its
  method; a table under the chart gives each looped model's best against CRAM.
  It enters once, when about half of it is on screen (Hugh's request, against the blog's play-button rule): the looped
  models' curves sweep in from left to right, CRAM's curve draws in far to the left, the top 2% of the lower panel lifts
  off into the zoomed upper panel, and the arrow draws from EBR to CRAM. Replay plays it again. On a slide
  (medium="slide"), the deck's clicks play it in three parts: the slide opens on empty axes; click 1 sweeps in the looped
  models, click 2 draws CRAM, and click 3 lifts the top 2% into the upper panel and draws the arrow. Three hidden
  .step elements in the figure give the deck its three clicks (bloggie/lib/slides.js marks them .shown); going back shows
  a part's end at once. The server render, and a reader who prefers reduced motion, show the finished figure.

  <ComputeSweep client:visible data={computeSweep} />
  data: data/compute-sweep.json, written by make-data.mjs.
-->
<script>
  import { onMount } from 'svelte'
  import { ink } from '../../../bloggie/lib/colors.js'
  import { match, ratios } from './sweep.js'

  let { data, medium = 'blog' } = $props()
  const uid = $props.id()

  const methods = [data.cram, ...data.looped]
  const rows = ratios(data)
  const ebr = data.looped.find((m) => m.name === 'EBR').points.at(-1)
  const cramMatch = match(data.cram.points, ebr.mean)

  // Direct labels, placed by hand (as in the paper) beside a point of each curve: [Gflop, solved] of the point it
  // sits by, which side, and a vertical nudge in pixels.
  const LABELS = {
    low: [
      { name: 'CRAM', at: [0.557, 0.6437], side: 'left' },
      { name: 'EBR', at: [28.5, 0.8134], side: 'left' },
      { name: 'TRM', at: [51.4, 0.5108], side: 'left' },
      { name: 'FRM', at: [8.58, 0.1554], side: 'left' },
      { name: 'HRM', at: [441, 0.571], side: 'right' },
      { name: 'GRAM', at: [2130, 0.8917], side: 'right', dy: 16 },
      { name: 'TRMP', at: [297, 0.9951], side: 'below' },
      { name: 'EqR', at: [52700, 0.9891], side: 'below', dy: 6 },
    ],
    top: [
      { name: 'CRAM', at: [1.59, 0.9944], side: 'left' },
      { name: 'EBR', at: [46.1, 0.9865], side: 'left' },
      { name: 'TRMP', at: [1190, 0.9976], side: 'below' },
      { name: 'FRM', at: [3910, 0.9876], side: 'left' },
      { name: 'EqR', at: [211000, 0.9949], side: 'right' },
    ],
  }

  let width = $state(720)
  const slide = $derived(medium === 'slide')
  const M = $derived(slide ? { top: 10, right: 14, bottom: 62, left: 60 } : { top: 10, right: 14, bottom: 40, left: 40 })
  const TOP = $derived(slide ? 120 : 118)
  const GAP = 22
  const LOW = $derived(slide ? 230 : 236)
  const H = $derived(M.top + TOP + GAP + LOW + M.bottom)
  const iw = $derived(Math.max(200, width - M.left - M.right))
  const narrow = $derived(iw < 460)

  // x: log10 of Gflop, from 0.01 to 10^6
  const [X0, X1] = [-2, 6]
  const x = (flop) => ((Math.log10(flop / 1e9) - X0) / (X1 - X0)) * iw
  const xg = (gflop) => x(gflop * 1e9)
  // The entrance: seconds into it (t), and each phase's eased progress from 0 to 1. t = Infinity is the finished figure.
  const PHASES = { sweep: [0, 2.6], cram: [2.9, 1.4], lift: [4.7, 1.4], arrow: [6.4, 1.1] }
  const END = 7.5
  let t = $state(Infinity)
  const clamp01 = (u) => Math.min(1, Math.max(0, u))
  const smooth = (u) => u * u * (3 - 2 * u)
  const phase = (k) => smooth(clamp01((t - PHASES[k][0]) / PHASES[k][1]))
  const lerp = (a, b, u) => a + (b - a) * u
  const done = $derived(t >= END)
  const sweep = $derived(phase('sweep'))
  const drawCram = $derived(phase('cram'))
  const lift = $derived(phase('lift'))
  const arrow = $derived(phase('arrow'))
  const late = $derived(clamp01((lift - 0.6) / 0.4)) // the upper panel's ticks and labels, once it has nearly grown
  // On a slide, the number of the deck's clicks shown (0 to 3), and whether the looped models are on screen yet.
  let clicks = $state(3)
  const sweepX = $derived(slide && clicks === 0 ? -12 : lerp(0.3 * iw, iw + 12, sweep)) // the right edge of the looped models' reveal

  // The upper panel grows out of the lower panel's top-2% band: from the band's place and height to its own.
  const band = $derived({ top: TOP + GAP, h: 0.02 * LOW })
  const panels = $derived([
    { key: 'top', y0: 0.98, y1: 1, top: lerp(band.top, 0, lift), h: lerp(band.h, TOP, lift), ticks: [0.98, 0.99, 1] },
    { key: 'low', y0: 0, y1: 1, top: TOP + GAP, h: LOW, ticks: [0, 0.2, 0.4, 0.6, 0.8, 1] },
  ])
  const yOf = (P, v) => P.top + P.h - ((v - P.y0) / (P.y1 - P.y0)) * P.h
  const xticks = Array.from({ length: X1 - X0 + 1 }, (_, k) => X0 + k)
  const gfmt = (g) => (g < 1000 ? String(Number(g.toPrecision(3))) : Math.round(g).toLocaleString('en-US'))
  const tickText = (e) => (e < 0 ? (10 ** e).toFixed(-e) : (10 ** e).toLocaleString('en-US'))

  // one categorical slot per method, in Table 1's order (CRAM first): the reference palette's eight hues, defined for
  // light and dark below (the site defines only the first four)
  const colour = (m) => `var(--cs-${m.name})`
  const path = (P, pts) => pts.map((p, k) => `${k ? 'L' : 'M'}${x(p.flop).toFixed(1)},${yOf(P, p.mean).toFixed(1)}`).join('')

  let hover = $state(null) // { m, p, P }: the point under the pointer
  let picked = $state(null) // a method's name, from its legend entry (hover or keyboard focus)
  const active = $derived(hover?.m.name ?? picked)
  const dim = (m) => active && active !== m.name
  const stroke = colour

  function nearest(e, P) {
    const box = e.currentTarget.ownerSVGElement.getBoundingClientRect()
    const scale = width / box.width
    const px = (e.clientX - box.left) * scale - M.left
    const py = (e.clientY - box.top) * scale - M.top
    let best = null
    let bestD = 24 * scale
    for (const m of methods) {
      for (const p of m.points) {
        if (p.mean < P.y0) continue
        const d = Math.hypot(x(p.flop) - px, yOf(P, p.mean) - py)
        if (d < bestD) { bestD = d; best = { m, p, P } }
      }
    }
    hover = best
  }
  const pct = (v, d = 2) => `${(100 * v).toFixed(d)}%`

  // a label's opacity: in the lower panel with its curve (a looped model's when the sweep passes it), above once the
  // upper panel has grown
  const labelOpacity = (P, l) => (P.key === 'top' ? late : l.name === 'CRAM' ? drawCram : clamp01((sweepX - xg(l.at[0])) / 30))

  let figure = $state()
  let canPlay = $state(false)
  let raf = 0
  // One part of the entrance, on a slide: t runs from t0 to t1; the last part ends on the finished figure.
  function playPart(t0, t1) {
    cancelAnimationFrame(raf)
    hover = null
    const start = performance.now()
    t = t0
    const tick = (now) => {
      t = t0 + (now - start) / 1000
      if (t < t1) raf = requestAnimationFrame(tick)
      else t = t1 >= END ? Infinity : t1
    }
    raf = requestAnimationFrame(tick)
  }
  function play() {
    cancelAnimationFrame(raf)
    hover = null
    const start = performance.now()
    t = 0
    const tick = (now) => {
      t = (now - start) / 1000
      if (t < END) raf = requestAnimationFrame(tick)
      else t = Infinity
    }
    raf = requestAnimationFrame(tick)
  }
  onMount(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    canPlay = true
    t = 0 // hidden until it is seen; the figure hydrates a screen before the reader reaches it
    // On a slide, it plays each time its slide is shown. A deck stacks its slides and hides all but one, which an
    // IntersectionObserver cannot see: watch the slide's active class (bloggie/lib/slides.js) instead.
    // On a slide, the deck's clicks play it in three parts (the three .cs-step elements). A deck stacks its slides and
    // hides all but one, which an IntersectionObserver cannot see: watch the slide's active class and the steps' shown
    // class (bloggie/lib/slides.js) instead. One click forward plays its part; any other change (arriving, going back)
    // shows the end of the part at once.
    const deckSlide = slide && figure.closest('.slide')
    if (deckSlide) {
      const PARTS = [[0, 0], [0, PHASES.sweep[0] + PHASES.sweep[1]], [PHASES.cram[0], PHASES.cram[0] + PHASES.cram[1]], [PHASES.lift[0], END]]
      const steps = [...figure.querySelectorAll('.cs-step')]
      let active = false
      const sync = () => {
        const now = deckSlide.classList.contains('active')
        const n = steps.filter((s) => s.classList.contains('shown')).length
        if (now && active && n === clicks + 1) { clicks = n; playPart(...PARTS[n]) }
        else if (n !== clicks || now !== active) { cancelAnimationFrame(raf); clicks = n; t = n === 3 ? Infinity : PARTS[n][1] }
        active = now
      }
      const mo = new MutationObserver(sync)
      mo.observe(deckSlide, { attributes: true, attributeFilter: ['class'] })
      steps.forEach((s) => mo.observe(s, { attributes: true, attributeFilter: ['class'] }))
      clicks = -1
      sync()
      return () => { mo.disconnect(); cancelAnimationFrame(raf) }
    }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.intersectionRatio >= 0.45)) { io.disconnect(); play() }
    }, { threshold: [0.45] })
    io.observe(figure)
    return () => { io.disconnect(); cancelAnimationFrame(raf) }
  })
</script>

<figure class="viz cs-fig" data-medium={medium} data-hover={active ?? ''} data-playing={done ? null : ''} bind:this={figure}>
  <!-- at the top left, on its own row, where the other figures of the post have their Play button -->
  {#if canPlay && !slide}<div class="cs-controls"><button type="button" class="replay" onclick={play} disabled={!done}>↻ Replay</button></div>{/if}
  {#if slide}{#each [1, 2, 3] as k (k)}<span class="step cs-step" aria-hidden="true"></span>{/each}{/if}
  <div class="cs-legend">
    {#each methods as m (m.name)}
      <button type="button" class:dim={dim(m)} title={m.full} onpointerenter={() => (picked = m.name)} onpointerleave={() => (picked = null)}
        onfocus={() => (picked = m.name)} onblur={() => (picked = null)}><i class="line" class:dashed={!m.stops} style:--c={colour(m)}></i>{m.name}</button>
    {/each}
    <span class="key"><i class="line"></i>stops early</span>
    <span class="key"><i class="line dashed"></i>fixed compute</span>
  </div>
  <div class="cs-plot" bind:clientWidth={width}>
    <svg viewBox="0 0 {width} {H}" role="img" aria-label="Sudoku-Extreme puzzles solved against inference flop per puzzle, for CRAM and seven looped models">
      <defs>
        {#each panels as P}
          {@const pad = P.key === 'top' ? 4 * lift : 4}
          <clipPath id="{uid}-{P.key}"><rect x="-4" y={P.top - pad} width={iw + 8} height={P.h + 2 * pad} /></clipPath>
        {/each}
        <clipPath id="{uid}-sweep"><rect x="-8" y="-8" width={Math.max(0, sweepX + 8)} height={H} /></clipPath>
        <marker id="{uid}-head" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" style:fill={ink.primary} />
        </marker>
      </defs>
      <g transform="translate({M.left},{M.top})">
        <!-- the band between the two panels: the top 2% of the lower panel, lifted into the upper one -->
        {#if lift > 0}
          <rect x="0" y={panels[0].top + panels[0].h} width={iw} height={Math.max(0, band.top - panels[0].top - panels[0].h)} class="zoom lifted" />
        {/if}
        {#each panels as P (P.key)}
          <g style:opacity={P.key === 'top' && lift === 0 ? 0 : 1}>
          {#if P.key === 'top'}
            <rect x="0" y={P.top} width={iw} height={P.h} class="zoom" />
            <text x="6" y={P.top + P.h - 6} class="tick-label" style:fill={ink.muted} style:opacity={late}>top 2%</text>
          {:else}
            <rect x="0" y={yOf(P, 1)} width={iw} height={yOf(P, 0.98) - yOf(P, 1)} class="zoom" />
            <rect x="0" y={yOf(P, 1)} width={iw} height={yOf(P, 0.98) - yOf(P, 1)} fill="none" style:stroke={ink.primary} stroke-width="1.5" style:opacity={Math.sin(Math.PI * clamp01((t - PHASES.lift[0] + 0.4) / (PHASES.lift[1] + 0.4)))} />
          {/if}
          {#each P.ticks as v}
            <line x1="0" x2={iw} y1={yOf(P, v)} y2={yOf(P, v)} style:stroke={v === P.y0 ? ink.axis : ink.grid} />
            <text x="-6" y={yOf(P, v)} dy="0.32em" text-anchor="end" class="tick-label" style:fill={ink.muted} style:opacity={P.key === 'top' ? late : 1}>{Math.round(v * 100)}</text>
          {/each}
          {#each xticks as e}
            <line x1={x(10 ** (e + 9))} x2={x(10 ** (e + 9))} y1={P.top} y2={P.top + P.h} style:stroke={ink.grid} stroke-dasharray="2 3" />
          {/each}
          <g clip-path="url(#{uid}-{P.key})">
            {#each [...methods].reverse() as m (m.name)}
              {@const drawn = P.key === 'low' && m.name === 'CRAM'}
              <g class="method" class:dim={dim(m)} clip-path={P.key === 'low' && m.name !== 'CRAM' ? `url(#${uid}-sweep)` : null}>
                <path d={path(P, m.points)} fill="none" style:stroke={stroke(m)} stroke-width={m.name === 'CRAM' ? 2.5 : 1.5} stroke-linejoin="round"
                  pathLength={drawn ? 1 : null} stroke-dasharray={drawn ? '1 1' : m.stops ? null : '5 3'} stroke-dashoffset={drawn ? 1 - drawCram : null} />
                {#each m.points as p}
                  {#if P.key === 'top' && p.hi > P.y0}
                    <line x1={x(p.flop)} x2={x(p.flop)} y1={yOf(P, p.lo)} y2={yOf(P, p.hi)} style:stroke={stroke(m)} stroke-width="1.2" />
                  {/if}
                  {#if m.name !== 'CRAM' || P.key === 'top'}
                    <circle cx={x(p.flop)} cy={yOf(P, p.mean)} r={m.name === 'CRAM' ? 2.5 : 3} style:fill={stroke(m)} style:stroke={ink.surface} stroke-width="1.5" />
                  {/if}
                {/each}
              </g>
            {/each}
          </g>
          {#each LABELS[P.key] as l0}
            {@const l = narrow && P.key === 'top' && l0.name === 'CRAM' ? { ...l0, at: [1.45, 0.983] } : l0}
            {@const m = methods.find((q) => q.name === l.name)}
            {@const lx = xg(l.at[0]) + (l.side === 'left' ? -7 : l.side === 'right' ? 7 : 0)}
            {@const ly = yOf(P, l.at[1]) + (l.side === 'below' ? 14 : 0) + (l.dy ?? 0)}
            <text x={lx} y={ly} dy="0.32em" text-anchor={l.side === 'left' ? 'end' : l.side === 'right' ? 'start' : 'middle'}
              class="cs-label" class:cram={l.name === 'CRAM'} class:dim={dim(m)} style:fill={colour(m)} style:opacity={labelOpacity(P, l)}>{l.name}</text>
          {/each}
          </g>
        {/each}

        <!-- the arrow: EBR's most accurate point to CRAM's cheapest point that solves at least as many puzzles -->
        {#if cramMatch && arrow > 0}
          {@const P = panels[0]}
          <!-- horizontal, at EBR's accuracy: it ends at the flop count of CRAM's point, which lies on or just above it -->
          {@const [ax, ay, bx, by] = [x(ebr.flop) - 6, yOf(P, ebr.mean), x(cramMatch.flop) + 6, yOf(P, cramMatch.mean)]}
          <circle cx={x(ebr.flop)} cy={ay} r="5.5" fill="none" style:stroke={ink.primary} stroke-width="1.3" style:opacity={arrow} />
          <circle cx={x(cramMatch.flop)} cy={by} r="5.5" fill="none" style:stroke={ink.primary} stroke-width="1.3" style:opacity={clamp01((arrow - 0.85) / 0.15)} />
          <line x1={ax} y1={ay} x2={lerp(ax, bx, arrow)} y2={ay} style:stroke={ink.primary} stroke-width="1.3" stroke-dasharray="4 3" marker-end="url(#{uid}-head)" />
          {@const times = `${Math.round(ebr.flop / cramMatch.flop)}×`}
          {#if narrow}
            <!-- on a narrow screen, on two lines left of CRAM's curve, clear of the looped models' points -->
            <text x={bx - 12} y={ay + 20} text-anchor="end" class="cs-callout" style:fill={ink.primary} style:opacity={clamp01((arrow - 0.7) / 0.3)}>
              <tspan x={bx - 12} class="cs-times">{times}</tspan><tspan x={bx - 12} dy="13">fewer</tspan><tspan x={bx - 12} dy="12">operations</tspan>
            </text>
          {:else}
            <!-- on two lines, centred between CRAM's curve and EBR's -->
            <text x={xg(9.5)} y={ay + 25} text-anchor="middle" class="cs-callout" style:fill={ink.primary} style:opacity={clamp01((arrow - 0.7) / 0.3)}>
              <tspan x={xg(9.5)} class="cs-times">{times}</tspan><tspan x={xg(9.5)} dy="15">fewer operations</tspan>
            </text>
          {/if}
        {/if}

        {#each xticks as e}
          {#if !narrow || e % 2 === 0}
            <text x={x(10 ** (e + 9))} y={TOP + GAP + LOW + (slide ? 20 : 15)} text-anchor="middle" class="tick-label cs-xtick" style:fill={ink.muted}>{tickText(e)}</text>
          {/if}
        {/each}
        <text x={iw / 2} y={TOP + GAP + LOW + (slide ? 48 : 32)} text-anchor="middle" class="tick-label cs-axis" style:fill={ink.secondary}>Gflop per puzzle (mean, log scale)</text>
        <text transform="translate({slide ? -44 : -30},{TOP + GAP + LOW / 2}) rotate(-90)" text-anchor="middle" class="tick-label cs-axis" style:fill={ink.secondary}>puzzles solved (%)</text>

        {#if done}
          {#each panels as P (P.key)}
            <!-- svelte-ignore a11y_no_static_element_interactions -->
            <rect x="-8" y={P.top - 6} width={iw + 16} height={P.h + 12} fill="transparent" class="hit"
              onpointermove={(e) => nearest(e, P)} onpointerdown={(e) => nearest(e, P)} onpointerleave={() => (hover = null)} />
          {/each}
        {/if}

        {#if hover}
          {@const hx = x(hover.p.flop)}
          {@const hy = yOf(hover.P, hover.p.mean)}
          <circle cx={hx} cy={hy} r="6" fill="none" style:stroke={ink.primary} stroke-width="1.5" pointer-events="none" />
        {/if}
      </g>
    </svg>
    {#if hover}
      {@const hx = (M.left + x(hover.p.flop)) / width}
      {@const hy = (M.top + yOf(hover.P, hover.p.mean)) / H}
      <div class="cs-tip" class:flip={hx > 0.55} class:below={hy < 0.3} style:left="{100 * hx}%" style:top="{100 * hy}%">
        <div><b>{pct(hover.p.mean)}</b> solved <span class="muted">({pct(hover.p.lo)}–{pct(hover.p.hi)} over 3 runs)</span></div>
        <div><b>{gfmt(hover.p.flop / 1e9)}</b> Gflop per puzzle</div>
        <div class="who"><i class="line" style:background={colour(hover.m)}></i>{hover.m.name}: {hover.p.setting}{hover.p.table1 ? ' (the setting of Table 1)' : ''}</div>
      </div>
    {/if}
  </div>
  <details class="cs-table">
    <summary>Each looped model's best, and what CRAM needs for the same accuracy</summary>
    <div class="cs-scroll"><table>
      <thead><tr><th>Model</th><th>Best solved</th><th>Gflop per puzzle</th><th>CRAM's Gflop at same accuracy</th></tr></thead>
      <tbody>
        {#each [...rows].sort((a, b) => a.ratio - b.ratio) as r}
          <tr><td>{r.name}</td><td>{pct(r.best.mean)}</td><td>{gfmt(r.best.flop / 1e9)}</td><td>{gfmt(r.cram.flop / 1e9)} <span class="cs-fewer">({Math.round(r.ratio).toLocaleString('en-US')}× fewer)</span></td></tr>
        {/each}
      </tbody>
    </table></div>
  </details>
</figure>

<style>
  .cs-plot {
    position: relative;
  }
  /* the deck's three clicks on a slide (see the comment at the top); they take no room */
  .cs-step {
    position: absolute;
    width: 0;
    height: 0;
    overflow: hidden;
  }
  .cs-plot svg {
    display: block;
    width: 100%;
    height: auto;
    overflow: visible;
    touch-action: pan-y;
  }
  .zoom {
    fill: var(--grid);
    opacity: 0.45;
  }
  .zoom.lifted {
    opacity: 0.22;
  }
  .cs-controls {
    margin-bottom: 0.45rem;
  }
  .replay {
    font: 0.72rem var(--sans);
    color: var(--text-secondary);
    background: none;
    border: 1px solid var(--axis);
    border-radius: 999px;
    padding: 0.15rem 0.7rem;
    cursor: pointer;
  }
  .replay:disabled {
    opacity: 0.4;
    cursor: default;
  }
  .method {
    transition: opacity 0.15s;
  }
  .method.dim,
  .cs-label.dim {
    opacity: 0.25;
  }
  .cs-label {
    font: 600 11px var(--sans);
  }
  .cs-label.cram {
    font-weight: 700;
  }
  .cs-callout {
    font: 600 12px var(--sans);
  }
  .cs-fewer {
    font-weight: 600;
    color: var(--text-primary);
  }
  .cs-times {
    font-size: 22px;
    font-weight: 700;
  }
  .cs-fig {
    --cs-CRAM: #2a78d6;
    --cs-HRM: #eb6834;
    --cs-TRM: #1baf7a;
    --cs-GRAM: #eda100;
    --cs-EqR: #e87ba4;
    --cs-FRM: #008300;
    --cs-TRMP: #6250d6;
    --cs-EBR: #e34948;
  }
  @media (prefers-color-scheme: dark) {
    :global(:root:where(:not([data-theme='light']))) .cs-fig {
      --cs-CRAM: #3987e5;
      --cs-HRM: #d95926;
      --cs-TRM: #199e70;
      --cs-GRAM: #c98500;
      --cs-EqR: #d55181;
      --cs-FRM: #008300;
      --cs-TRMP: #9085e9;
      --cs-EBR: #e66767;
    }
  }
  :global(:root[data-theme='dark']) .cs-fig {
    --cs-CRAM: #3987e5;
    --cs-HRM: #d95926;
    --cs-TRM: #199e70;
    --cs-GRAM: #c98500;
    --cs-EqR: #d55181;
    --cs-FRM: #008300;
    --cs-TRMP: #9085e9;
    --cs-EBR: #e66767;
  }
  .cs-legend {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.25rem 0.9rem;
    font: 0.78rem var(--sans);
    color: var(--text-secondary);
    margin-bottom: 0.5rem;
  }
  .cs-legend button {
    font: inherit;
    color: inherit;
    background: none;
    border: 0;
    padding: 0.1rem 0;
    cursor: default;
    transition: opacity 0.15s;
  }
  .cs-legend button.dim {
    opacity: 0.35;
  }
  .cs-legend .key {
    color: var(--text-muted);
  }
  .cs-legend .key:first-of-type {
    margin-left: auto;
  }
  i.line {
    --c: var(--text-muted);
    display: inline-block;
    width: 1.1rem;
    height: 2px;
    vertical-align: middle;
    margin-right: 0.35rem;
    background: var(--c);
  }
  i.dashed {
    background: repeating-linear-gradient(90deg, var(--c) 0 5px, transparent 5px 8px);
  }
  .cs-tip {
    position: absolute;
    transform: translate(12px, -50%);
    pointer-events: none;
    background: var(--surface-1);
    border: 1px solid var(--axis);
    border-radius: 4px;
    padding: 0.35rem 0.55rem;
    font: 0.75rem/1.45 var(--sans);
    color: var(--text-secondary);
    max-width: 17rem;
    width: max-content;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
    z-index: 2;
  }
  .cs-tip.flip {
    transform: translate(calc(-100% - 12px), -50%);
  }
  .cs-tip.below {
    transform: translate(12px, 10px);
  }
  .cs-tip.flip.below {
    transform: translate(calc(-100% - 12px), 10px);
  }
  .cs-tip b {
    color: var(--text-primary);
    font-variant-numeric: tabular-nums;
  }
  .cs-tip .muted {
    color: var(--text-muted);
  }
  .cs-tip .who {
    margin-top: 0.15rem;
  }
  /* a slide shows the chart only; the presenter says the ratios. Each curve is labelled beside it, so there is no legend */
  .cs-fig[data-medium='slide'] .cs-table,
  .cs-fig[data-medium='slide'] .cs-legend button {
    display: none;
  }
  /* what is left of the legend on a slide: the small key to solid and dashed lines, at the right */
  .cs-fig[data-medium='slide'] .cs-legend {
    justify-content: flex-end;
    font-size: 14px;
    margin-bottom: 0.2rem;
  }
  /* on a slide, larger axis text and curve labels, to read from the back of the room */
  .cs-fig[data-medium='slide'] .cs-xtick {
    font-size: 14px;
  }
  .cs-fig[data-medium='slide'] .cs-axis {
    font-size: 17px;
    font-weight: 700;
  }
  .cs-fig[data-medium='slide'] .cs-label {
    font-size: 16px;
  }
  .cs-fig[data-medium='slide'] .cs-label.cram {
    font-size: 18px;
  }
  .cs-table {
    margin-top: 0.6rem;
    font: 0.8rem var(--sans);
    color: var(--text-secondary);
  }
  .cs-table summary {
    cursor: pointer;
    color: var(--text-muted);
  }
  .cs-table table {
    margin-top: 0.4rem;
    border-collapse: collapse;
    font-variant-numeric: tabular-nums;
  }
  .cs-table th,
  .cs-table td {
    padding: 0.2rem 0.8rem 0.2rem 0;
    text-align: right;
    border-bottom: 1px solid var(--rule);
  }
  .cs-table th:first-child,
  .cs-table td:first-child {
    text-align: left;
  }
  .cs-table th {
    font-weight: 600;
    color: var(--text-primary);
    vertical-align: bottom;
  }
  .cs-scroll {
    overflow-x: auto;
  }
  /* the site stacks table rows on a phone; a number means nothing without its column, so these stay rows */
  @media (max-width: 520px) {
    .cs-table table {
      display: table;
    }
    .cs-table thead {
      display: table-header-group;
    }
    .cs-table tbody {
      display: table-row-group;
    }
    .cs-table tr {
      display: table-row;
    }
    .cs-table th,
    .cs-table td {
      display: table-cell;
      padding-right: 0.6rem;
    }
    .cs-table td:first-child {
      font-weight: 400;
      border-bottom: 1px solid var(--rule);
    }
  }
</style>
