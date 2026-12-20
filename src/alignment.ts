import { type Argument, type Statement, type Expr, format, parse } from './logic'

// A hint is a question about two source clauses. Only the reader can decide
// whether their referents, polarity and scope really coincide.
export type Reason = 'particle' | 'negative' | 'reference' | 'voice' | 'wording' | 'opposite'
export type Hint = { target: string, negative: boolean, reason: Reason }
export type Mention = { text: string, line: number, negative: boolean }
export type Alignment = {
  original: Argument
  mentions: Record<string, Mention[]>
  hints: Record<string, Hint[]>
}
// Each value is a signed reference to an earlier label, or the letter itself
// for an explicit decision to keep a proposition independent.
export type Choices = Record<string, string>

export function thirdPerson(verb: string) {
  if (verb === 'have') return 'has'
  if (verb === 'be') return 'is'
  if (/[^aeiou]y$/.test(verb)) return verb.slice(0, -1) + 'ies'
  return verb + (/(s|sh|ch|x|z|o)$/.test(verb) ? 'es' : 's')
}

// Limited English syntax. Keep declarations such as "the sign says X is
// not Y" out of these rewrites when a quotation or a second verb is present.
export function polarity(raw: string) {
  let s = raw.trim().replace(/^(?:that\s+|则)/i, '').replace(/[’]/g, "'")
  const prefix = /^(?:not\s+|it is (?:false|not true) that\s+|并非如此\s*[：:]\s*|并非|不是说|¬)/i
  let negative = prefix.test(s)
  s = s.replace(prefix, '').trim()
    .replace(/\bwon't\b/gi, 'will not')
    .replace(/\b(?:cannot|can't)\b/gi, 'can not')
    .replace(/\b(is|are|was|were|do|does|did|could|would|should|must|has|have|had)n't\b/gi, '$1 not')
  const match = s.match(/^(.+?)\s+(am|is|are|was|were|will|can|has|have|had|do|does) not\s+(.+)$/i)
  if (match && !/["“”]|\b(?:says?|thinks?|believes?|that|not|because)\b/i.test(match[1])) {
    const [, subject, aux, tail] = match
    const verb = aux.toLowerCase()
    if (verb === 'do' || verb === 'does') {
      if (!/^[a-z]+\b/i.test(tail)) return { s, negative }
      const action = verb === 'does' ? tail.replace(/^[a-z]+/i, word => thirdPerson(word.toLowerCase())) : tail
      s = subject + ' ' + action
    } else s = subject + ' ' + aux + ' ' + tail
    negative = !negative
  }
  return { s, negative }
}

// The following transformations generate candidates only. They never alter
// a label, change a formula or supply a truth value.
function chineseForms(text: string) {
  const plain = text.replace(/\s/g, '').replace(/就/g, '').replace(/[了着]/g, '')
  const forms = [{ plain, negative: false }]
  const neg = plain.match(/没(?:有)?|不|未/)
  if (neg) {
    forms.push({ plain: plain.replace(neg[0], ''), negative: true })
    if (neg[0] === '没有') forms.push({ plain: plain.replace('没', ''), negative: true })
  }
  return forms
}

function chineseReference(a: string, b: string) {
  const pronoun = a.match(/^[他她它](?:们)?(.{2,})$/)
  if (pronoun && !/^[他她它]/.test(b)) {
    const tail = pronoun[1].replace(/^会(?=..)/, '')
    if (b.endsWith(tail) && b.length > tail.length) return true
  }
  return /^(我|你|他|她|它)(向|往|去|到)/.test(a) && a.slice(1) === b
}

function chinesePassive(passive: string, active: string) {
  // Object 被 actor + action. Compare the complete strings after moving
  // the object, without guessing the boundary of a Chinese personal name.
  const [object, predicate, extra] = passive.split('被')
  return !!object && !!predicate && predicate.length > 1 && extra === undefined &&
    predicate + object === active
}

type Match = Omit<Hint, 'target'>
function compareChinese(first: string, second: string): Match | undefined {
  for (const a of chineseForms(first)) for (const b of chineseForms(second)) {
    if (!a.plain || !b.plain) continue
    const negative = a.negative !== b.negative
    if (a.plain === b.plain) return { negative, reason: negative ? 'negative' : 'particle' }
    if (chinesePassive(a.plain, b.plain) || chinesePassive(b.plain, a.plain))
      return { negative, reason: 'voice' }
    if (chineseReference(a.plain, b.plain) || chineseReference(b.plain, a.plain))
      return { negative, reason: 'reference' }
    const left = a.plain.match(/^(.+?)(?:是|很)?(干|湿|开|关|亮|暗|冷|热)的?$/)
    const right = b.plain.match(/^(.+?)(?:是|很)?(干|湿|开|关|亮|暗|冷|热)的?$/)
    if (left && right && left[1] === right[1]) {
      if (left[2] === right[2]) return { negative, reason: 'wording' }
      if (['干湿', '开关', '亮暗', '冷热'].some(pair => pair.includes(left[2]) && pair.includes(right[2])))
        return { negative: !negative, reason: 'opposite' }
    }
  }
}

function isPassiveOf(passive: string, active: string) {
  const m = passive.match(/^(.+) (is|are|was|were) ([a-z]+) by (.+)$/)
  if (!m) return false
  const [, object, aux, participle, actor] = m
  if (!active.startsWith(actor + ' ') || !active.endsWith(' ' + object)) return false
  const verb = active.slice(actor.length + 1, -object.length - 1)
  if (!/^[a-z]+$/.test(verb)) return false
  const past = aux === 'was' || aux === 'were'
  const irregular: Record<string, [string, string]> = {
    written: ['write', 'wrote'], read: ['read', 'read'], built: ['build', 'built'],
    seen: ['see', 'saw'], taken: ['take', 'took'], made: ['make', 'made']
  }
  if (Object.hasOwn(irregular, participle)) {
    const [base, preterite] = irregular[participle]
    return past ? verb === preterite : verb === base || verb === thirdPerson(base)
  }
  if (!participle.endsWith('ed')) return false
  if (past) return verb === participle
  const roots = [participle.slice(0, -2), participle.slice(0, -1)]
  if (participle.endsWith('ied')) roots.push(participle.slice(0, -3) + 'y')
  return roots.some(v => verb === v || verb === thirdPerson(v))
}

function compareEnglish(a: string, b: string): Match | undefined {
  for (const [x, y] of [[a, b], [b, a]]) {
    const pronoun = x.match(/^(?:he|she|it|they) (.+)$/)
    if (pronoun && y.endsWith(' ' + pronoun[1])) return { negative: false, reason: 'reference' }
    if (isPassiveOf(x, y)) return { negative: false, reason: 'voice' }
    if (x.includes(' no ') && x.replace(' no ', ' ') === y.replace(/ an? /, ' '))
      return { negative: true, reason: 'negative' }
  }
  const left = a.match(/^(.+) (\w+)$/), right = b.match(/^(.+) (\w+)$/)
  if (!left || !right || left[1] !== right[1]) return
  const pair = [left[2], right[2]].sort().join(' ')
  if (['dry wet', 'closed open', 'off on', 'asleep awake', 'false true'].includes(pair))
    return { negative: true, reason: 'opposite' }
  if (['closed shut', 'begins starts', 'ends finishes', 'absent missing', 'arrived came'].includes(pair))
    return { negative: false, reason: 'wording' }
}

export function planBindings(original: Argument, mentions: Alignment['mentions']): Alignment {
  const hints: Alignment['hints'] = {}
  const keys = Object.keys(original.labels)
  const value = (name: string) => original.labels[name].trim().toLowerCase().replace(/\s+/g, ' ')
  keys.forEach((name, i) => {
    const text = value(name)
    for (const target of keys.slice(0, i)) {
      const other = value(target)
      const match = /\p{Script=Han}/u.test(text + other)
        ? compareChinese(text, other) : compareEnglish(text, other)
      if (match) (hints[name] ??= []).push({ target, ...match })
    }
  })
  return { original, mentions, hints }
}

function opposite(x: Expr): Expr {
  return x.kind === 'neg' ? x.child : { kind: 'neg', child: x }
}

// Recompute from the untouched source on every change. References always
// point backwards, so chains terminate and their signs compose by parity.
export function bind(plan: Alignment, choices: Choices) {
  const { original, hints } = plan
  const substitutions = new Map<string, Expr>()
  const labels: Argument['labels'] = {}
  const pending: string[] = []
  for (const [name, label] of Object.entries(original.labels)) {
    const choice = choices[name]
    if (hints[name] && !choice) pending.push(name)
    if (!choice || choice === name) {
      labels[name] = label
      substitutions.set(name, { kind: 'atom', name })
    } else {
      const ref = substitutions.get(choice.replace(/^¬/, ''))
      if (!ref) throw Error('Expected an earlier proposition')
      substitutions.set(name, choice.startsWith('¬') ? opposite(ref) : ref)
    }
  }
  function substitute(x: Expr): Expr {
    if (x.kind === 'atom') return substitutions.get(x.name) ?? x
    if (x.kind === 'neg') return opposite(substitute(x.child))
    if (x.kind === 'binary') return { ...x, left: substitute(x.left), right: substitute(x.right) }
    return x
  }
  const update = (s: Statement) => ({ ...s, formula: format(substitute(parse(s.formula))) })
  const arg = { ...original, labels, premises: original.premises.map(update), conclusion: update(original.conclusion) }
  return { arg, pending, resolved: Object.fromEntries([...substitutions].map(([k, x]) => [k, format(x)])) }
}
