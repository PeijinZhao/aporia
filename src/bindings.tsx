import * as React from 'react'
import { type Alignment, type Choices, type Reason, bind } from './alignment'
import { check, type Argument } from './logic'
import { relationLabel } from './explore'
import { Icon, MathText } from './visuals'

const explanations: Record<Reason, [string, string]> = {
  particle: ['Do the extra words change the meaning?', '多出的助词改变了原意吗？'],
  negative: ['Does one statement negate the other?', '其中一句是否恰好否定了另一句？'],
  reference: ['Check who or what each statement refers to.', '请核对代词或省略的主语指向谁。'],
  voice: ['Check the actor, action and time in both sentences.', '请核对主动句与被动句的动作、时间和执行者。'],
  wording: ['Do these words express the same claim here?', '这两种措辞在这里表达同一件事吗？'],
  opposite: ['Opposites can leave room in between. Could both be false?', '反义词之间可能有中间状态。两句有可能同时为假吗？']
}

export type Review = { plan: Alignment, choices: Choices }

type Props = {
  review: Review, zh: boolean, back: () => void,
  accept: (arg: Argument, choices: Choices) => void
}

export function BindingReview({ review, zh, back, accept }: Props) {
  const { plan } = review
  const { original, hints, mentions } = plan
  const names = Object.keys(original.labels)
  const [choices, setChoices] = React.useState(review.choices)
  const [targets, setTargets] = React.useState<Record<string, string>>({})
  const [focused, focus] = React.useState('')
  const { arg, pending, resolved } = React.useMemo(() => bind(plan, choices), [plan, choices])
  const result = React.useMemo(() => pending.length ? null : check(arg), [arg, pending])
  const t = (en: string, cn: string) => zh ? cn : en
  const title = React.useRef<HTMLHeadingElement>(null)
  React.useLayoutEffect(() => {
    const dialog = title.current?.closest('dialog')
    if (dialog) dialog.scrollTop = 0
    title.current?.focus({ preventScroll: true })
  }, [])
  const line = (i: number) => i === original.premises.length ? t('Conclusion', '结论') : t('Premise ', '前提 ') + (i + 1)
  const extras = names.slice(1).filter(k => !hints[k])
  function compareWith(name: string) {
    const choice = choices[name]
    return targets[name] || (choice && choice !== name ? choice.replace(/^¬/, '') : hints[name]?.[0].target || names[0])
  }
  const current = focused || pending[0] || Object.keys(hints)[0] || names[1]
  const pair = [current, compareWith(current)]
  function excerpt(text: string, index: number) {
    const spans = pair.flatMap(k => mentions[k].filter(m => m.line === index))
      .map(m => ({ start: text.indexOf(m.text), length: m.text.length }))
      .filter(m => m.start >= 0).sort((a, b) => a.start - b.start)
    const parts: React.ReactNode[] = []
    let cursor = 0
    for (const { start, length } of spans) {
      if (start < cursor) continue
      parts.push(text.slice(cursor, start), <mark key={start}>{text.slice(start, start + length)}</mark>)
      cursor = start + length
    }
    return [...parts, text.slice(cursor)]
  }
  function item(name: string) {
    const earlier = names.slice(0, names.indexOf(name))
    const choice = choices[name] || (hints[name] ? '' : name)
    const target = compareWith(name)
    const hint = hints[name]?.find(h => h.target === target)
    const displayed = (k: string) => <div className="binding-label">
      <i>{k}</i>
      <span>{original.labels[k]}<small>{mentions[k].map(m =>
        line(m.line) + (m.negative ? ' (¬' + k + ')' : '')).join(' · ')}</small></span>
    </div>
    const option = (value: string, label: string) => <button type="button" key={value} data-choice={value}
      aria-pressed={choice === value} onClick={() => setChoices({ ...choices, [name]: value })}>{label}</button>
    return <section key={name} data-binding={name} className={'binding' + (choice ? ' answered' : '')}
      onFocus={() => focus(name)} onMouseEnter={() => focus(name)}>
      <div className="binding-head">
        <strong>{hint ? explanations[hint.reason][Number(zh)] : t('Compare statements', '比较命题')}</strong>
        {earlier.length > 1 && <select aria-label={t('Compare ' + name + ' with', '选择和 ' + name + ' 对照的命题')}
          value={target} onChange={e => {
            setTargets({ ...targets, [name]: e.target.value })
            setChoices({ ...choices, [name]: '' })
          }}>
          {earlier.map(k => <option key={k} value={k}>{k + ' · ' + original.labels[k]}</option>)}
        </select>}
      </div>
      {displayed(target)}
      {displayed(name)}
      {hint && <small className="binding-suggestion">{t('Possible reading', '可能的解释')}　{name} = {hint.negative ? '¬' : ''}{target}</small>}
      <div role="group" aria-label={t('Meaning of ', '命题含义 ') + name} className="binding-options">
        {option(target, t('Same as ', '等同于 ') + target)}
        {option('¬' + target, t('Negation of ', '等同于 ¬') + target)}
        {option(name, t('Keep ', '保留独立命题 ') + name)}
      </div>
    </section>
  }

  return <form onSubmit={e => { e.preventDefault(); if (!pending.length) accept(arg, choices) }}>
    <div className="modal-body bindings">
      <h3 ref={title} tabIndex={-1}>{t('Which statements belong together?', '哪些句子表达同一个命题？')}</h3>
      <p>{t('Compare each pair. A negation must be true exactly when the other statement is false. Keep different claims separate.', '核对每一组句子。只有两句始终一真一假时，才选否定（¬）。无法确定时，保留独立命题。')}</p>
      {names.filter(name => hints[name]).map(item)}
      {!!extras.length && <details open={!Object.keys(hints).length}>
        <summary>{t('Compare other statements', '手动对照其他命题')} ({extras.length})</summary>
        {extras.map(item)}
      </details>}
      <div className="binding-proof">
        <h3>{t('Formula preview', '公式预览')}</h3>
        {[...arg.premises, arg.conclusion].map((s, i) => <div className="binding-line" key={i}>
          <span><small>{line(i)}</small>{excerpt(s.text, i)}</span>
          <MathText value={s.formula} />
        </div>)}
        <div className="binding-key">{names.filter(k => resolved[k] !== k).map(k =>
          <span key={k}>{k} = {resolved[k]}</span>)}</div>
      </div>
    </div>
    <div className="modal-foot binding-foot">
      <span className="preview" role="status">{result ? relationLabel(result.relation, zh) :
        t(pending.length + ' to review', '待核对 ' + pending.length + ' 项')}</span>
      <button type="button" className="secondary" onClick={back}>{t('Back', '返回')}</button>
      <button type="submit" className="primary" disabled={!!pending.length}>{t('Use formulas', '采用公式')}<Icon name="arrow" size={16}/></button>
    </div>
  </form>
}
