const { test } = require('node:test')
const assert = require('node:assert/strict')
const { draft, reopenBindings } = require('../.cache/language')
const { bind } = require('../.cache/alignment')
const { check, sequent } = require('../.cache/logic')
const corpus = require('./bilingual.json')

function plan(source) {
  const result = draft(source, false)
  assert.ok(result.alignment)
  return result.alignment
}

// Rename atoms by first occurrence. Preserve tree shape, signs and the
// order of the premises. The labels of the expected argument may differ.
function shape(arg) {
  const a = check(arg)
  function visit(x) {
    if (x.kind === 'atom') return a.names.indexOf(x.name)
    if (x.kind === 'constant') return x.value
    if (x.kind === 'neg') return ['¬', visit(x.child)]
    return [x.op, visit(x.left), visit(x.right)]
  }
  return [a.p.map(visit), visit(a.c)]
}

test('frozen bilingual cases distinguish direct parsing, reviewed choices and explicit refusal', () => {
  const count = { zh: [0, 0, 0], en: [0, 0, 0] }
  for (const { lang, text, expected, reject, choices } of corpus) {
    if (reject) {
      assert.throws(() => draft(text, lang === 'zh'), /Quantifier|量词/, text)
      count[lang][2]++
      continue
    }
    const record = plan(text)
    const unanswered = bind(record, {})
    assert.deepEqual(unanswered.pending, Object.keys(choices ?? {}), text)
    if (choices) {
      for (const [name, answer] of Object.entries(choices)) {
        const expected = record.hints[name].some(h => (h.negative ? '¬' : '') + h.target === answer)
        assert.ok(expected, text)
      }
    }
    // Supply the annotated reader decisions, never guess from the verdict.
    const actual = bind(record, choices ?? {})
    assert.deepEqual(actual.pending, [])
    assert.deepEqual(shape(actual.arg), shape(draft(expected, false).arg), text)
    const restored = reopenBindings(actual.arg, lang === 'zh')
    assert.ok(restored, text)
    assert.deepEqual(bind(restored.plan, restored.choices).arg, actual.arg)
    count[lang][choices ? 1 : 0]++
  }
  assert.deepEqual(count, { zh: [5, 7, 1], en: [9, 3, 1] })
})

test('就 offers three interpretations without mutating the original input', () => {
  const p = plan('如果下雨，那么地面就会湿。下雨。因此地面会湿。')
  assert.deepEqual(p.mentions.Q, [{ text: '地面就会湿', line: 0, negative: false }])
  assert.deepEqual(p.mentions.R, [{ text: '地面会湿', line: 2, negative: false }])
  assert.deepEqual(bind(p, {}).pending, ['R'])
  for (const [choice, expected] of [['Q', 'entailed'], ['¬Q', 'refuted'], ['R', 'open']]) {
    const { arg, pending } = bind(p, { R: choice })
    assert.equal(check(arg).relation, expected)
    assert.equal(arg.conclusion.text, '地面会湿')
    assert.equal(pending.length, 0)
  }
  assert.equal(p.original.conclusion.formula, 'R')
})

test('Chinese negation, incomplete subject and apparent opposites prompt review', () => {
  for (const [text, reason] of [
    ['我有钱。我没有钱。因此门开。', 'negative'],
    ['地面会湿。地面不会湿。因此下雨。', 'negative'],
    ['我往南走。因此往南走。', 'reference'],
    ['灯亮着。因此灯很暗。', 'opposite']
  ]) assert.equal(plan(text).hints.Q[0].reason, reason)
  const open = plan('The lights are on. Therefore the lights are off.')
  assert.equal(open.hints.Q[0].reason, 'opposite')
  assert.equal(check(bind(open, { Q: 'Q' }).arg).relation, 'open')
  assert.equal(check(bind(open, { Q: '¬P' }).arg).relation, 'refuted')
})

