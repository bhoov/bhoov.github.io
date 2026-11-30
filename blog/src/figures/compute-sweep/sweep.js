// Numerics of ComputeSweep (the paper's Figure 2a): each method's accuracy-compute frontier, and CRAM's cheapest point
// that matches a looped model's best accuracy. A point is { flop, mean, lo, hi, setting }: mean flop per puzzle, and
// the share of puzzles solved (mean over three training runs, lowest and highest run).

// The points that no cheaper (or equally cheap) point beats: what the method can reach within each compute budget.
export function frontier(points) {
  const sorted = [...points].sort((a, b) => a.flop - b.flop || b.mean - a.mean)
  const out = []
  for (const p of sorted) if (!out.length || p.mean > out.at(-1).mean) out.push(p)
  return out
}

// CRAM's cheapest point that solves at least `mean` of the puzzles (null if none does).
export const match = (cram, mean) => cram.find((p) => p.mean >= mean) ?? null

// For each looped model: its most accurate point, CRAM's cheapest point at least as accurate, and their FLOP ratio.
// CRAM's points are 8 caps per decade, so its matching point is an upper bound on what it needs (the ratio is a lower
// bound).
export function ratios({ cram, looped }) {
  return looped.map((m) => {
    const best = m.points.at(-1)
    const c = match(cram.points, best.mean)
    return { name: m.name, best, cram: c, ratio: c ? best.flop / c.flop : null }
  })
}
