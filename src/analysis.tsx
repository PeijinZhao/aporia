import * as React from 'react'
import { type Argument, type Analysis, type Row, format, sequent, check, MAX_LENGTH } from './logic'
import { Icon, MathText } from './visuals'
import { describe } from './language'

type Pair = [string, string]
const patterns: Record<string, Pair> = {
  affirm: ['Affirming the consequent', '肯定后件'],
  deny: ['Denying the antecedent', '否定前件'],
  mp: ['Modus ponens', '肯定前件'],
  mt: ['Modus tollens', '否定后件式'],
  ds: ['Disjunctive syllogism', '选言三段论'],
  chain: ['Hypothetical syllogism', '假言三段论'],
  conflict: ['Inconsistent premises', '前提不相容']
}
export const patternName = (a: Analysis, zh: boolean) =>
  (patterns[a.pattern] ?? (a.valid ? ['Valid inference', '推理有效'] : ['Invalid inference', '推理无效']))[Number(zh)]
export function verdict(a: Analysis, zh: boolean) {
  return a.inconsistent ? (zh ? '前提矛盾' : 'Inconsistent') : a.valid ? (zh ? '有效' : 'Valid') : (zh ? '无效' : 'Invalid')
}
export function explain(a: Analysis, zh: boolean) {
  const t = (en: string, cn: string) => zh ? cn : en
  const rule = a.p.find(p => p.kind === 'binary' && p.op === '→')
  const x = rule?.kind === 'binary' ? format(rule.left) : '', y = rule?.kind === 'binary' ? format(rule.right) : ''
  switch (a.pattern) {
    case 'affirm': return t(x + ' implies ' + y + ', but knowing that ' + y + ' is true does not establish that ' + x + ' is true.', x + ' 能推出 ' + y + '，但仅凭 ' + y + ' 为真，无法推出 ' + x + ' 为真。')
    case 'deny': return t('If ' + x + ' is false, the conditional leaves ' + y + ' open. Another condition could still make it true.', x + ' 为假时，条件句并未限定 ' + y + ' 的真假。它仍可能因其他条件成立而为真。')
    case 'mp': return t('The conditional and its antecedent together guarantee the consequent.', '条件句成立且前件为真，所以后件必然为真。')
    case 'mt': return t('If the consequent is false, the antecedent must also be false for the conditional to hold.', '若条件句成立而后件为假，则前件必然为假。')
    case 'ds': return t('At least one alternative is true. Ruling out one leaves the other.', '至少有一个选项为真。已排除其中一个，所以另一个必然为真。')
    case 'chain': return t('The first conditional leads to the second. Together they support the final implication.', '第一个条件句的后件是第二个的前件。两者相接即可推出结论。')
    case 'conflict': return t('No assignment satisfies all premises. The inference is vacuously valid.', '没有任何赋值能让所有前提同时成立。这个推理在形式上空真有效。')
    default: return a.valid ? t('The conclusion holds in every world in which all premises hold.', '只要所有前提成立，结论就成立。') : t('At least one assignment makes every premise true and the conclusion false.', '至少有一种赋值能让所有前提为真而结论为假。')
  }
}
export function worldLabel(row: Row, a: Analysis, zh: boolean) {
  return a.names.map(name => name + ' = ' + (row.world[name] ? (zh ? '真' : 'True') : (zh ? '假' : 'False'))).join(', ') || (zh ? '无变量' : 'No variables')
}
export function Assignments({ a, arg, row, zh, pick }: { a: Analysis, arg: Argument, row: Row, zh: boolean, pick: (i: number) => void }) {
  const t = (en: string, cn: string) => zh ? cn : en
  function set(name: string, value: boolean) {
    const i = a.names.indexOf(name)
    const bit = 1 << (a.names.length - i - 1)
    pick(value ? row.i & ~bit : row.i | bit)
  }
  return <div className="assignments">
    <div className="field-head"><h3>{t('Truth values', '真值赋值')}</h3>
      <button title={t('Reset truth values', '重置真值')} className="icon-btn" onClick={() => pick(0)}><Icon name="reset" size={16} /></button>
    </div>
    {a.names.map(name => {
      const val = row.world[name]
      return <div className="assign" key={name}>
        <span className="variable" title={name}>{name}</span>
        <span className="meaning" title={arg.labels[name] || name}>{arg.labels[name] || t('Proposition ', '命题 ') + name}</span>
        <div className="binary" role="group" aria-label={name}>
          {[true, false].map(v => <button key={String(v)} aria-label={name + ' ' + (v ? t('True', '真') : t('False', '假'))} aria-pressed={val === v} className={(val === v) ? String(v) : ''} onClick={() => set(name, v)}>{v ? t('True', '真') : t('False', '假')}</button>)}
        </div>
      </div>
    })}
    {!a.names.length && <p>{t('This argument uses constants only.', '此论证只包含常量。')}</p>}
  </div>
}
export function Status({ a, zh }: { a: Analysis, zh: boolean }) {
  const color = a.inconsistent ? 'amber' : a.valid ? 'true' : 'false'
  return <span className={'status ' + color}><span />{verdict(a, zh)}</span>
}
export function AnalysisPanel({ a, arg, row, zh, pick, inspect }: {
  a: Analysis, arg: Argument, row: Row, zh: boolean, pick: (i: number) => void, inspect: () => void
}) {
  const t = (en: string, cn: string) => zh ? cn : en
  const bad = row.truth.map((v, i) => v ? 0 : i + 1).filter(Boolean)
  const note = a.inconsistent ? [
    t('Conflicting premises', '前提冲突'), t('Check premises ' + a.core.map(i => i + 1).join(', ') + '. They cannot all be true.', '请检查前提 ' + a.core.map(i => i + 1).join('、') + '，它们不能同时为真。')
  ] : row.counter ? [
    t('Counterexample found', '找到反例'), t((a.p.length === 2 ? 'Both premises are' : a.p.length === 1 ? 'The premise is' : 'All premises are') + ' true, but the conclusion is false.', '所有前提都为真，但结论为假。')
  ] : row.holds ? [
    t('Conclusion holds here', '当前结论成立'), a.valid ? t('All premises and the conclusion are true in this world.', '在这个可能世界里，所有前提和结论都为真。') : t('The conclusion is true here. A different assignment can still refute the argument.', '当前结论为真。其他赋值仍可能构成反例。')
  ] : [t('Premise check failed', '前提未全部成立'),
  t((bad.length > 1 ? 'Premises ' : 'Premise ') + bad.join(', ') + (bad.length > 1 ? ' are' : ' is') + ' false. This world cannot be a counterexample.', '前提 ' + bad.join('、') + ' 为假。当前赋值无法构成反例。')]
  return <aside className="panel analysis">
    <div className="panel-bar"><h2><Icon name="pulse" size={21} />{t('Analysis', '推理分析')}</h2><Status a={a} zh={zh} /></div>
    <div className="insights">
      <div className="diagnosis">
        <div className="eyebrow">{a.inconsistent ? t('Consistency', '一致性') : a.valid ? t('Inference rule', '推理规则') : a.pattern === 'general' ? t('Logical validity', '逻辑有效性') : t('Logical fallacy', '逻辑谬误')}</div>
        <h3>{patternName(a, zh)}</h3>
        <p>{explain(a, zh)}</p>
      </div>
      <Assignments {...{ a, arg, row, zh, pick }} />
      <div className="insight-bottom">
        <div role="status" className={'notice ' + (a.inconsistent ? 'amber' : row.counter ? 'false' : row.holds ? 'true' : 'neutral')}>
          <Icon name={a.inconsistent ? 'warning' : row.counter ? 'target' : row.holds ? 'valid' : 'info'} size={20} />
          <div><strong>{note[0]}</strong><p>{note[1]}</p></div>
        </div>
        <button className="primary find" onClick={inspect}>
          <Icon name={a.valid ? 'layers' : 'search'} size={19} />
          {a.inconsistent ? t('Inspect conflict', '检查冲突') : a.valid ? t('Inspect proof', '查看有效性证明') : t('Find counterexample', '寻找反例')}
        </button>
      </div>
    </div>
  </aside>
}

