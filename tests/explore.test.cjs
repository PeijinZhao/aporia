const { test } = require('node:test')
const assert = require('node:assert/strict')
const {
  analyze, evaluate, parse, contrast, members, maskOf, worldIndex, hypotheses, trace,
  withConverse, grayGrid, flips, nearest
} = require('../.cache/logic')

test('all four logical relations are distinct, including vacuity and forced negation', () => {
  for (const [p, c, outcome] of [
    [['A'], 'A', 'entailed'], [['A'], '!A', 'refuted'],
    [['A'], 'B', 'open'], [['A', '!A'], 'B', 'inconsistent']
  ]) assert.equal(analyze(p, c).relation, outcome)
})
test('premise index agrees with direct evaluation for all 64 subsets at 10 variables', () => {
  const a = analyze(['A | B', 'C | D', 'E | F', 'G | H', 'I | J', 'A -> J'], 'D & I')
  assert.equal(a.subsets.length, 64)
  for (const s of a.subsets) {
    const indices = members(s.mask)
    assert.equal(maskOf(indices), s.mask)
    const matches = a.rows.filter(r => indices.every(i => r.truth[i]))
    assert.equal(s.models, matches.length)
    assert.equal(s.counters, matches.filter(r => !r.result).length)
  }
})
test('all minimal sufficient groups are enumerated, including ties and the empty proof', () => {
  assert.deepEqual(analyze(['P', 'P -> Q', 'Q'], 'Q').cores, [[2], [0, 1]])
  assert.deepEqual(analyze(['P', 'P', 'Q', 'Q'], 'P & Q').cores, [[0, 2], [0, 3], [1, 2], [1, 3]])
  assert.deepEqual(analyze(['P'], 'Q | !Q').cores, [[]])
  assert.deepEqual(analyze(['P'], 'Q').cores, [])
})
test('independent conflicts require hitting each one to restore consistency', () => {
  const a = analyze(['P', '!P', 'Q', '!Q'], 'R')
  assert.deepEqual(a.cores, [[0, 1], [2, 3]])
  assert.deepEqual(a.repairs, [[0, 2], [0, 3], [1, 2], [1, 3]])
  assert.deepEqual(analyze(['FALSE'], 'B').repairs, [[0]])
  assert.deepEqual(analyze(['P', '!P & !Q', 'Q'], 'R').repairs, [[1], [0, 2]])
})
test('Gray code grid visits every assignment once with 1-bit horizontal and vertical steps', () => {
  for (let n = 0; n <= 10; n++) {
    const { cells } = grayGrid(n)
    assert.deepEqual(cells.flat().sort((a, b) => a - b), Array.from({ length: 2 ** n }, (_, i) => i))
    cells.forEach((line, y) => line.forEach((i, x) => {
      if (line.length > 1) assert.equal(flips(i, line[(x + 1) % line.length]), 1)
      if (cells.length > 1) assert.equal(flips(i, cells[(y + 1) % cells.length][x]), 1)
    }))
  }
})
test('closest opposite world may need two flips, excluded worlds first regain consistency', () => {
  const a = analyze(['P <-> Q', 'R'], 'P')
  assert.deepEqual(contrast(a, a.rows[0]).changed, ['P', 'Q'])
  assert.deepEqual(contrast(a, a.rows[1]).changed, ['R'])
  assert.equal(contrast(a, a.rows[0]).other.counter, true)
  assert.equal(contrast(a, a.rows[1]).other.holds, true)
  assert.equal(nearest(a.rows[0], [a.rows[4], a.rows[1]]).i, 1)
  assert.equal(nearest(a.rows[0], []), undefined)
  for (const r of a.rows) assert.equal(worldIndex(a.names, r.world), r.i)
})
test('the evaluation trace records the actual value of each distinct subexpression', () => {
  const expr = parse('!(A&B) -> ((A&B) | C)')
  const world = { A: false, B: true, C: false }
  const steps = trace(expr, world)
  assert.equal(steps.filter(r => r.formula === 'A ∧ B').length, 1)
  assert.deepEqual(steps.at(-1).inputs, [true, false])
  for (const step of steps) assert.equal(step.value, evaluate(parse(step.formula), world))
})
test('abduction excludes conclusion atoms and returns inclusion-minimal non-vacuous premises', () => {
  const premises = ['(A & B) -> Q', 'C -> Q', '!D -> Q']
  const guesses = hypotheses(analyze(premises, 'Q'))
  assert.deepEqual(guesses.map(g => g.formula), ['C', '¬D', 'A ∧ B'])
  for (const guess of guesses) {
    const extended = analyze([...premises, guess.formula], 'Q')
    assert.equal(extended.relation, 'entailed')
    assert.equal(extended.models.length, guess.kept)
    assert.doesNotMatch(guess.formula, /Q/)
  }
  assert.deepEqual(hypotheses(analyze(['A -> Q', '!A'], 'Q')), [])
  assert.deepEqual(hypotheses(analyze(['A&B&C&D → Q'], 'Q')), [])
  assert.deepEqual(hypotheses(analyze(['A', '!A'], 'B')), [])
  assert.deepEqual(hypotheses(analyze(['A'], '!A')), [])
  assert.deepEqual(hypotheses(analyze(['P → Q', 'Q'], 'P')), [])
  assert.equal(withConverse(analyze(['P → Q', 'Q'], 'P')), 'Q → P')
})
test('the CLI exports every conflict and all minimal ways to restore consistency', () => {
  const raw = require('node:child_process').execFileSync(process.execPath, ['scripts/aporia.cjs', '--json', 'A, !A, B, !B |- C'])
  const o = JSON.parse(raw)
  assert.deepEqual(o.minimalConflicts, [[1, 2], [3, 4]])
  assert.deepEqual(o.consistencyRepairs, [[1, 3], [1, 4], [2, 3], [2, 4]])
  assert.equal(o.relation, 'inconsistent')
})

test('the converse targets the conditional of the fallacy in either premise order', () => {
  const premises = ['Q -> R', 'P -> (Q -> R)']
  for (const pair of [premises, [...premises].reverse()]) {
    const guess = withConverse(analyze(pair, 'P'))
    assert.equal(guess, '(Q → R) → P')
    assert.equal(analyze([...pair, guess], 'P').relation, 'entailed')
  }
  assert.equal(withConverse(analyze(['P -> Q', '!P'], '!Q')), 'Q → P')
  assert.equal(withConverse(analyze(['FALSE -> Q', 'Q'], 'FALSE')), undefined)
})
