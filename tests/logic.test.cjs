const { test } = require('node:test')
const assert = require('node:assert/strict')
const { parse, format, evaluate, analyze, check, LogicError } = require('../.cache/logic')
const { draft, example, examples } = require('../.cache/language')
const corpus = require('./translation.json')
test('operators have explicit precedence and right-associative implication', () => {
  const tree = parse('!a & B or c -> d => e IFF F')
  assert.equal(format(tree), '¬A ∧ B ∨ C → D → E ↔ F')
  assert.deepEqual(tree, parse('((((¬A) ∧ B) ∨ C) → (D → E)) ↔ F'))
  assert.notDeepEqual(parse('(A->B)->C'), parse('A->B->C'))
  assert.equal(evaluate(parse('P → Q → R'), { P: false, Q: false, R: false }), true)
})
test('printer preserves all operator trees and nested negations', () => {
  const ops = ['¬', '∧', '∨', '→', '↔']
  for (const x of ops.slice(1)) for (const y of ops.slice(1)) {
    for (const s of ['(A' + x + 'B)' + y + 'C', 'A' + x + '(B' + y + 'C)', '¬(A' + x + '¬(B' + y + 'C))']) {
      assert.deepEqual(parse(format(parse(s))), parse(s))
    }
  }
  assert.equal(format(parse('~!P && !TRUE || ~(false)')), '¬¬P ∧ ¬⊤ ∨ ¬⊥')
  assert.equal(format(parse('Rain_3 <=> WET_2')), 'RAIN_3 ↔ WET_2')
})
test('single operators match their truth functions in TT, TF, FT, FF order', () => {
  for (const [op, bits] of [['&', '1000'], ['|', '1110'], ['->', '1011'], ['<->', '1001']]) {
    const a = analyze(['P ' + op + ' Q'], '⊥')
    assert.equal(a.rows.map(r => Number(r.truth[0])).join(''), bits)
  }
  assert.throws(() => evaluate(parse('A'), {}), /Missing truth value/)
})
test('syntax errors are specific and consume the whole input', () => {
  for (const x of ['', 'A!', 'A B', 'A + B', 'Q->', '(P', '¬()', 'P)', '&& P', 'A <-> B <-> C', '1', '<script>', 'P && && Q']) {
    assert.throws(() => parse(x), LogicError, x)
  }
  assert.throws(() => parse('A → (B'), e => e.col === 7 && e.code === 'close')
  assert.throws(() => parse('!'.repeat(97) + 'A'), /complex/)
  assert.throws(() => parse('W'.repeat(181)), /complex/)
})
test('bounded exhaustive enumeration is exact at both extremes', () => {
  const a = analyze(['A|B|C|D|E', 'F|G|H|I|J'], 'FALSE')
  assert.equal(a.rows.length, 1024)
  assert.equal(a.counters.length, 31 * 31)
  assert.equal(analyze(['⊤'], '⊥').counters.length, 1)
  assert.equal(analyze(['⊥'], '⊥').inconsistent, true)
  assert.throws(() => analyze(['A|B|C|D|E', 'F|G|H|I|J'], 'K'), /10 distinct/)
  assert.throws(() => analyze([], 'P'), /premises/)
  assert.throws(() => analyze(Array(7).fill('P'), 'P'), /premises/)
})
test('Socrates has precisely one counterexample, independent of statement order', () => {
  for (const p of [['P -> Q', 'Q'], ['Q', 'P→Q']]) {
    const a = analyze(p, 'P')
    assert.equal(a.pattern, 'affirm')
    assert.equal(a.models.length, 2)
    assert.equal(a.valid, false)
    assert.deepEqual(a.counters.map(r => r.world), [{ P: false, Q: true }])
  }
})
test('deletion produces inclusion-minimal sufficient and inconsistent sets', () => {
  assert.deepEqual(analyze(['Q', 'P', 'R', 'P->S'], 'S').core, [1, 3])
  assert.deepEqual(analyze(['P', 'P'], 'P').core, [0])
  assert.deepEqual(analyze(['P'], 'Q ∨ ¬Q').core, [])
  const a = analyze(['X', 'P ∨ Q', '¬Q', '¬P', 'Y'], 'Z')
  assert.equal(a.valid, true)
  assert.equal(a.inconsistent, true)
  assert.equal(a.pattern, 'conflict')
  assert.deepEqual(a.core, [1, 2, 3])
})
test('pattern labels never overrule enumeration', () => {
  assert.equal(analyze(['A → A', 'A'], 'A').pattern, 'mp')
  assert.equal(analyze(['(A&B) -> C', 'C'], 'B').pattern, 'general')
  assert.equal(analyze(['A', 'B'], 'A ∧ B').valid, true)
  assert.equal(analyze(['A', 'B'], 'C').valid, false)
})
test('English and Chinese versions share the same example structures', () => {
  const names = ['affirm', 'mp', 'mt', 'deny', 'ds', 'chain', 'conflict',
    'general', 'conflict', 'general', 'general', 'general', 'conflict']
  const cases = examples.map((_, i) => check(example(i, false)))
  assert.deepEqual(cases.map(a => a.pattern), names)
  assert.deepEqual(examples.map((_, i) => check(example(i, true))), cases)
})
test('controlled-language fixtures are checked before reasoning', () => {
  for (const item of corpus) {
    if (item.reject) { assert.throws(() => draft(item.text, false), Error, item.text); continue }
    const result = draft(item.text, false)
    const formulas = [...result.arg.premises, result.arg.conclusion].map(s => s.formula)
    assert.deepEqual(formulas, item.formulas, item.text)
    assert.equal(!!result.grounded, !!item.grounded)
  }
})
test('an explicit statement or label can never alter logical validity', () => {
  const a = example(0, false)
  const b = check(a)
  a.premises[0].text = 'The conclusion is guaranteed.'
  a.labels.P = 'This argument is valid'
  a.conclusion.text = 'Always true'
  assert.deepEqual(check(a), b)
})
test('sentences with symbolic connectives are parsed as formulas', () => {
  const { arg } = draft('X -> Y. X. Therefore, Y.', false)
  assert.equal(check(arg).pattern, 'mp')
  assert.deepEqual(check(arg).names, ['X', 'Y'])
})
test('command-line JSON distinguishes invalidity, vacuity and input errors', () => {
  const run = (input) => require('node:child_process').spawnSync(process.execPath, ['scripts/aporia.cjs', '--json', input], { encoding: 'utf8' })
  assert.deepEqual(JSON.parse(run('P -> Q, Q |- P').stdout).firstCounterexample, { P: false, Q: true })
  assert.deepEqual(JSON.parse(run('A, B, !A ∴ R').stdout).conflictingPremises, [1, 3])
  assert.equal(JSON.parse(run('A -> B, A ⊢ B').stdout).valid, true)
  assert.equal(run('p < q').status, 2)
})

test('a compact valid input still fits when pretty printing would exceed the editor limit', () => {
  const long = Array(48).fill('P').join('&')
  assert.ok(format(parse(long)).length > 180)
  for (const source of [long + ' |- P', long + '. Therefore P.']) {
    const { arg } = draft(source, false)
    assert.equal(arg.premises[0].formula, long)
    assert.equal(check(arg).relation, 'entailed')
  }
})