test('English contractions, inflected verbs and double negation keep their polarity', () => {
  for (const [positive, negative] of [
    ['It is raining', "It isn't raining"], ['Alice studies', 'Alice doesn’t study'],
    ['Max goes home', 'Max does not go home'], ['We can leave', "We can't leave"],
    ['I am home', 'I am not home'], ['I write', 'I do not write'],
    ['They will arrive', "They won't arrive"], ['It has power', 'It does not have power']
  ]) {
    const a = draft(positive + '. ' + negative + '. Therefore, the light is on.', false)
    assert.equal(check(a.arg).relation, 'inconsistent', negative)
    assert.equal(a.alignment.mentions.P[1].negative, true)
  }
  assert.equal(check(plan('The window is open. Therefore it is false that the window is not open.').original).relation, 'entailed')
})

test('voice and pronoun suggestions preserve agency and allow multiple candidates', () => {
  for (const s of ['小明打开了门。因此门被小明打开了。',
    'Lea opens the gate. Therefore the gate is opened by Lea.',
    'The letter was written by Mia. Therefore Mia wrote the letter.',
    'Ben closes the door. Therefore the door is closed by Ben.']) {
    assert.equal(plan(s).hints.Q[0].reason, 'voice')
  }
  for (const s of ['小明打开了门。因此门被小红打开了。',
    'Lea opens the gate. Therefore the gate is opened by Ben.',
    'The gate was opened by Lea. Therefore Lea opens the gate.',
    'Switch A is on. Therefore switch B is on.', 'I go. Therefore you go.']) {
    assert.deepEqual(plan(s).hints, {}, s)
  }
  const p = plan('Iris reads books. Mae reads books. Therefore she reads books.')
  assert.deepEqual(p.hints.R.map(h => h.target), ['P', 'Q'])
  assert.equal(bind(p, { R: 'Q' }).arg.conclusion.formula, 'Q')
})

test('manual links compose by sign and never substitute inside source strings', () => {
  const p = plan('First claim. Second claim. Third claim. Therefore not third claim.')
  const mapped = bind(p, { Q: '¬P', R: '¬Q' })
  assert.equal(sequent(check(mapped.arg)), 'P,  ¬P,  P  ∴  ¬P')
  assert.deepEqual(mapped.arg.labels, { P: 'First claim' })
  assert.equal(mapped.arg.conclusion.text, 'not third claim')
  assert.throws(() => bind(p, { P: 'R', R: 'P' }))
  assert.throws(() => bind(p, { Q: '¬Q' }))
  assert.deepEqual(bind(p, {}).arg, p.original)
})

test('ambiguous scopes, unsupported quantifiers and symbolic inputs stay out of linking', () => {
  for (const text of ['并非甲并且乙。因此甲。', '如果所有灯都亮，那么有电。因此有电。',
    'Every student reads. Therefore Ava reads.', 'Nobody speaks. Therefore it is quiet.',
    'Jo must not leave. Therefore Jo must leave.',
    'The sign says it is not safe. Therefore it is safe.']) {
    assert.throws(() => draft(text, false), /Quantifier|simple repeated|connective/)
  }
  assert.equal(draft('P2, P2 -> Q |- Q', false).alignment, undefined)
  assert.equal(draft('他或许会来。因此他或许会来。', true).arg.premises[0].formula, 'P')
})

test('reopening manual or edited formulas never replaces the reader’s changes', () => {
  const p = plan('The gate is shut. Therefore the gate is closed.')
  assert.equal(p.hints.Q[0].reason, 'wording')
  const linked = bind(p, { Q: 'P' }).arg
  assert.equal(reopenBindings(linked, false).choices.Q, 'P')
  assert.equal(reopenBindings({ ...linked, labels: { P: 'Rain' } }, false), null)
  assert.equal(reopenBindings({ ...linked, conclusion: { formula: 'Q', text: '' } }, false), null)
  assert.equal(reopenBindings({ ...linked, conclusion: { formula: 'P | R', text: 'The gate is closed' } }, false), null)
})
