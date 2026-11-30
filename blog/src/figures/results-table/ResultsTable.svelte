<!--
  The paper's Table 2: each model's test accuracy, nonzero parameters, inference flop per puzzle and fit time on
  Sudoku-Extreme and Maze-Unique. The CRAM row is highlighted; the hand-set row
  (weights set by hand from the rules, no training) is gray, as in the paper. On a narrow screen a switch shows one
  task at a time, as on a slide (medium="slide"), where `task` picks the first one shown; task="both" shows both tasks
  on a slide. Nothing animates.

  <ResultsTable client:visible data={resultsTable} />
  data: data/results-table.json, written by make-data.mjs from RESULTS.md of the code repository.
-->
<script>
  import { flopParts } from './table.js'

  let { data, medium = 'blog', task: firstTask = 'sudoku' } = $props()

  const TASKS = [
    { key: 'sudoku', label: 'Sudoku-Extreme' },
    { key: 'maze', label: 'Maze-Unique' },
  ]
  let task = $state(firstTask) // shown alone on a narrow screen and on a slide
  const solvedText = (c) => c.solved.toFixed(2)
</script>

<figure class="viz rt-fig" data-medium={medium} data-task={task}>
  <div class="rt-switch" role="group" aria-label="Task">
    {#each TASKS as t}
      <button type="button" class:on={task === t.key} aria-pressed={task === t.key} onclick={() => (task = t.key)}>{t.label}</button>
    {/each}
  </div>
  <div class="rt-scroll">
    <table>
      <thead>
        <tr class="group">
          <th rowspan="2" class="name">Model</th>
          {#each TASKS as t}<th colspan="4" class="task {t.key}">{t.label}</th>{/each}
        </tr>
        <tr>
          {#each TASKS as t}
            <th class="{t.key} first">Solved (%)</th>
            <th class={t.key}>Params</th>
            <th class={t.key}>flop / puzzle</th>
            <th class="{t.key} fit">Fit time</th>
          {/each}
        </tr>
      </thead>
      <tbody>
        {#each data.rows as r (r.name)}
          <tr class={r.kind}>
            <th scope="row" class="name">{#if r.kind === 'hand'}(hand-set){:else}{r.name}{/if}{#if r.kind === 'hand'}<sup>‡</sup>{/if}</th>
            {#each TASKS as t}
              {@const c = r[t.key]}
              <td class="{t.key} first">
                {solvedText(c)}{#if c.published}<sup>†</sup>{:else}<span class="sd"> ±{c.sd.toFixed(2)}</span>{/if}
              </td>
              <td class={t.key}>{c.params}</td>
              {@const f = flopParts(c.flop)}
              <td class={t.key}>{f.m} × 10<sup class="exp">{f.e}</sup></td>
              <td class="{t.key} fit">
                <span class="fit-text">{c.fit === 'none' ? '—' : c.fit}</span>
              </td>
            {/each}
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
  <p class="rt-notes">
    Solved: mean ± SD over three training runs. Params: nonzero parameters. flop / puzzle: mean inference operations
    per puzzle, every search chain and failed search included. Fit time: one run on one H200.
    <sup>†</sup> Published accuracy, shown where our reproduction scored lower.
    <sup>‡</sup> Weights set by hand from the task's rules; Params counts unique nonzero values.
  </p>
</figure>

<style>
  .rt-fig {
    font-family: var(--sans);
  }
  .rt-scroll {
    overflow-x: auto;
  }
  .rt-fig table {
    width: 100%;
    margin: 0;
    border-collapse: collapse;
    font-size: 0.92rem;
    font-variant-numeric: tabular-nums;
    line-height: 1.35;
  }
  th,
  td {
    padding: 0.38rem 0.55rem;
    text-align: right;
    white-space: nowrap;
    border-bottom: 1px solid var(--rule);
  }
  thead th {
    font-weight: 600;
    color: var(--text-secondary);
    font-size: 0.82rem;
    vertical-align: bottom;
    border-bottom-color: var(--axis);
  }
  thead tr.group th.task {
    text-align: center;
    color: var(--text-primary);
    font-size: 0.9rem;
    border-bottom: 1px solid var(--axis);
  }
  .name {
    text-align: left;
    padding-left: 0.4rem;
  }
  tbody th,
  tbody td {
    vertical-align: top;
  }
  tbody th {
    font-weight: 600;
    color: var(--text-primary);
  }
  .first,
  th.task {
    border-left: 1px solid var(--rule);
  }
  td {
    color: var(--text-secondary);
  }
  .sd {
    color: var(--text-muted);
    font-size: 0.78rem;
  }
  sup {
    font-size: 0.65rem;
    color: var(--text-muted);
    margin-left: 0.05rem;
  }
  tr.cram th,
  tr.cram td {
    background: color-mix(in srgb, var(--series-1) 10%, transparent);
    color: var(--text-primary);
    font-weight: 700;
  }
  tr.cram .sd {
    color: var(--text-secondary);
    font-weight: 400;
  }
  tr.hand th,
  tr.hand td {
    color: var(--text-muted);
    font-weight: 400;
  }
  td.fit {
    min-width: 5.5rem;
  }
  .fit-text {
    display: block;
  }
  sup.exp {
    font-size: 0.8em;
    color: inherit;
    margin-left: 0.04em;
    vertical-align: baseline;
    position: relative;
    top: -0.45em;
  }
  .rt-notes {
    margin: 0.6rem 0 0;
    font-size: 0.74rem;
    line-height: 1.5;
    color: var(--text-muted);
  }
  .rt-switch {
    display: none;
    gap: 0.25rem;
    margin-bottom: 0.6rem;
  }
  .rt-switch button {
    font: 0.78rem var(--sans);
    padding: 0.3rem 0.7rem;
    border: 1px solid var(--axis);
    border-radius: 999px;
    background: none;
    color: var(--text-secondary);
    cursor: pointer;
  }
  .rt-switch button.on {
    background: var(--text-primary);
    border-color: var(--text-primary);
    color: var(--surface-1);
  }
  /* a narrow screen: one task at a time */
  @media (max-width: 760px) {
    .rt-switch {
      display: flex;
    }
    .rt-fig[data-task='sudoku'] .maze,
    .rt-fig[data-task='maze'] .sudoku {
      display: none;
    }
  }
  /* a slide: one task (the `task` prop) and its slide, so the table's text is large enough for a room, or both tasks
     (task="both"); the notes are said, not shown */
  .rt-fig[data-medium='slide'][data-task='sudoku'] .maze,
  .rt-fig[data-medium='slide'][data-task='maze'] .sudoku,
  .rt-fig[data-medium='slide'] .rt-notes {
    display: none;
  }
  .rt-fig[data-medium='slide'] .rt-scroll {
    display: flex;
    justify-content: center;
  }
  /* the site stacks a table's rows on a phone; a number means nothing without its column, so these stay rows */
  @media (max-width: 520px) {
    .rt-fig table {
      display: table;
    }
    .rt-fig thead {
      display: table-header-group;
    }
    .rt-fig tbody {
      display: table-row-group;
    }
    .rt-fig tr {
      display: table-row;
    }
    .rt-fig th,
    .rt-fig td {
      display: table-cell;
    }
    .rt-fig[data-task='sudoku'] .maze,
    .rt-fig[data-task='maze'] .sudoku {
      display: none;
    }
    .rt-fig th,
    .rt-fig td {
      padding: 0.35rem 0.2rem;
    }
    .rt-fig .name {
      padding-left: 0.1rem;
    }
    td.fit {
      min-width: 0;
    }
    .rt-fig table {
      font-size: 0.7rem;
    }
    .rt-fig thead th {
      font-size: 0.68rem;
      white-space: normal;
    }
    .rt-fig thead tr.group th.task {
      font-size: 0.78rem;
    }
    .sd {
      display: block;
      font-size: 0.62rem;
    }
  }
</style>
