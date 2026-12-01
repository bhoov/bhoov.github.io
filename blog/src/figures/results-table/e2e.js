// ResultsTable: one row per model, CRAM highlighted and at least as accurate as every looped model on both tasks, CRAM
// fit in seconds where the looped models take hours, and the task switch shows the task it names.
// Run by bloggie/e2e/run.js (bloggie/e2e/figures.js loads it); see bloggie/e2e/figures.js for what a check file exports.
import { $island, expect } from 'bloggie/e2e/helpers.js'

async function resultsTable(page, i) {
  const rows = await page.evaluate(`[...${$island(i)}.querySelectorAll('tbody tr')].map((tr) => ({ kind: tr.className.split(' ').find((c) => ['looped', 'cram', 'hand'].includes(c)), name: tr.querySelector('th').textContent.trim(), sudoku: parseFloat(tr.querySelector('td.sudoku.first').textContent), maze: parseFloat(tr.querySelector('td.maze.first').textContent), fit: [...tr.querySelectorAll('.fit-text')].map((f) => f.textContent.trim()) }))`)
  const cram = rows.find((r) => r.kind === 'cram')
  const looped = rows.filter((r) => r.kind === 'looped')
  expect(cram, `no highlighted CRAM row among ${rows.map((r) => r.name).join(', ')}`)
  expect(looped.length >= 7, `${looped.length} looped models, not the seven baselines`)
  for (const task of ['sudoku', 'maze']) {
    const best = looped.reduce((a, b) => (b[task] > a[task] ? b : a))
    expect(Number.isFinite(cram[task]) && cram[task] >= best[task], `${task}: CRAM solves ${cram[task]}%, ${best.name} ${best[task]}%`)
  }
  expect(cram.fit.every((f) => / s$/.test(f)), `CRAM's fit times are ${cram.fit.join(', ')}, not seconds`)
  const slow = looped.filter((r) => !r.fit.every((f) => / h$/.test(f)))
  expect(!slow.length, `fit times not in hours: ${slow.map((r) => `${r.name} ${r.fit.join(', ')}`).join('; ')}`)
  // The switch (shown on a narrow screen, not on a slide) sets the task shown, and is left on the task it started with.
  if ((await page.evaluate(`${$island(i)}.querySelector('.rt-fig').dataset.medium`)) === 'slide') return { rows: rows.length, cram: `${cram.sudoku}% and ${cram.maze}% solved, fit ${cram.fit.join(' and ')}` }
  const pick = (label) => page.evaluate(`[...${$island(i)}.querySelectorAll('.rt-switch button')].find((b) => b.textContent === ${JSON.stringify(label)}).click()`)
  await pick('Maze-Unique')
  const maze = await page.evaluate(`${$island(i)}.querySelector('.rt-fig').dataset.task`)
  await pick('Sudoku-Extreme')
  const sudoku = await page.evaluate(`${$island(i)}.querySelector('.rt-fig').dataset.task`)
  expect(maze === 'maze' && sudoku === 'sudoku', `the switch shows ${maze} for Maze-Unique and ${sudoku} for Sudoku-Extreme`)
  return { rows: rows.length, cram: `${cram.sudoku}% and ${cram.maze}% solved, fit ${cram.fit.join(' and ')}`, switch: 'maze, sudoku' }
}

export const checks = { ResultsTable: resultsTable }
