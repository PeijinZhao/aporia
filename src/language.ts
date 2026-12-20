import { type Alignment, type Choices, bind, planBindings, polarity, thirdPerson } from './alignment'
import { check, format, parse, MAX_LENGTH, type Argument, type Expr } from './logic'

type Pair = [string, string]
type Example = { name: Pair, claims: Pair[], statements: [string, string, string], result: string, properties?: string[] }
const basics: Example[] = [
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
type Study = {
  name: Pair, claims: Pair[], premises: string[], conclusion: string
  assumptions?: number[], wording?: Pair[]
}
const studies: Study[] = [
  {
    name: ['Two paths to identity', '人格同一性的两条路径'],
    claims: [['Memory continues', '记忆延续'], ['The body continues', '身体延续'], ['The person persists', '人格延续']],
    premises: ['P', 'P → R', 'Q', 'Q → R'], conclusion: 'R', assumptions: [1, 3]
  }, {
    name: ['Two incompatible accounts', '两组矛盾证词'],
    claims: [['A witness was present', '证人在场'], ['The gate was locked', '大门上了锁'], ['The report is accurate', '记录准确']],
    premises: ['P', '¬P', 'Q', '¬Q'], conclusion: 'R'
  }, {
    name: ['Certainty and doubt', '确信与怀疑'],
    claims: [['I am certain of the claim', '我确信这一命题'], ['I doubt the claim', '我怀疑这一命题']],
    premises: ['P → ¬Q', 'P'], conclusion: 'Q'
  }, {
    name: ['The missing observation', '缺少的观察'],
    claims: [['The sensor detects motion', '传感器检测到运动'], ['The lamp is on', '灯亮着'], ['The manual switch is on', '手动开关已打开']],
    premises: ['P → Q', 'R → Q'], conclusion: 'Q'
  }, {
    name: ['Two switches in sync', '同步开关'],
    claims: [['Switch A is on', '开关 A 开启'], ['Switch B is on', '开关 B 开启'], ['The circuit is powered', '电路通电']],
    premises: ['P ↔ Q', 'R'], conclusion: 'P'
  }, {
    name: ['The ship of Theseus', '忒修斯之船'],
    claims: [
      ['The ship has a continuous history of use', '船的使用历史从未中断'],
      ['At least one original plank remains', '至少保留了一块原来的木板'],
      ['It is still the same ship', '它仍然是原来那艘船']
    ],
    premises: ['P', '¬Q', 'P → R', 'R → Q'], conclusion: 'R', assumptions: [2, 3],
    wording: [
      ['The ship stayed in service throughout the repairs.', '在整个维修过程中，船一直在使用。'],
      ['Every original plank has been replaced.', '原来的木板已经全部换掉了。'],
      ['Continuous use is enough to make it the same ship.', '只要使用历史连续，它就是原来的船。'],
      ['It is the same ship only if an original plank remains.', '只有保留至少一块原来的木板，它才是原来的船。']
    ]
  }
]
export const examples = [...basics, ...studies]

export function example(index: number, zh: boolean): Argument {
  const p = examples[index], n = Number(zh)
  const labels = Object.fromEntries(p.claims.map((pair, i) => ['PQR'[i], pair[n]]))
  if ('premises' in p) {
    const premises = p.premises.map((formula, i) => ({
      formula, text: p.wording?.[i]?.[n] ?? '',
      ...(p.assumptions?.includes(i) ? { assumption: true } : {})
    }))
    return { title: p.name[n], labels, premises, conclusion: { formula: p.conclusion, text: '' } }
  }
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
      const singular = thirdPerson(verb)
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
export function draft(source: string, zh: boolean): { arg: Argument, grounded: boolean, alignment?: Alignment } {
  const warn = (en: string, cn: string): never => { throw new Error(zh ? cn : en) }
  if (source.length > 2200) warn('Use at most 2,200 characters.', '一次最多输入 2200 个字符。')
  // Pretty printing adds spaces. A valid compact formula must remain editable
  // even when its expanded form is longer than the input limit.
  function symbolic(part: string) {
    const original = part.trim()
    const pretty = format(parse(original))
    return { formula: pretty.length <= MAX_LENGTH ? pretty : original, text: '' }
  }
  const sides = source.trim().split(/∴|⊢|\|-/)
  if (sides.length === 2 && !/[.。]/.test(source)) {
    const arg = { title: '', premises: sides[0].split(/[,，;；\n]/).map(symbolic), conclusion: symbolic(sides[1]), labels: {} }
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
    const arg = { title: '', premises: lines.map(symbolic), conclusion: symbolic(last), labels: {} }
    check(arg)
    return { arg, grounded: false }
  }
  if (lines.length > 6) warn('Enter at most six premises.', '最多输入六个前提。')
  const quantified = [...lines, last].findIndex(s => /\b(every|all|some|any|nobody)\b|所有|全部|每[一位个条块只次]/i.test(s))
  if (quantified !== -1) {
    const phrase = [...lines, last][quantified].slice(0, 70)
    warn('Quantifier in “' + phrase + '”. Write the proposition as a formula or choose an example below.',
      '“' + phrase + '”涉及量词。请手动填写公式，或从下方选择预设示例。')
  }
  const grounded = instance(lines, last)
  const labels: Record<string, string> = {}, keys = new Map<string, string>()
  const mentions: Alignment['mentions'] = {}
  let line = 0
  function atom(raw: string): string {
    const { s, negative: invert } = polarity(raw)
    // "I hear no sound" can be compared with "I hear a sound" for review.
    // Other uses of a quantifier still require a manual formalization.
    const clause = s.replace(/^(.+?\s(?:hear|hears|see|sees|receive|receives)) no ([a-z]+)$/i, '$1 $2')
    if (!s || /\b(if|then|or|and|unless|every|some|all|any|nobody|no|never|not|someone|only)\b|如果|或者|并且|所有|某人|则|除非|否则|只有|只要|当且仅当|[?？!！(),，]/i.test(clause)) {
      warn('Use simple repeated clauses or write the formulas directly. Quantifiers and nested clauses need your interpretation.', '请使用重复的简单短句，或直接填写公式。量词和嵌套从句需要人工解释。')
    }
    const key = s.toLowerCase().replace(/\s+/g, ' ')
    if (!keys.has(key)) {
      const name = 'PQRSTUVWXY'[keys.size]
      if (!name) warn('Use at most 10 propositions.', '最多支持 10 个命题。')
      keys.set(key, name)
      labels[name] = s.charAt(0).toUpperCase() + s.slice(1)
    }
    const name = keys.get(key)!
    const refs = mentions[name] ??= []
    refs.push({ text: raw.trim(), line, negative: invert })
    return (invert ? '¬' : '') + name
  }
  // Bind atoms in reading order, including when "if" or "only" reverses
  // the semantic direction. Do not infer the scope of mixed conjunctions.
  function clause(text: string, compound: boolean): string {
    const parts = text.split(/\s*(\band\b|\bor\b|或者|或(?!许|然|者)|并且)\s*/i)
    if (parts.length === 1) return atom(text)
    if (!compound || parts.length !== 3 || /^(?:it is (?:false|not true) that|不是说|并非如此|并非)/i.test(text)) {
      return warn('Use one connective per clause and mark its scope with “then”, or enter the formula.', '请在每个分句中只使用一个连接词，并用“那么”标明范围，或填写公式。')
    }
    return atom(parts[0]) + (/or|或/i.test(parts[1]) ? ' ∨ ' : ' ∧ ') + atom(parts[2])
  }
  function statement(text: string) {
    const rule = text.match(/^if\s+(.+?)(?:,\s*(?:then\s+)?|\s+then\s+)(.+)$/i)
      ?? text.match(/^如果(.+?)(?:[，,]\s*(?:那么|则)?|那么|则)(.+)$/)
      ?? text.match(/^只要(.+?)[，,]?\s*就(.+)$/)
    const iff = text.match(/^(.+?)\s*(?:\bif and only if\b|当且仅当)\s*(.+)$/i)
    const only = text.match(/^(.+?)\s+only if\s+(.+)$/i)
    const reverse = text.match(/^(.+?)\s+if\s+(.+)$/i) ?? text.match(/^只有(.+?)[，,]?\s*才(.+)$/)
    const unless = text.match(/^unless\s+(.+?),\s*(.+)$/i) ?? text.match(/^除非(.+?)[，,]?\s*否则[，,]?(.+)$/)
    const postfix = text.match(/^(.+?)\s+unless\s+(.+)$/i)
    let formula: string
    if (rule) {
      const explicit = /\bthen\b|那么|则|只要/i.test(text)
      formula = clause(rule[1], explicit) + ' → ' + clause(rule[2], explicit)
    } else if (iff) formula = atom(iff[1]) + ' ↔ ' + atom(iff[2])
    else if (only) formula = atom(only[1]) + ' → ' + atom(only[2])
    else if (reverse) {
      const [a, b] = [atom(reverse[1]), atom(reverse[2])]
      formula = b + ' → ' + a
    } else if (unless) formula = '¬' + atom(unless[1]) + ' → ' + atom(unless[2])
    else if (postfix) {
      const [a, b] = [atom(postfix[1]), atom(postfix[2])]
      formula = '¬' + b + ' → ' + a
    } else formula = clause(text, true)
    line++
    return { formula, text }
  }
  const arg = { title: '', premises: lines.map(statement), conclusion: statement(last), labels }
  check(arg)
  return { arg, grounded, alignment: planBindings(arg, mentions) }
}

// Recover the binding controls after editing a saved case without adding a
// second, potentially stale source of truth to bookmarks or portable JSON.
// A replay must reproduce every stored formula and every remaining label.
export function reopenBindings(arg: Argument, zh: boolean) {
  const fields = [...arg.premises, arg.conclusion]
  if (fields.some(s => !s.text || s.assumption)) return null
  const text = fields.map((s, i) => (i === arg.premises.length ? 'Therefore, ' : '') + s.text).join('\n')
  try {
    const plan = draft(text, zh).alignment
    if (!plan || Object.keys(plan.original.labels).length < 2) return null
    const raw = [...plan.original.premises, plan.original.conclusion]
    if (raw.length !== fields.length) return null
    const choices: Choices = {}
    function match(a: Expr, b: Expr, invert = false): boolean {
      if (a.kind === 'neg') return match(a.child, b, !invert)
      if (b.kind === 'neg') return match(a, b.child, !invert)
      if (a.kind === 'binary' && b.kind === 'binary')
        return !invert && a.op === b.op && match(a.left, b.left) && match(a.right, b.right)
      if (a.kind !== 'atom' || b.kind !== 'atom') return false
      const value = (invert ? '¬' : '') + b.name
      if (choices[a.name] && choices[a.name] !== value) return false
      choices[a.name] = value
      return true
    }
    if (!raw.every((s, i) => match(parse(s.formula), parse(fields[i].formula)))) return null
    const replay = bind(plan, choices).arg
    const all = [...replay.premises, replay.conclusion]
    if (!all.every((s, i) => s.formula === fields[i].formula && s.text === fields[i].text)) return null
    if (Object.keys(replay.labels).length !== Object.keys(arg.labels).length ||
      Object.keys(replay.labels).some(k => replay.labels[k] !== arg.labels[k])) return null
    return { plan, choices }
  } catch {
    // Freeform descriptions need not follow the grammar. Formulas still work.
    return null
  }
}
