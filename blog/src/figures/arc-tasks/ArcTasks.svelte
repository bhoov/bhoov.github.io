<!--
  ARC tasks, drawn once on the server (no script): every grid in ARC's own ten colors, one cell size for every
  grid of the figure, so a change of size shows. Used without a client directive, so it is static HTML and SVG
  in the page, in both downloads, and on a slide.

  <ArcTasks tasks={arcTasks.tasks} />                               the gallery (a post's figure, or a slide)
  <ArcTasks tasks={[arcTasks.tasks[0]]} layout="columns" answer="step" />   one task, on a problem slide

  data     data/arc-tasks.json of the maze post: { tasks: [{ id, rule, train: [{ input, output }], test }] }
  layout   gallery: each task a stack of rows, input → output, the last row its test and the answer, and its
                    rule under it; at most `pairs` examples per task (default 2)
           columns: one task, each pair a column, input above output; the test's output is a dashed "?"
  answer   the test output: shown (default), `ask` (the dashed "?" only), or `step` (the "?", then the answer as
           a build step of a slide: class `step`)
-->
<script>
  let { tasks, layout = 'gallery', pairs = 2, answer = 'show', caption = '', medium = 'blog' } = $props() // medium: 'slide' in a deck

  const ARC = ['#000000', '#0074d9', '#ff4136', '#2ecc40', '#ffdc00', '#aaaaaa', '#f012be', '#ff851b', '#7fdbff', '#870c25']
  const C = 10 // one cell, for every grid (a slide draws it 1.35 times larger)
  const ARROW = 44 // between an input and its output
  const size = (g) => ({ rows: g.length, cols: g[0].length })
  const cells = (g, x, y) => g.flatMap((row, r) => row.map((v, c) => ({ x: x + c * C, y: y + r * C, v })))

  // Gallery: rows of pairs; each row as tall as its larger grid, each column as wide as its widest grid.
  function stack(task) {
    const rows = [...task.train.slice(0, pairs), task.test]
    const inW = Math.max(...rows.map((p) => size(p.input).cols)) * C
    const outW = Math.max(...rows.map((p) => size(p.output).cols)) * C
    const GAP = 12
    const SPLIT = 20 // room above the test row for its dashed rule
    let y = 0
    const placed = rows.map((p, k) => {
      if (k === rows.length - 1) y += SPLIT
      const h = Math.max(size(p.input).rows, size(p.output).rows) * C
      const row = { p, y, h, test: k === rows.length - 1 }
      y += h + GAP
      return row
    })
    return { placed, inW, outW, W: inW + ARROW + outW, H: y - GAP, split: placed.at(-1).y - SPLIT / 2 - GAP / 2 }
  }

  // Columns: one task, each pair a column, input above output.
  function columns(task) {
    const all = [...task.train, task.test]
    const colW = Math.max(...all.flatMap((p) => [size(p.input).cols, size(p.output).cols])) * 22
    const inH = Math.max(...all.map((p) => size(p.input).rows)) * 22
    const outH = Math.max(...all.map((p) => size(p.output).rows)) * 22
    const GAP = 46, SPLIT = 30, DROP = 64
    const x0 = (k) => k * (colW + GAP) + (k === all.length - 1 ? SPLIT : 0)
    return { all, colW, inH, outH, DROP, x0, W: x0(all.length - 1) + colW, H: inH + DROP + outH + 4, split: x0(all.length - 1) - GAP / 2 - SPLIT / 2 }
  }
</script>

{#snippet grid(g, x, y, c = C)}
  <g class="arc-grid">
    {#each g as row, r}{#each row as v, q}<rect x={x + q * c} y={y + r * c} width={c} height={c} style:fill={ARC[v]} />{/each}{/each}
    <rect x={x} y={y} width={size(g).cols * c} height={size(g).rows * c} class="arc-frame" />
  </g>
{/snippet}

{#snippet ask(g, x, y, c = C)}
  <rect x={x} y={y} width={size(g).cols * c} height={size(g).rows * c} rx="5" class="arc-ask" />
  <text x={x + (size(g).cols * c) / 2} y={y + (size(g).rows * c) / 2} dy=".35em" text-anchor="middle" class="arc-ask-mark"
    style:font-size="{Math.min(size(g).cols, size(g).rows) * c * 0.5}px">?</text>
{/snippet}

<figure class="arc-tasks arc-{layout}" data-medium={medium}>
  {#if layout === 'columns'}
    {@const t = columns(tasks[0])}
    <svg class="arc-columns-svg" viewBox="-2 -2 {t.W + 4} {t.H}" role="img"
      aria-label="An ARC task: {tasks[0].train.length} example pairs, each a small input grid above its output grid, then a test input whose output is to be given.">
      {#each t.all as p, k}
        {@const test = k === t.all.length - 1}
        {@const ix = t.x0(k) + (t.colW - size(p.input).cols * 22) / 2}
        {@const ox = t.x0(k) + (t.colW - size(p.output).cols * 22) / 2}
        {@const ax = t.x0(k) + t.colW / 2}
        {@render grid(p.input, ix, 0, 22)}
        <path d="M {ax} {t.inH + 12} V {t.inH + t.DROP - 20}" class="arc-arrow" />
        <path d="M {ax - 10} {t.inH + t.DROP - 24} L {ax} {t.inH + t.DROP - 10} L {ax + 10} {t.inH + t.DROP - 24} z" class="arc-arrow-head" />
        {#if !test || answer === 'show'}
          {@render grid(p.output, ox, t.inH + t.DROP, 22)}
        {:else}
          {@render ask(p.output, ox, t.inH + t.DROP, 22)}
          {#if answer === 'step'}<g class="step">{@render grid(p.output, ox, t.inH + t.DROP, 22)}</g>{/if}
        {/if}
      {/each}
      <path d="M {t.split} 0 V {t.H - 4}" class="arc-split" />
    </svg>
  {:else}
    <div class="arc-gallery">
      {#each tasks as task (task.id)}
        {@const s = stack(task)}
        <div class="arc-task">
          <svg viewBox="-2 -2 {s.W + 4} {s.H + 4}" style:--w="{s.W + 4}px" role="img"
            aria-label="ARC task {task.id}: {Math.min(pairs, task.train.length)} example pairs, input then output, then the test input and its output. The rule: {task.rule}.">
            {#each s.placed as row}
              {@const iy = row.y + (row.h - size(row.p.input).rows * C) / 2}
              {@const oy = row.y + (row.h - size(row.p.output).rows * C) / 2}
              {@const ix = s.inW - size(row.p.input).cols * C}
              {@render grid(row.p.input, ix, iy)}
              <path d="M {s.inW + 12} {row.y + row.h / 2} H {s.inW + ARROW - 20}" class="arc-arrow" />
              <path d="M {s.inW + ARROW - 24} {row.y + row.h / 2 - 9} L {s.inW + ARROW - 10} {row.y + row.h / 2} L {s.inW + ARROW - 24} {row.y + row.h / 2 + 9} z" class="arc-arrow-head" />
              {#if row.test && answer !== 'show'}
                {@render ask(row.p.output, s.inW + ARROW, oy)}
                {#if answer === 'step'}<g class="step">{@render grid(row.p.output, s.inW + ARROW, oy)}</g>{/if}
              {:else}
                {@render grid(row.p.output, s.inW + ARROW, oy)}
                {#if row.test}<rect x={s.inW + ARROW - 5} y={oy - 5} width={size(row.p.output).cols * C + 10} height={size(row.p.output).rows * C + 10} rx="5" class="arc-answer" />{/if}
              {/if}
            {/each}
            <path d="M 0 {s.split} H {s.W}" class="arc-split" />
          </svg>
          <p class="arc-rule">{task.rule}</p>
        </div>
      {/each}
    </div>
  {/if}
  {#if caption}<figcaption>{caption}</figcaption>{/if}
</figure>

<style>
  .arc-tasks {
    margin: 1.5rem 0;
  }
  /* In a post the four tasks sit in one row: the figure's mount is a little wider than the Sudoku demo's. */
  :global(.wrap > .arc-mount) {
    --wide-width: 64rem;
  }
  .arc-gallery {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    align-items: flex-start;
    gap: 1.5rem 2rem;
  }
  .arc-task {
    display: flex;
    flex-direction: column;
    align-items: center;
    max-width: 100%;
  }
  /* One cell is the same size in every task: an SVG is as wide as its viewBox, in CSS pixels, at most the column. */
  .arc-task svg {
    display: block;
    width: var(--w);
    max-width: 100%;
    height: auto;
  }
  .arc-rule {
    max-width: 14rem;
    margin: 0.5rem 0 0;
    text-align: center;
    font: 0.85rem/1.35 var(--sans);
    color: var(--text-secondary);
  }
  .arc-columns-svg {
    display: block;
    width: 100%;
    height: auto;
    overflow: visible;
  }
  figcaption {
    margin-top: 1rem;
    font: 0.85rem/1.5 var(--sans);
    color: var(--text-secondary);
  }
  /* ARC draws a thin gray line between cells; a frame around each grid keeps a black grid visible on a dark page. */
  .arc-grid rect {
    stroke: #555;
    stroke-width: 1;
  }
  .arc-grid .arc-frame {
    fill: none;
    stroke: var(--text-muted);
    stroke-width: 1.5;
  }
  .arc-arrow {
    stroke: var(--text-muted);
    stroke-width: 3;
  }
  .arc-arrow-head {
    fill: var(--text-muted);
  }
  .arc-split {
    stroke: var(--axis);
    stroke-width: 2;
    stroke-dasharray: 8 6;
  }
  /* The output to give: a dashed orange "?", or the answer inside a dashed orange frame. */
  .arc-ask,
  .arc-answer {
    fill: none;
    stroke: var(--series-2);
    stroke-width: 3;
    stroke-dasharray: 9 6;
  }
  .arc-ask-mark {
    font-family: var(--sans);
    font-weight: 700;
    fill: var(--series-2);
  }

  /* On a problem slide, one task takes the wider column; the anchors beside it are short. */
  :global(.slide.problem .slide-body:has(> .arc-columns)) {
    grid-template-columns: minmax(0, 1.3fr) minmax(0, 0.7fr);
  }
  :global(.slide) .arc-tasks {
    margin: 0;
  }
  /* On a slide the gallery is one row, its cells larger, and its rules are read from the back of the room. */
  :global(.slide) .arc-task svg {
    width: calc(var(--w) * 1.35);
  }
  /* One row; each task's grids share a row (centered) and its rule the row below, so rules line up across tasks of
     different sizes. */
  :global(.slide) .arc-gallery {
    display: grid;
    grid-auto-flow: column;
    grid-template-rows: auto auto;
    justify-content: center;
    column-gap: 72px;
    margin-top: 28px;
  }
  :global(.slide) .arc-task {
    display: grid;
    grid-template-rows: subgrid;
    grid-row: span 2;
    justify-items: center;
    align-items: center;
  }
  :global(.slide) .arc-task .arc-rule {
    align-self: start;
  }
  :global(.slide) .arc-rule {
    max-width: 400px;
    margin-top: 20px;
    font-size: 40px;
    line-height: 1.2;
  }
  :global(.slide) figcaption {
    display: none;
  }
</style>
