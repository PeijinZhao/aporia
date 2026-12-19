import { check, format, parse, type Argument, type Expr } from './logic'

type Pair = [string, string]
type Example = { name: Pair, claims: Pair[], statements: [string, string, string], result: string, properties?: string[] }
export const examples: Example[] = [
  {
    name: ['Socrates and authority', '苏格拉底与权威'],
    claims: [['Socrates is intelligent', '苏格拉底很聪明'], ['Socrates questions authority', '苏格拉底质疑权威']],
    statements: ['P → Q', 'If Socrates is intelligent, he questions authority.', '如果苏格拉底很聪明，那么他就会质疑权威。'],
    result: 'Q P',
  }, {
    name: ['The examined life', '审视人生'],
    claims: [['I reflect on my beliefs', '我反思自己的信念'], ['I examine my life', '我审视自己的人生']],
    statements: ['P → Q', 'If I reflect on my beliefs, I examine my life.', '如果我反思自己的信念，那么我就审视自己的人生。'],
    result: 'P Q',
  }, {
    name: ['The silent bell', '沉默的铃铛'],
    claims: [['The bell rings', '铃铛响了'], ['I hear a sound', '我听到了声音']],
    statements: ['P → Q', 'If the bell rings, I hear a sound.', '如果铃铛响了，那么我就听到了声音。'],
    result: '¬Q ¬P', properties: ['I hear no sound.', '我没听到声音。', 'The bell does not ring.', '铃铛没响。'],
  }, {
    name: ['Rain in the garden', '花园里的雨'],
    claims: [['It rains', '下雨了'], ['The garden is wet', '花园湿了']],
    statements: ['P → Q', 'If it rains, the garden is wet.', '如果下雨，那么花园就湿了。'],
    result: '¬P ¬Q', properties: ['It does not rain.', '没下雨。', 'The garden is dry.', '花园是干的。'],
  }, {
    name: ['A choice of paths', '岔路口的选择'],
    claims: [['I go east', '我向东走'], ['I go west', '我向西走']],
    statements: ['P ∨ Q', 'I go east or I go west.', '我向东走或向西走。'],
    result: '¬P Q', properties: ['I do not go east.', '我没有向东走。', 'I go west.', '我向西走。'],
  }, {
    name: ['Knowledge and truth', '知识与真理'],
    claims: [['I know the claim', '我知道这个命题成立'], ['The claim is true', '这个命题为真'], ['Its negation is false', '它的否定为假']],
    statements: ['P → Q', 'If I know the claim, the claim is true.', '如果我知道这个命题成立，那么它就为真。'],
    result: 'Q→R P→R', properties: ['If the claim is true, its negation is false.', '如果命题为真，那么它的否定为假。', 'If I know the claim, its negation is false.', '如果我知道这个命题成立，那么它的否定为假。'],
  }, {
    name: ['Two incompatible reports', '彼此矛盾的报告'],
    claims: [['The door is open', '门开着'], ['The room is empty', '房间是空的']],
    statements: ['P', 'The door is open.', '门开着。'],
    result: '¬P Q', properties: ['The door is not open.', '门没有开。', 'The room is empty.', '房间是空的。']
  },
]
export function example(index: number, zh: boolean): Argument {
  const p = examples[index], n = Number(zh)
  const labels = Object.fromEntries(p.claims.map((pair, i) => ['PQR'[i], pair[n]]))
  const [b, c] = p.result.split(' ')
  const text = (k: string, i: number) => p.properties?.[i + n] ?? labels[k] + (zh ? '。' : '.')
  return {
    title: p.name[n], labels, premises: [
      { formula: p.statements[0], text: p.statements[1 + n] },
      { formula: format(parse(b)), text: text(b, 0) }
    ], conclusion: { formula: format(parse(c)), text: text(c, 2) }
  }
}
export function blank(): Argument {
  return { title: '', labels: {}, premises: [{ formula: '', text: '' }, { formula: '', text: '' }], conclusion: { formula: '', text: '' } }
}
export function describe(x: Expr, labels: Argument['labels'], zh: boolean): string {
  if (x.kind === 'atom') return labels[x.name] || x.name
  if (x.kind === 'constant') return x.value ? (zh ? '恒真' : 'Always true') : (zh ? '恒假' : 'Always false')
  const sub = (e: Expr) => {
    const s = describe(e, labels, zh)
    return e.kind === 'binary' ? '(' + s + ')' : s
  }
  if (x.kind === 'neg') return (zh ? '并非如此：' : 'It is false that ') + sub(x.child)
  const a = sub(x.left), b = sub(x.right)
  if (x.op === '→') return zh ? '如果' + a + '，那么' + b : 'If ' + a + ', then ' + b
  const words = zh ? { '∧': '，并且', '∨': '，或者', '↔': ' 当且仅当 ' } : { '∧': ' and ', '∨': ' or ', '↔': ' if and only if ' }
  return a + words[x.op] + b
}

