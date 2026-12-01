// ComputeSweep: the entrance ends on the finished figure (on a slide, after the deck's three clicks), the callout gives
// the ratio the post states for EBR (282× fewer operations), the table gives each looped model's ratio (about 128,000×
// for EqR, as the post rounds it), and hovering a point shows its numbers.
// Run by bloggie/e2e/run.js (bloggie/e2e/figures.js loads it); see bloggie/e2e/figures.js for what a check file exports.
import { $island, expect } from 'bloggie/e2e/helpers.js'

const fig = (i) => `${$island(i)}.querySelector('.cs-fig')`
const done = (i) => `!${fig(i)}.hasAttribute('data-playing')`

async function computeSweep(page, i) {
  const slide = (await page.evaluate(`${fig(i)}.dataset.medium`)) === 'slide'
  if (slide) {
    // The slide opens on empty axes; each of the deck's clicks plays one part. → goes to the next click (lib/slides.js).
    const steps = `${fig(i)}.querySelectorAll('.cs-step')`
    expect(!(await page.evaluate(done(i))), 'the slide opens on the finished figure, not on empty axes')
    for (let k = 0; k < 3 && (await page.evaluate(`[...${steps}].filter((s) => s.classList.contains('shown')).length`)) < 3; k++) {
      await page.cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 })
      await page.cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 })
      await new Promise((r) => setTimeout(r, 3200))
    }
  }
  await page.waitFor(done(i), { timeout: 15000, what: 'the entrance to end' })
  const callout = await page.evaluate(`${fig(i)}.querySelector('.cs-times')?.textContent ?? null`)
  expect(callout === '282×', `the arrow's callout reads ${callout}, not 282× (the post's ratio for EBR)`)
  const table = await page.evaluate(`Object.fromEntries([...${fig(i)}.querySelectorAll('.cs-table tbody tr')].map((tr) => [tr.cells[0].textContent, tr.querySelector('.cs-fewer').textContent]))`)
  const ratio = (cell) => Number(Number(cell?.replace(/[^\d.]/g, '')).toPrecision(3)) // to the post's three figures
  expect(ratio(table.EBR) === 282 && ratio(table.EqR) === 128000, `the table gives EBR ${table.EBR} and EqR ${table.EqR}, not 282× and 128,000×`)
  expect(Object.keys(table).length === 7, `the table has ${Object.keys(table).length} looped models, not 7`)
  // Hover CRAM's most accurate point in the upper panel: the tooltip names CRAM and its numbers.
  const tip = await page.evaluate(`(() => {
    const f = ${fig(i)}
    const hit = f.querySelector('rect.hit')
    const dots = [...f.querySelectorAll('g.method')].filter((g) => g.querySelector('path').getAttribute('stroke-width') === '2.5').flatMap((g) => [...g.querySelectorAll('circle')])
    const box = dots.at(-1).getBoundingClientRect()
    hit.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: box.left + box.width / 2, clientY: box.top + box.height / 2 }))
    return new Promise((r) => requestAnimationFrame(() => r(f.querySelector('.cs-tip')?.textContent.replace(/\\s+/g, ' ').trim() ?? null)))
  })()`)
  expect(tip && /CRAM/.test(tip) && /solved/.test(tip) && /Gflop per puzzle/.test(tip), `hovering CRAM's top point shows ${tip ?? 'no tooltip'}`)
  await page.evaluate(`${fig(i)}.querySelector('rect.hit').dispatchEvent(new PointerEvent('pointerleave'))`)
  return { callout, table, tip }
}

export const checks = { ComputeSweep: computeSweep }