// Test the converse as a possible extra premise. Require a consistent proof
// before offering it. Only the user can decide whether it is defensible.
function withConverse(arg: Argument, a: Analysis): Argument | undefined {
  if (a.pattern !== 'affirm' && a.pattern !== 'deny') return
  for (const x of a.p) {
    if (x.kind !== 'binary' || x.op !== '→') continue
    const formula = format({ ...x, left: x.right, right: x.left })
    if (formula.length > MAX_LENGTH) continue
    const candidate = { ...arg, premises: [...arg.premises, { formula, text: '', assumption: true }] }
    const verified = check(candidate)
    if (verified.valid && !verified.inconsistent) return candidate
  }
}

export function Evidence({ arg, a, row, zh, pick, table, propose, socrates }: { socrates: boolean, arg: Argument, a: Analysis, row: Row, zh: boolean, pick: (i: number) => void, table: () => void, propose: (arg: Argument) => void }) {
  const t = (en: string, cn: string) => zh ? cn : en
  const candidate = withConverse(arg, a)
  const group = a.inconsistent ? a.rows : a.valid ? a.models : a.counters
  const which = group.findIndex(r => r.i === row.i)
  const pos = Math.max(0, which)
  const example = group[pos]
  const core = a.core.map(i => format(a.p[i])).join(', ')
  return <>
    <div className="modal-body evidence">
      <div className="display-math"><MathText value={sequent(a)} /><Status a={a} zh={zh} /></div>
      <p>{a.inconsistent ? t('These premises cannot all hold together. One minimal conflicting set is', '以下前提不能同时成立。其中一组最小冲突为') :
        a.valid ? (a.core.length ? t('These premises suffice to guarantee the conclusion. Removing any one from this set breaks that guarantee.', '下列前提足以推出结论。从这组前提中移除任何一条，都将无法保证结论成立。') : t('The conclusion is a tautology. No premises are needed.', '结论为重言式，无需任何前提。')) :
          socrates ? t('Suppose Socrates questions authority out of habit. Both premises could then be true even if Socrates were not intelligent.', '假设苏格拉底只是出于习惯质疑权威。即使他并不聪明，两个前提也都可以成立。') :
            t('This assignment refutes the inference. It leaves every premise true while making the conclusion false.', '这组赋值使每个前提为真而结论为假，因此推理无效。')}</p>
      {a.valid && a.core.length > 0 && <div className="core"><MathText value={core} /></div>}
      <div className="pager">
        <strong>{a.inconsistent ? t('World', '赋值') : a.valid ? t('Model', '模型') : t('Counterexample', '反例')} {pos + 1} / {group.length}</strong>
        <div><button title={t('Previous', '上一个')} className="icon-btn" disabled={pos === 0} onClick={() => pick(group[pos - 1].i)}><Icon name="back" /></button>
          <button title={t('Next', '下一个')} className="icon-btn" disabled={pos === group.length - 1} onClick={() => pick(group[pos + 1].i)}><Icon name="arrow" /></button></div>
      </div>
      <div className="world-text">{worldLabel(example, a, zh)}</div>
      {[...arg.premises, arg.conclusion].map((s, i) => {
        const expr = i === a.p.length ? a.c : a.p[i], val = i === a.p.length ? example.result : example.truth[i]
        return <div className="test-line" key={i}>
          <MathText value={(i === a.p.length ? '∴  ' : '') + format(expr)} />
          <span>{s.text || describe(expr, arg.labels, zh)}</span>
          <strong className={val ? 'true' : 'false'}>{val ? t('True', '真') : t('False', '假')}</strong>
        </div>
      })}
      {candidate && <div className="assumption">
        <h3>{t('What would close the gap?', '什么假设可以补足推理？')}</h3>
        <p>{t('Adding the converse makes this argument valid. You would still need a reason to accept that extra premise.', '加入逆命题后，推理在形式上有效。你仍然需要为这个额外前提提供独立的理由。')}</p>
        <button className="secondary" onClick={() => propose(candidate)}>{t('Try assuming', '尝试加入假设')}<MathText value={candidate.premises.at(-1)!.formula} /><Icon name="arrow" size={16} /></button>
      </div>}
      <p className="note">{t('Assignments checked · ' + a.rows.length + '. All premises hold in ' + a.models.length + '. The conclusion fails in ' + a.counters.length + ' of those.', '已遍历 ' + a.rows.length + ' 种赋值。前提全真的有 ' + a.models.length + ' 种，其中结论为假的有 ' + a.counters.length + ' 种。')}</p>
    </div>
    <div className="modal-foot"><button className="primary" onClick={table}>{t('View truth table', '查看真值表')}<Icon name="arrow" size={16} /></button></div>
  </>
}
