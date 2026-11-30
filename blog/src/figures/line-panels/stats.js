// Summary statistics of make-data.mjs, as numpy computes them (percentile with linear interpolation).
export const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length

export function percentile(v, q) {
  const s = [...v].sort((a, b) => a - b)
  const i = ((s.length - 1) * q) / 100
  const lo = Math.floor(i)
  return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (i - lo)
}

export const median = (v) => percentile(v, 50)
