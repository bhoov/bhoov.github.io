// This blog's symbol roles: the role a math symbol plays, one color each, the same in every post and deck. Bloggie reads
// them (bloggie/lib/roles.js): each `name` is a TeX macro, `$\state{\boldsymbol{v}_i}$`, and Post.astro shows a key of
// the roles a post uses under its byline. `example` is the symbol <RoleKey /> shows; `light` and `dark` are the colors.
//
// The colors come from the figures: the state is blue, as φ and the beliefs are; the truth is green, as a right answer
// is; couplings are orange, as positive couplings are in the Sudoku figure; the given is violet, a hue no figure uses.
// Validated (dataviz validate_palette.js, all pairs): CVD ΔE ≥ 9.3 and normal-vision ΔE ≥ 16.3 in both modes, each
// ≥ 3:1 on the surface. The negatives are the figures' light gray (--text-muted), 3.4:1 on white, so that they read as
// "everything else" beside the colored roles. The dark mode's violet is lighter than the chart-mark band, so that it parts from the blue by
// lightness; the band is for marks, not text.
export const roles = [
  { name: 'state', label: 'state', meaning: 'what descent changes', example: '\\boldsymbol{x}', light: '#2a78d6', dark: '#3987e5' },
  { name: 'coupling', label: 'couplings', meaning: 'the weights between units', example: '\\boldsymbol{\\xi}', light: '#eb6834', dark: '#d95926' },
  { name: 'given', label: 'given', meaning: 'what the input fixes', example: '\\boldsymbol{b}', light: '#4a3aa7', dark: '#c4b5fd' },
  { name: 'truth', label: 'truth', meaning: 'the true answer', example: '\\boldsymbol{y}', light: '#18a372', dark: '#1baf7a' },
  { name: 'negative', label: 'negatives', meaning: 'the fake answers training pushes up', example: '\\boldsymbol{p}^-', light: '#858b97', dark: '#898781' },
]
