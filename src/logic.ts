// Only the formula trees below participate in the validity judgement.
export type Op = '∧' | '∨' | '→' | '↔'
export type Expr =
  | { kind: 'atom', name: string }
  | { kind: 'constant', value: boolean }
  | { kind: 'neg', child: Expr }
  | { kind: 'binary', op: Op, left: Expr, right: Expr }
export type World = Record<string, boolean>
export type Statement = { formula: string, text: string, assumption?: boolean }
export type Argument = { title: string, premises: Statement[], conclusion: Statement, labels: Record<string, string> }
export const MAX_VARS = 10, MAX_PREMISES = 6, MAX_LENGTH = 180
const MAX_TOKENS = 96
type Token = { value: string, col: number }

const errors = {
  operand: ['Expected a proposition, ¬, or (', '此处需要命题、¬ 或左括号'],
  close: ['Missing closing parenthesis', '缺少右括号'],
  unexpected: ['Expected a connective or the end of the formula', '此处需要连接词或公式结束'],
  iff: ['Group chained ↔ expressions with parentheses', '连续的 ↔ 需要用括号标明顺序'],
  char: ['Unsupported symbol', '符号不受支持'],
  complex: ['Formula too long or complex', '公式过长或过于复杂'],
  variables: ['Use at most 10 distinct propositions', '最多支持 10 个不同的命题'],
  premises: ['Enter 1 to 6 premises', '请输入 1 到 6 个前提'],
}
export class LogicError extends Error {
  code: keyof typeof errors
  col: number
  constructor(code: keyof typeof errors, col = 0) {
    super(errors[code][0] + (col ? ' · column ' + col : ''))
    this.code = code
    this.col = col
  }
  localized(zh: boolean) {
    return zh ? errors[this.code][1] + (this.col ? ' · 第 ' + this.col + ' 列' : '') : this.message
  }
}

const symbols: Record<string, string> = {
  '!': '¬', '~': '¬', NOT: '¬', '&': '∧', '&&': '∧', '^': '∧', AND: '∧',
  '|': '∨', '||': '∨', OR: '∨', '->': '→', '=>': '→', IMPLIES: '→',
  '<=>': '↔', '<->': '↔', IFF: '↔', TRUE: '⊤', FALSE: '⊥'
}
function tokenize(input: string): Token[] {
  if (input.length > MAX_LENGTH) throw new LogicError('complex')
  const tokens: Token[] = []
  const re = /\s+|[A-Za-z][A-Za-z0-9_]*|<->|<=>|->|=>|&&|\|\||[()¬∧∨→↔⊤⊥!~&|^]/y
  let cursor = 0
  while (cursor < input.length) {
    re.lastIndex = cursor
    const match = re.exec(input)
    if (!match) throw new LogicError('char', cursor + 1)
    const word = match[0].toUpperCase()
    if (word.trim()) tokens.push({ value: symbols[word] ?? word, col: cursor + 1 })
    if (tokens.length > MAX_TOKENS) throw new LogicError('complex', cursor + 1)
    cursor = re.lastIndex
  }
  tokens.push({ value: '', col: cursor + 1 })
  return tokens
}

export function parse(input: string): Expr {
  const tokens = tokenize(input)
  let i = 0
  const peek = () => tokens[i].value
  function take(value: string) {
    if (peek() !== value) return false
    i++
    return true
  }
  function unary(): Expr {
    if (take('¬')) return { kind: 'neg', child: unary() }
    if (take('(')) {
      const x = iff()
      if (!take(')')) throw new LogicError('close', tokens[i].col)
      return x
    }
    const name = peek()
    if (take('⊤') || take('⊥')) return { kind: 'constant', value: name === '⊤' }
    if (!/^[A-Z]/.test(name)) throw new LogicError('operand', tokens[i].col)
    i++
    return { kind: 'atom', name }
  }
  function chain(op: Op, term: () => Expr): Expr {
    let left = term()
    while (take(op)) left = { kind: 'binary', op, left, right: term() }
    return left
  }
  const and = () => chain('∧', unary)
  const or = () => chain('∨', and)
  function implies(): Expr {
    const left = or()
    return take('→') ? { kind: 'binary', op: '→', left, right: implies() } : left
  }
  function iff(): Expr {
    const left = implies()
    if (!take('↔')) return left
    const right = implies()
    if (peek() === '↔') throw new LogicError('iff', tokens[i].col)
    return { kind: 'binary', op: '↔', left, right }
  }
  const result = iff()
  if (peek()) throw new LogicError('unexpected', tokens[i].col)
  return result
}

