<!--
  One or more line plots stacked on a shared x axis, for the CRAM post's result figures that are lines per method:
  data/difficulty.json (compute and accuracy per difficulty bin), data/data-efficiency.json (accuracy against unique
  training puzzles) and data/training-methods.json (accuracy against training time), all written by make-data.mjs.
  Each series is a line through its points [x, y] or [x, y, lo, hi] (a band from lo to hi), with optional dots (one
  per training run) and an optional ring at `mark` (the first point at the dashed guide line). A legend names each
  series by its color. Nothing animates. On a slide (medium="slide") the text is larger, the axis titles bold, and the
  panels further apart, and the lines thicker. `emphasis` (a panel's index) keeps that panel at full strength and shows the
  others faint. `xlabel` and `ylabel` (the first panel's) replace the data's axis titles, so a slide can word them
  apart from the post; `note` is one small line under the plot that says how the experiment was run.

  <LinePanels client:visible data={difficulty} label="Sudoku-Extreme compute and accuracy by difficulty" />
-->
<script>
  import { ink } from '../../../bloggie/lib/colors.js'

  let { data, label, medium = 'blog', emphasis = null, xlabel = null, ylabel = null, note = null } = $props()
  const faint = (i) => emphasis !== null && i !== emphasis
  const slide = $derived(medium === 'slide')

  let width = $state(720)
  // Category labels closer than 44 px (a phone) overlap: every other one goes a line lower, and the axis title with them.
  const band = data.x.scale === 'band'
  const crowded = $derived(!slide && band && (width - 70) / data.x.labels.length < 44)
  const DROP = 13 // px
  const M = $derived(slide ? { top: 8, right: 16, bottom: 72, left: 84 } : { top: 8, right: 12, bottom: crowded ? 42 + DROP : 42, left: 58 })
  const PANEL = $derived(slide ? (data.panels.length > 1 ? 196 : 360) : data.panels.length > 1 ? 150 : 250)
  const GAP = $derived(slide ? 34 : 18)
  const iw = $derived(Math.max(200, width - M.left - M.right))
  const H = $derived(M.top + data.panels.length * PANEL + (data.panels.length - 1) * GAP + M.bottom)

  // x: a band per category, or log10 over the domain
  const x = $derived((v) => (band ? ((v + 0.5) / data.x.labels.length) * iw : ((Math.log10(v) - Math.log10(data.x.domain[0])) / (Math.log10(data.x.domain[1]) - Math.log10(data.x.domain[0]))) * iw))
  const xticks = band ? data.x.labels.map((l, k) => [k, l]) : data.x.ticks

  const top = (i) => i * (PANEL + GAP)
  const y = (P, i, v) => {
    const [a, b] = P.domain
    const u = P.scale === 'log' ? (Math.log10(v) - Math.log10(a)) / (Math.log10(b) - Math.log10(a)) : (v - a) / (b - a)
    return top(i) + PANEL * (1 - u)
  }
  const tickText = (P, v) => (P.scale === 'log' ? `10^${Math.round(Math.log10(v))}` : String(v))
  const line = (P, i, pts) => pts.map((p, k) => `${k ? 'L' : 'M'}${x(p[0]).toFixed(1)},${y(P, i, p[1]).toFixed(1)}`).join('')
  const area = (P, i, pts) => {
    const up = pts.map((p, k) => `${k ? 'L' : 'M'}${x(p[0]).toFixed(1)},${y(P, i, p[3]).toFixed(1)}`).join('')
    const down = [...pts].reverse().map((p) => `L${x(p[0]).toFixed(1)},${y(P, i, p[2]).toFixed(1)}`).join('')
    return `${up}${down}Z`
  }
  const names = [...new Map(data.panels.flatMap((P) => P.series).map((s) => [s.name, s])).values()]
  const colour = (s) => `var(--lp-${s.slot})`
  const lead = (s) => s.name === 'CRAM' || s.slot === 0 // the series drawn heaviest
  const strokeWidth = $derived((s) => (slide ? (lead(s) ? 5 : 4) : lead(s) ? 3 : 2))
</script>

<figure class="viz lp-fig" data-medium={medium}>
  <div class="lp-legend">
    {#each names as s (s.name)}<span><i style:background={colour(s)}></i>{s.name}</span>{/each}
  </div>
  <div bind:clientWidth={width}>
    <svg viewBox="0 0 {width} {H}" role="img" aria-label={label}>
      <g transform="translate({M.left},{M.top})">
        {#each data.panels as P, i}
          <g class="lp-panel" class:lp-faint={faint(i)}>
          {#each P.ticks as v}
            <line x1="0" x2={iw} y1={y(P, i, v)} y2={y(P, i, v)} style:stroke={ink.grid} />
            <text x="-8" y={y(P, i, v)} dy="0.32em" text-anchor="end" class="lp-tick" style:fill={ink.muted}>
              {#if P.scale === 'log'}10<tspan dy="-0.45em" class="lp-exp">{Math.round(Math.log10(v))}</tspan>{:else}{tickText(P, v)}{/if}
            </text>
          {/each}
          <line x1="0" x2="0" y1={top(i)} y2={top(i) + PANEL} style:stroke={ink.axis} />
          <line x1="0" x2={iw} y1={top(i) + PANEL} y2={top(i) + PANEL} style:stroke={ink.axis} />
          {#if P.guide !== undefined}
            <line x1="0" x2={iw} y1={y(P, i, P.guide)} y2={y(P, i, P.guide)} style:stroke={ink.muted} stroke-dasharray="5 4" />
            <text x={iw - 4} y={y(P, i, P.guide) + 4} dy="0.9em" text-anchor="end" class="lp-tick" style:fill={ink.muted}>{P.guide}%</text>
          {/if}
          <text transform="translate({slide ? -64 : -44},{top(i) + PANEL / 2}) rotate(-90)" text-anchor="middle" class="lp-axis" style:fill={emphasis === i ? ink.primary : ink.secondary}>{(i === 0 && ylabel) || P.ylabel}</text>
          {#each [...P.series].reverse() as s (s.name)}
            {#if s.pts[0].length === 4}<path d={area(P, i, s.pts)} style:fill={colour(s)} opacity="0.16" />{/if}
            {#each s.dots ?? [] as d}<circle cx={x(d[0])} cy={y(P, i, d[1])} r={slide ? 3 : 2.2} style:fill={colour(s)} opacity="0.35" />{/each}
            <path d={line(P, i, s.pts)} fill="none" style:stroke={colour(s)} stroke-width={strokeWidth(s)} stroke-linejoin="round" />
            {#if band || s.dots}
              {#each s.pts as p}<circle cx={x(p[0])} cy={y(P, i, p[1])} r={slide ? 4.5 : 3.5} style:fill={ink.surface} style:stroke={colour(s)} stroke-width="1.8" />{/each}
            {/if}
            {#if s.mark}<circle cx={x(s.mark[0])} cy={y(P, i, s.mark[1])} r={slide ? 7 : 5.5} style:fill={colour(s)} style:stroke={ink.surface} stroke-width="2" />{/if}
          {/each}
          </g>
        {/each}
        {#each xticks as [v, t], k}
          <text x={x(v)} y={H - M.top - M.bottom + (slide ? 22 : 16) + (crowded && k % 2 ? DROP : 0)} text-anchor="middle" class="lp-tick" style:fill={ink.muted}>{t}</text>
        {/each}
        <text x={iw / 2} y={H - M.top - M.bottom + (slide ? 62 : 35) + (crowded ? DROP : 0)} text-anchor="middle" class="lp-axis lp-xlabel" style:fill={ink.secondary}>{xlabel ?? data.x.label}</text>
      </g>
    </svg>
  </div>
  {#if note}<p class="lp-note">{note}</p>{/if}
</figure>

<style>
  .lp-fig {
    /* the categorical slots of ComputeSweep.svelte, so that a method keeps its color across the post */
    --lp-0: #2a78d6;
    --lp-1: #eb6834;
    --lp-2: #1baf7a;
    --lp-3: #eda100;
    --lp-4: #e87ba4;
    --lp-5: #008300;
    --lp-6: #6250d6;
    --lp-7: #e34948;
  }
  @media (prefers-color-scheme: dark) {
    :global(:root:where(:not([data-theme='light']))) .lp-fig {
      --lp-0: #3987e5;
      --lp-1: #d95926;
      --lp-2: #199e70;
      --lp-3: #c98500;
      --lp-4: #d55181;
      --lp-6: #9085e9;
      --lp-7: #e66767;
    }
  }
  :global(:root[data-theme='dark']) .lp-fig {
    --lp-0: #3987e5;
    --lp-1: #d95926;
    --lp-2: #199e70;
    --lp-3: #c98500;
    --lp-4: #d55181;
    --lp-6: #9085e9;
    --lp-7: #e66767;
  }
  svg {
    display: block;
    width: 100%;
    height: auto;
    overflow: visible;
  }
  .lp-legend {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem 1.1rem;
    font: 0.85rem var(--sans);
    color: var(--text-secondary);
    margin-bottom: 0.5rem;
  }
  .lp-legend i {
    display: inline-block;
    width: 1.4em;
    height: 3px;
    border-radius: 2px;
    vertical-align: middle;
    margin-right: 0.4em;
  }
  .lp-tick {
    font: 11px var(--sans);
    font-variant-numeric: tabular-nums;
  }
  .lp-exp {
    font-size: 0.75em;
  }
  .lp-axis {
    font: 12px var(--sans);
  }
  [data-medium='slide'] .lp-legend {
    font-size: 22px;
    gap: 0.3rem 1.6rem;
  }
  [data-medium='slide'] .lp-tick {
    font-size: 17px;
  }
  [data-medium='slide'] .lp-axis {
    font-size: 22px;
    font-weight: 700;
  }
  [data-medium='slide'] .lp-xlabel {
    font-size: 26px;
  }
  [data-medium='slide'] .lp-legend i {
    height: 5px;
  }
  .lp-fig p.lp-note {
    margin: 0.4rem 0 0;
    font: 0.74rem/1.45 var(--sans);
    color: var(--text-muted);
  }
  .lp-fig[data-medium='slide'] p.lp-note {
    margin-top: 14px;
    font-size: 15px;
    text-align: center;
  }
  /* a panel kept in view but out of focus (emphasis) */
  .lp-faint {
    opacity: 0.4;
  }
</style>
