// Parsing and formats of ResultsTable (the paper's Table 2): fit times to seconds, flop counts as m × 10ⁿ.

const UNIT = { s: 1, min: 60, h: 3600 }

// "1.2 h", "59 min", "0.04 s" in seconds; "none" (a hand-set energy is not trained) is null.
export function seconds(text) {
  if (text === 'none') return null
  const m = /^([\d.]+) (s|min|h)$/.exec(text)
  if (!m) throw new Error(`fit time ${text}`)
  return Math.round(Number(m[1]) * UNIT[m[2]] * 1e6) / 1e6
}

const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹'
// 8.37e5 as "8.37 × 10⁵" (three significant digits, as the paper prints them)
export function flopText(v) {
  const e = Math.floor(Math.log10(v))
  const m = v / 10 ** e
  return `${m.toFixed(2)} × 10${[...String(e)].map((d) => SUP[d]).join('')}`
}

// 8.37e5 as its parts { m: '8.37', e: 5 }, for a table cell that sets the exponent as a real superscript
export function flopParts(v) {
  const e = Math.floor(Math.log10(v))
  return { m: (v / 10 ** e).toFixed(2), e }
}
