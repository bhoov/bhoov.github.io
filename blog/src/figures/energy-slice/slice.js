// One column of the energy-blog's energy-fit figure: the training objective on a single line of answers. The answers are V boards,
// placed along a line so that similar boards sit close together, and one of them is the real solution. The energy is
// a sum of KY Gaussian bumps along the line, E(y) = sum_l c_l psi_l(y), and training lowers the energy of the real
// solution and raises the energy of every board in proportion to its probability:
//   L(c) = beta E(y_real) + log sum_y exp(-beta E(y))
//   dL/dc_l = beta [ psi_l(y_real) - sum_y p(y) psi_l(y) ],   p(y) = softmax_y(-beta E(y))
//
// API
//   V, YS, REAL, BETA, STEPS   the number of boards, their positions on [-1, 1], the index of the real solution, the
//                              inverse temperature, and the length of a run
//   newSlice()                 { c: Float64Array(KY), step: 0 }, the bump weights at the start of a run
//   energies(s, out)           E(y) for every board, into out (Float64Array(V)); returns out
//   probs(s, out)              p(y) for every board, into out; returns out
//   loss(s)                    L
//   trainStep(s)               one gradient step on L, in place
//   range()                    [lowest, highest] energy of any board over a whole run, for a fixed energy axis
export const V = 41
export const KY = 9
export const SY = 0.22 // std of each bump
export const BETA = 4
export const LR = 0.01
export const STEPS = 240
export const REAL = 30
export const YS = Float64Array.from({ length: V }, (_, a) => -1 + (2 * a) / (V - 1))
const CY = Float64Array.from({ length: KY }, (_, l) => -1 + (2 * l) / (KY - 1))
const PSI = Array.from({ length: V }, (_, a) => Float64Array.from(CY, (c) => Math.exp(-(((YS[a] - c) / SY) ** 2) / 2)))

// The start: a smooth energy whose lowest boards are far from the real solution.
const START = [0.1, -0.15, -0.35, -0.2, 0.05, 0.2, 0.3, 0.15, 0.05]

export function newSlice() {
  return { c: Float64Array.from(START), step: 0 }
}

export function energies(s, out = new Float64Array(V)) {
  for (let a = 0; a < V; a++) {
    let e = 0
    for (let l = 0; l < KY; l++) e += s.c[l] * PSI[a][l]
    out[a] = e
  }
  return out
}

export function probs(s, out = new Float64Array(V)) {
  energies(s, out)
  const m = Math.min(...out)
  let z = 0
  for (let a = 0; a < V; a++) z += (out[a] = Math.exp(-BETA * (out[a] - m)))
  for (let a = 0; a < V; a++) out[a] /= z
  return out
}

export function loss(s) {
  const e = energies(s)
  const m = Math.min(...e)
  let z = 0
  for (let a = 0; a < V; a++) z += Math.exp(-BETA * (e[a] - m))
  return BETA * e[REAL] - BETA * m + Math.log(z)
}

const p = new Float64Array(V)
export function trainStep(s) {
  probs(s, p)
  for (let l = 0; l < KY; l++) {
    let g = PSI[REAL][l]
    for (let a = 0; a < V; a++) g -= p[a] * PSI[a][l]
    s.c[l] -= LR * BETA * g
  }
  s.step++
}

let cached = null
export function range() {
  if (cached) return cached
  const s = newSlice()
  const e = new Float64Array(V)
  let lo = Infinity
  let hi = -Infinity
  for (let k = 0; k <= STEPS; k++) {
    energies(s, e)
    for (const v of e) { lo = Math.min(lo, v); hi = Math.max(hi, v) }
    trainStep(s)
  }
  return (cached = [lo, hi])
}
