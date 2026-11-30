// The worker of the CRAM post's puzzles figure (puzzles-figure.js starts it): it runs the searches of
// puzzles-engine.js off the page's main thread, one at a time, and returns each trajectory.
// Messages in:  { type: 'init', data: { task: json } }   the four exported files
//               { type: 'solve', key, task, index, seed }  solve pool puzzle `index` of `task`
// Messages out: { type: 'progress', key, moves }          during a long search, about every 16,000 moves
//               { type: 'done', key, result }             the trajectory (puzzles-engine.js solve)
// The engine is loaded with this file's own version query, so that a new engine is not taken from a stale cache.
const version = new URL(import.meta.url).searchParams.get('v') || ''
const engine = import(`./puzzles-engine.js${version ? `?v=${version}` : ''}`)
let models = {}

self.onmessage = async ({ data: msg }) => {
  const E = await engine
  if (msg.type === 'init') {
    models = Object.fromEntries(Object.entries(msg.data).map(([task, json]) => [task, E.build(json)]))
    return
  }
  const model = models[msg.task]
  const result = E.solve(model, model.pool[msg.index], {
    seed: msg.seed, chains: E.CHAINS[msg.task], budget: E.BUDGET[msg.task], maxFrames: 240, maxPoints: 1200,
    onProgress: (moves) => self.postMessage({ type: 'progress', key: msg.key, moves }),
  })
  const transfer = [result.trace.t.buffer, result.trace.E.buffer, ...result.frames.map((f) => f.boards.buffer)]
  self.postMessage({ type: 'done', key: msg.key, result }, transfer)
}