export function variables(exprs: Expr[]): string[] {
  const names = new Set<string>()
  function visit(x: Expr) {
    if (x.kind === 'atom') names.add(x.name)
    if (x.kind === 'neg') visit(x.child)
    if (x.kind === 'binary') { visit(x.left); visit(x.right) }
  }
  exprs.forEach(visit)
  if (names.size > MAX_VARS) throw new LogicError('variables')
  return [...names]
}

const rank: Record<Op, number> = { '↔': 1, '→': 2, '∨': 3, '∧': 4 }
// Preserve the tree even for non-associative connectives.
export function format(x: Expr, minRank = 0): string {
  switch (x.kind) {
    case 'atom': return x.name
    case 'constant': return x.value ? '⊤' : '⊥'
    case 'neg': return '¬' + format(x.child, 5)
    case 'binary': {
      const r = rank[x.op]
      const left = format(x.left, r + Number(x.op === '→' || x.op === '↔'))
      const right = format(x.right, r + Number(x.op !== '→'))
      const text = left + ' ' + x.op + ' ' + right
      return r < minRank ? '(' + text + ')' : text
    }
  }
}

export function evaluate(x: Expr, world: World): boolean {
  if (x.kind === 'constant') return x.value
  if (x.kind === 'atom') {
    if (typeof world[x.name] !== 'boolean') throw new Error('Missing truth value for ' + x.name)
    return world[x.name]
  }
  if (x.kind === 'neg') return !evaluate(x.child, world)
  const a = evaluate(x.left, world), b = evaluate(x.right, world)
  switch (x.op) {
    case '∧': return a && b
    case '∨': return a || b
    case '→': return !a || b
    case '↔': return a === b
  }
}

function diagnosis(p: Expr[], c: Expr, invalid: boolean) {
  if (p.length !== 2) return 'general'
  const equal = (a: Expr, b: Expr) => format(a) === format(b)
  const negates = (a: Expr, b: Expr) => a.kind === 'neg' && equal(a.child, b)
  for (const [rule, other] of [[p[0], p[1]], [p[1], p[0]]]) {
    if (rule.kind !== 'binary') continue
    const { left: a, right: b } = rule
    if (rule.op === '→') {
      if (invalid && equal(b, other) && equal(a, c)) return 'affirm'
      if (invalid && negates(other, a) && negates(c, b)) return 'deny'
      if (!invalid && equal(a, other) && equal(b, c)) return 'mp'
      if (!invalid && negates(other, b) && negates(c, a)) return 'mt'
      if (!invalid && other.kind === 'binary' && other.op === '→' && equal(b, other.left)
        && c.kind === 'binary' && c.op === '→' && equal(c.left, a) && equal(c.right, other.right)) return 'chain'
    }
    if (rule.op === '∨' && !invalid && ((negates(other, a) && equal(b, c)) || (negates(other, b) && equal(a, c)))) return 'ds'
  }
  return 'general'
}

export type Relation = 'entailed' | 'refuted' | 'open' | 'inconsistent'
export function relationOf(models: number, counters: number): Relation {
  if (!models) return 'inconsistent'
  if (!counters) return 'entailed'
  return models === counters ? 'refuted' : 'open'
}

export function members(mask: number): number[] {
  const indices: number[] = []
  for (let i = 0; mask; i++, mask >>>= 1) {
    if (mask & 1) indices.push(i)
  }
  return indices
}

export function maskOf(indices: number[]) {
  return indices.reduce((mask, i) => mask | (1 << i), 0)
}