export const sampleText = [
  'If someone is intelligent, they question authority. Socrates questions authority. Therefore, Socrates is intelligent.',
  '如果某人很聪明，那么他会质疑权威。苏格拉底质疑权威。因此，苏格拉底很聪明。'
]
// Instantiate a narrow "someone … they …" pattern only if a named instance
// of BOTH clauses already occurs in the text. Never invent a referent.
function instance(lines: string[], last: string) {
  if (lines.length !== 2) return false
  const claims = [lines[1], last]
  const en = lines[0].match(/^if someone is (.+?)(?:,\s*(?:then )?| then )they ([a-z]+)( .+)$/i)
  const cn = lines[0].match(/^如果某人(.+?)[，,](?:那么)?[他她]会(.+)$/)
  for (const [p, q] of [claims, [last, lines[1]]]) {
    const name = p.match(/^([A-Z][a-zA-Z-]*) is (.+)$/)
    if (en && name && name[2].toLowerCase() === en[1].toLowerCase()) {
      const verb = en[2].toLowerCase()
      const singular = /[^aeiou]y$/.test(verb) ? verb.slice(0, -1) + 'ies' : verb + (/(ss|sh|ch|x|z|o)$/.test(verb) ? 'es' : 's')
      if (q.toLowerCase() === (name[1] + ' ' + singular + en[3]).toLowerCase()) {
        lines[0] = 'If ' + p + ', then ' + q
        return true
      }
    }
    if (cn && p.endsWith(cn[1])) {
      const subject = p.slice(0, -cn[1].length)
      if (subject && q === subject + cn[2]) {
        lines[0] = '如果' + p + '，那么' + q
        return true
      }
    }
  }
  return false
}

// A deliberately small, reviewable grammar. It proposes bindings, never a verdict.
export function draft(source: string, zh: boolean): { arg: Argument, grounded: boolean } {
  const warn = (en: string, cn: string): never => { throw new Error(zh ? cn : en) }
  const sides = source.split(/∴|⊢|\|-/)
  if (sides.length === 2 && !/[.。]/.test(source)) {
    const clause = (part: string) => ({ formula: format(parse(part.trim())), text: '' })
    const arg = { title: '', premises: sides[0].split(/[,，;；\n]/).map(clause), conclusion: clause(sides[1]), labels: {} }
    check(arg)
    return { arg, grounded: false }
  }
  const lines = source.trim().split(/[.。\n;；]+/).map(s => s.trim()).filter(Boolean)
  const therefore = /^(?:therefore\b|thus\b|hence\b|so\b|因此|所以|故|∴)[,，:\s]*/i
  if (lines.length < 2 || !therefore.test(lines[lines.length - 1]) || lines.slice(0, -1).some(s => therefore.test(s))) {
    warn('Use one statement per sentence. Start the final sentence with “Therefore,”.', '每句话写一个陈述。最后一句请用“因此”或“所以”开头。')
  }
  const last = lines.pop()!.replace(therefore, '')
  if (/[¬~∧∨→↔⊤⊥&|]|[=-]>/.test([...lines, last].join(' '))) {
    const clause = (part: string) => ({ formula: format(parse(part)), text: '' })
    const arg = { title: '', premises: lines.map(clause), conclusion: clause(last), labels: {} }
    check(arg)
    return { arg, grounded: false }
  }
  const grounded = instance(lines, last)
  const labels: Record<string, string> = {}, keys = new Map<string, string>()
  function atom(raw: string): string {
    let s = raw.trim().replace(/^(?:that\s+|则)/i, '')
    const neg = /^(?:not\s+|it is (?:false|not true) that\s+|并非|不是说|¬)/i
    let invert = neg.test(s)
    s = s.replace(neg, '').trim()
    if (/\b(is|are|was|were) not\b/i.test(s)) {
      invert = !invert
      s = s.replace(/\b(is|are|was|were) not\b/i, '$1')
    }
    if (!s || /\b(if|then|or|and|unless|every|some|all|any|nobody|no|never|not|someone|only)\b|如果|或者|并且|所有|某人|则|[?？!！(),，]/i.test(s)) {
      warn('Use simple repeated clauses or write the formulas directly. Quantifiers and nested clauses need your interpretation.', '请使用重复的简单短句，或直接填写公式。量词和嵌套从句需要人工解释。')
    }
    const key = s.toLowerCase().replace(/\s+/g, ' ')
    if (!keys.has(key)) {
      const name = 'PQRSTUVWXY'[keys.size]
      if (!name) warn('Use at most 10 propositions.', '最多支持 10 个命题。')
      keys.set(key, name)
      labels[name] = s.charAt(0).toUpperCase() + s.slice(1)
    }
    return (invert ? '¬' : '') + keys.get(key)!
  }
  function statement(text: string) {
    const rule = text.match(/^if\s+(.+?)(?:,\s*(?:then\s+)?|\s+then\s+)(.+)$/i)
      ?? text.match(/^如果(.+?)(?:[，,]\s*(?:那么|则)?|那么|则)(.+)$/)
    const bilingual = text.match(/^(.+?)\s*(?:\bif and only if\b|当且仅当)\s*(.+)$/i)
    const pair = text.match(/^(.+?)\s*(\band\b|\bor\b|或者|并且)\s*(.+)$/i)
    const formula = rule ? atom(rule[1]) + ' → ' + atom(rule[2])
      : bilingual ? atom(bilingual[1]) + ' ↔ ' + atom(bilingual[2])
        : pair ? atom(pair[1]) + (/or|或者/i.test(pair[2]) ? ' ∨ ' : ' ∧ ') + atom(pair[3])
          : atom(text)
    return { formula, text }
  }
  const arg = { title: '', premises: lines.map(statement), conclusion: statement(last), labels }
  check(arg)
  return { arg, grounded }
}
