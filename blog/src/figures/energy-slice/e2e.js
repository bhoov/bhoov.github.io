// EnergySlice: training lowers the energy of the real solution and raises the fake ones, until the real solution is the
// board with the lowest energy (the bottom of the well), and Reset goes back to the first step.
// Run by bloggie/e2e/run.js (bloggie/e2e/figures.js loads it); see bloggie/e2e/figures.js for what a check file exports.
import { $island, click, expect } from 'bloggie/e2e/helpers.js'
import { REAL } from './slice.js'

const state = (i) => `(() => { const d = ${$island(i)}.querySelector('.es-fig').dataset; return { step: Number(d.step), loss: Number(d.loss), argmin: Number(d.argmin) } })()`

async function energySlice(page, i) {
  const start = await page.evaluate(state(i))
  expect(start.step === 0, `the figure starts at step ${start.step}, not 0: it must wait for Play`)
  expect(start.argmin !== REAL, `before training, the lowest energy is already at the real solution (board ${REAL})`)
  await page.evaluate(click(i, 'play'))
  // About 15 steps per second; the real solution reaches the bottom by step 20 (slice.js).
  await page.waitFor(`${state(i)}.step >= 40`, { timeout: 15000, what: 'training step 40' })
  await page.evaluate(click(i, 'play')) // pause
  const trained = await page.evaluate(state(i))
  expect(trained.argmin === REAL, `after ${trained.step} steps the lowest energy is at board ${trained.argmin}, not the real solution (board ${REAL})`)
  expect(trained.loss < start.loss, `the loss rose from ${start.loss} to ${trained.loss}`)
  await page.evaluate(click(i, 'reset'))
  await page.waitFor(`${state(i)}.step === 0`, { timeout: 3000, what: 'Reset to go back to step 0' })
  return { start: `step 0, lowest energy at board ${start.argmin}, loss ${start.loss}`, trained: `step ${trained.step}, lowest energy at board ${trained.argmin} (the real solution), loss ${trained.loss}`, reset: 'step 0' }
}

export const checks = { EnergySlice: energySlice }