// Each bit in a mask denotes a premise, in input order. A histogram records
// which premises are true in each world. Summing over supersets gives counts
// for every premise selection in O(n·2^n), without evaluating another formula.
function premiseIndex(rows: { mask: number, result: boolean }[], n: number) {
  const size = 1 << n
  const models = new Uint16Array(size), counters = new Uint16Array(size)
  for (const r of rows) {
    models[r.mask]++
    if (!r.result) counters[r.mask]++
  }
  for (let flag = 1; flag < size; flag <<= 1) {
    for (let m = 0; m < size; m++) {
      if (m & flag) continue
      models[m] += models[m | flag]
      counters[m] += counters[m | flag]
    }
  }
  return Array.from(models, (count, mask) => ({
    mask, models: count, counters: counters[mask], relation: relationOf(count, counters[mask])
  }))
}

// For a monotone property, checking single removals is sufficient. Sort by
// cardinality, then lexicographically by premise index, to break ties stably.
function minimalSets(full: number, satisfies: (mask: number) => boolean) {
  const answers: number[][] = []
  for (let mask = 0; mask <= full; mask++) {
    if (!satisfies(mask)) continue
    const set = members(mask)
    if (set.every(i => !satisfies(mask ^ (1 << i)))) answers.push(set)
  }
  return answers.sort((x, y) => x.length - y.length || x.join('').localeCompare(y.join('')))
}

export function analyze(premises: string[], conclusion: string) {
  if (!premises.length || premises.length > MAX_PREMISES) throw new LogicError('premises')
  const p = premises.map(parse), c = parse(conclusion), names = variables([...p, c])
  const full = (1 << p.length) - 1
  const rows = Array.from({ length: 2 ** names.length }, (_, i) => {
    const world: World = {}
    names.forEach((name, j) => { world[name] = (i & (1 << (names.length - j - 1))) === 0 })
    const truth = p.map(x => evaluate(x, world)), result = evaluate(c, world)
    const mask = truth.reduce((m, value, j) => value ? m | (1 << j) : m, 0)
    const holds = mask === full
    return { i, world, truth, mask, result, holds, counter: holds && !result }
  })
  const models = rows.filter(row => row.holds)
  const counters = models.filter(row => row.counter)
  const supports = models.filter(row => row.result)
  const subsets = premiseIndex(rows, p.length)
  const relation = subsets[full].relation
  const valid = counters.length === 0, inconsistent = models.length === 0
  const cores = !valid ? [] : minimalSets(full, m =>
    inconsistent ? subsets[m].models === 0 : subsets[m].counters === 0)
  const repairs = inconsistent ? minimalSets(full, m => subsets[full ^ m].models > 0) : []
  const core = cores[0] ?? []
  const pattern = inconsistent ? 'conflict' : diagnosis(p, c, !valid)
  return {
    p, c, names, rows, models, counters, supports, valid, inconsistent, core,
    cores, repairs, subsets, full, relation, pattern
  }
}
export type Analysis = ReturnType<typeof analyze>
export type Row = Analysis['rows'][number]
export function check(arg: Argument) {
  return analyze(arg.premises.map(p => p.formula), arg.conclusion.formula)
}
export function sequent(a: Analysis) {
  return a.p.map(x => format(x)).join(',  ') + '  ∴  ' + format(a.c)
}

export function flips(i: number, j: number) {
  let bits = i ^ j, distance = 0
  while (bits) { bits &= bits - 1; distance++ }
  return distance
}

// World indices encode False as 1, so Hamming distance is exactly the number
// of proposition switches required. Break ties by the original table order.
export function nearest(row: Row, candidates: Row[]): Row | undefined {
  let best: Row | undefined, distance = Infinity
  for (const alternative of candidates) {
    const d = flips(row.i, alternative.i)
    if (d < distance || (d === distance && best && alternative.i < best.i)) {
      best = alternative
      distance = d
    }
  }
  return best
}

export function contrast(a: Analysis, row: Row) {
  const other = nearest(row, !row.holds ? a.models : row.result ? a.counters : a.supports)
  const changed = other ? a.names.filter(name => row.world[name] !== other.world[name]) : []
  return { other, changed }
}

export function worldIndex(names: string[], world: World) {
  return names.reduce((index, name) => index * 2 + Number(world[name] === false), 0)
}

