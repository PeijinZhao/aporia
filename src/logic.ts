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

export function analyze(premises: string[], conclusion: string) {
  if (!premises.length || premises.length > MAX_PREMISES) throw new LogicError('premises')
  const p = premises.map(parse), c = parse(conclusion), names = variables([...p, c])
  const rows = Array.from({ length: 2 ** names.length }, (_, i) => {
    const world: World = {}
    names.forEach((name, j) => { world[name] = (i & (1 << (names.length - j - 1))) === 0 })
    const truth = p.map(x => evaluate(x, world)), result = evaluate(c, world), holds = truth.every(Boolean)
    return { i, world, truth, result, holds, counter: holds && !result }
  })
  const models = rows.filter(row => row.holds)
  const counters = models.filter(row => row.counter)
  const valid = counters.length === 0
  const inconsistent = models.length === 0
  // Deletion yields one inclusion-minimal proof support (or conflicting subset).
  let core = p.map((_, i) => i)
  if (valid) {
    for (const i of [...core].reverse()) {
      const rest = core.filter(j => j !== i)
      if (!rows.some(r => (inconsistent || !r.result) && rest.every(j => r.truth[j]))) core = rest
    }
  }
  const pattern = inconsistent ? 'conflict' : diagnosis(p, c, !valid)
  return { p, c, names, rows, models, counters, valid, inconsistent, core, pattern }
}
export type Analysis = ReturnType<typeof analyze>
export type Row = Analysis['rows'][number]
export function check(arg: Argument) {
  return analyze(arg.premises.map(p => p.formula), arg.conclusion.formula)
}
export function sequent(a: Analysis) {
  return a.p.map(x => format(x)).join(',  ') + '  ∴  ' + format(a.c)
}
