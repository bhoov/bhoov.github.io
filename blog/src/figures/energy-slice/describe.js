// Text for the agent download: what EnergySlice.svelte shows, with a trace computed by its numerics (slice.js).
import { table } from '../../../bloggie/lib/describe.js'
import { newSlice, energies, probs, loss, trainStep, V, REAL, BETA, STEPS } from './slice.js'

export const sources = ['src/figures/energy-slice/slice.js']

let cached = null
export function describe() {
  if (!cached) {
    const s = newSlice()
    cached = []
    for (const k of [0, 10, 20, 50, 120, STEPS]) {
      while (s.step < k) trainStep(s)
      const e = energies(s)
      let best = 0
      for (let a = 1; a < V; a++) if (e[a] < e[best]) best = a
      cached.push([String(k), loss(s).toFixed(3), String(best), probs(s)[REAL].toFixed(3)])
    }
  }
  return `<h4>Figure: training lowers the real solution and raises the fakes</h4>
<p>Interactive on the site; it starts when the reader presses play and loops after ${STEPS} training steps. The horizontal axis is a row of ${V} possible Sudoku boards, drawn as dots: board ${REAL} is the real solution y (green, labelled "real solution y"), and every other board is a fake solution (gray, labelled "fake solutions p⁻"). The vertical axis is the energy E (higher up). A black curve gives the energy of each board, a sum of 9 Gaussian bumps along the row with learned weights. A green arrow points down from the real solution's energy; gray arrows point up from each fake board's energy, with opacity the square root of the probability p ∝ exp(−βE) that the model gives it (β = ${BETA}). Each step is gradient descent on L = β E(real) + log Σ exp(−β E): it lowers the energy of the real solution and raises the energy of each board by its probability. From the start, whose lowest board is far from the real one, the real solution becomes the lowest board within about 20 steps, and its well keeps deepening.</p>
<p>Controls: play/pause and reset; readout: training step.</p>
${table(['training step', 'loss L', 'lowest-energy board', 'p(real solution)'], cached)}`
}