// The two Gray-code axes partition the variables. Consecutive cells along
// either axis differ in exactly one bit, including at the wrap-around edge.
export function grayGrid(n: number) {
  const xBits = Math.ceil(n / 2), yBits = n - xBits
  const gray = (i: number) => i ^ (i >>> 1)
  const cells = Array.from({ length: 1 << yBits }, (_, y) =>
    Array.from({ length: 1 << xBits }, (_, x) => (gray(y) << xBits) | gray(x)))
  return { cells, xBits, yBits }
}

// Return values of all subexpressions in evaluation order, once per distinct
// subexpression. This is a trace in one world, separate from global validity.
export function trace(expr: Expr, world: World) {
  const seen = new Set<string>()
  const steps: { formula: string, value: boolean, inputs: boolean[], operator: string }[] = []
  function visit(x: Expr): boolean {
    const inputs = x.kind === 'binary' ? [visit(x.left), visit(x.right)] :
      x.kind === 'neg' ? [visit(x.child)] : []
    const formula = format(x), value = evaluate(x, world)
    if (!seen.has(formula)) {
      seen.add(formula)
      steps.push({ formula, value, inputs, operator: x.kind === 'binary' ? x.op : x.kind === 'neg' ? '¬' : '' })
    }
    return value
  }
  visit(expr)
  return steps
}

// Abduction in a deliberately bounded language. Candidate hypotheses are
// conjunctions of at most three literals over atoms absent from the conclusion.
// A pattern must survive in a positive model and cover no countermodel.
// Ignore supersets of an already sufficient pattern.
export function hypotheses(a: Analysis) {
  const choices: { formula: string, kept: number, width: number }[] = []
  if (a.relation !== 'open' || a.p.length >= MAX_PREMISES) return choices
  const blocked = new Set(variables([a.c]))
  const bits = a.names.map((_, i) => 1 << (a.names.length - i - 1))
  const allowed = bits.filter((_, i) => !blocked.has(a.names[i]))
  const minimal = new Map<number, Set<number>>()
  function test(mask: number, width: number) {
    const survivors = new Map<number, number>()
    for (const r of a.supports) {
      const key = r.i & mask
      survivors.set(key, (survivors.get(key) ?? 0) + 1)
    }
    for (const r of a.counters) survivors.delete(r.i & mask)
    minimal.set(mask, new Set(survivors.keys()))
    for (const [key, kept] of survivors) {
      if (allowed.some(bit => (mask & bit) && minimal.get(mask ^ bit)?.has(key & ~bit))) continue
      const formula = a.names.flatMap((name, i) =>
        bits[i] & mask ? [(bits[i] & key ? '¬' : '') + name] : []).join(' ∧ ')
      if (formula.length <= MAX_LENGTH) choices.push({ formula, kept, width })
    }
  }
  function walk(start: number, remaining: number, mask: number, width: number) {
    if (!remaining) { test(mask, width); return }
    for (let i = start; i <= allowed.length - remaining; i++) {
      walk(i + 1, remaining - 1, mask | allowed[i], width)
    }
  }
  for (let width = 1; width <= Math.min(3, allowed.length); width++) walk(0, width, 0, width)
  return choices.sort((x, y) => x.width - y.width || y.kept - x.kept)
}

// The second premise can itself be an implication. Identify the conditional
// used by the diagnosis even when the premises are in reverse order.
export function fallacyRule(a: Analysis) {
  if (a.pattern !== 'affirm' && a.pattern !== 'deny') return
  for (const [i, x] of a.p.entries()) {
    if (x.kind !== 'binary' || x.op !== '→') continue
    if (a.pattern === 'deny' || (format(x.left) === format(a.c) &&
      format(x.right) === format(a.p[1 - i]))) return x
  }
}

export function withConverse(a: Analysis) {
  const x = fallacyRule(a)
  if (!x || a.relation !== 'open') return
  const formula = format({ ...x, left: x.right, right: x.left })
  if (formula.length > MAX_LENGTH) return
  // A nested converse can need more parentheses than the original.
  try {
    const converse = parse(formula)
    if (a.counters.every(r => !evaluate(converse, r.world)) &&
      a.supports.some(r => evaluate(converse, r.world))) return formula
  } catch (err) { if (!(err instanceof LogicError)) throw err }
}
