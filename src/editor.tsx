import * as React from 'react'
import { type Argument, type Statement, type Analysis, parse, analyze, variables, format, MAX_PREMISES, MAX_LENGTH, LogicError } from './logic'
import { draft, sampleText } from './language'
import { Icon } from './visuals'

export function Editor({ start, focus, zh, apply, cancel, fresh }: {
  start: Argument, focus: number, zh: boolean, apply: (arg: Argument) => void, cancel: () => void, fresh: boolean
}) {
  const [arg, set] = React.useState(start)
  const [selected, select] = React.useState(focus)
  const [writing, write] = React.useState(false)
  const [text, setText] = React.useState('')
  const [err, error] = React.useState('')
  const [proposal, propose] = React.useState<'grounded' | 'draft' | null>(null)
  const [submitted, submit] = React.useState(false)
  const fields = React.useRef<(HTMLInputElement | null)[]>([])
  const n = arg.premises.length, all = [...arg.premises, arg.conclusion]
  const t = (en: string, cn: string) => zh ? cn : en
  const friendly = (e: unknown) => e instanceof LogicError ? e.localized(zh) : e instanceof Error ? e.message : String(e)
  // Descriptions, titles and labels never affect the truth table.
  const formulas = JSON.stringify(all.map(s => s.formula))
  const { names, result, mainError, issues } = React.useMemo(() => {
    const input: string[] = JSON.parse(formulas)
    const issues: string[] = []
    const parsed = input.flatMap((f, i) => {
      try { return [parse(f)] }
      catch (e) { issues[i] = friendly(e); return [] }
    })
    let names: string[] = [], result: Analysis | undefined, mainError = ''
    try {
      names = variables(parsed)
      if (parsed.length === input.length) result = analyze(input.slice(0, -1), input.at(-1)!)
    } catch (e) { mainError = friendly(e) }
    return { names, result, mainError, issues }
  }, [formulas, zh])
  const status = result?.inconsistent ? t('Inconsistent premises', '前提矛盾')
    : result?.valid ? t('Valid argument', '论证有效') : t('Invalid argument', '论证无效')
  React.useEffect(() => {
    if (!writing) fields.current[focus]?.focus()
  }, [writing, focus])
  function patch(i: number, update: Partial<Statement>) {
    const s = { ...all[i], ...update }
    if (update.formula !== undefined && update.formula !== all[i].formula) {
      // Never silently reuse the description of an earlier expression.
      s.text = ''
    }
    set(i === n ? { ...arg, conclusion: s } : { ...arg, premises: arg.premises.map((item, j) => i === j ? s : item) })
  }
  function insert(op: string) {
    const i = Math.min(selected, n), input = fields.current[i]
    if (!input) return
    const old = all[i].formula, start = input.selectionStart ?? old.length, end = input.selectionEnd ?? start
    const word = ['¬', '(', ')'].includes(op) ? op : ' ' + op + ' '
    if (old.length + word.length - (end - start) > MAX_LENGTH) return
    patch(i, { formula: old.slice(0, start) + word + old.slice(end) })
    requestAnimationFrame(() => { input.focus(); input.setSelectionRange(start + word.length, start + word.length) })
  }
  function convert() {
    try {
      const proposal = draft(text, zh)
      set({ ...proposal.arg, title: arg.title || proposal.arg.title })
      propose(proposal.grounded ? 'grounded' : 'draft')
      write(false); select(0); submit(false); error('')
    } catch (e) { error(friendly(e)) }
  }
  function save() {
    submit(true)
    if (!result) {
      fields.current[issues.findIndex(Boolean)]?.focus()
      return
    }
    const tidy = (s: Statement) => {
      const printed = format(parse(s.formula))
      return { ...s, formula: printed.length > MAX_LENGTH ? s.formula.trim() : printed, text: s.text.trim() }
    }
    apply({
      title: arg.title.trim() || t('Untitled argument', '未命名论证'),
      labels: Object.fromEntries(names.map(v => [v, (arg.labels[v] || '').trim()])),
      premises: arg.premises.map(tidy), conclusion: tidy(arg.conclusion)
    })
  }
  return <form onSubmit={e => { e.preventDefault(); writing ? convert() : save() }}>
    <div className="modal-body editor">
      <div className="switcher">
        <button type="button" className={!writing ? 'on' : ''} onClick={() => write(false)}><Icon name="code" size={17} />{t('Formulas', '公式')}</button>
        <button type="button" className={writing ? 'on' : ''} onClick={() => write(true)}><Icon name="text" size={17} />{t('From text', '从文本转换')}</button>
      </div>
      {writing ? <div className="text-entry">
        <p>{t('Write one statement per sentence. Use “If …, then …” and start the conclusion with “Therefore,”. Repeat the same wording for each proposition. You can also paste P → Q, Q ∴ P.', '每句话写一个陈述。用“如果……，那么……”表达条件句，以“因此”开头写结论。相同的命题要用相同的措辞。也可粘贴 P → Q, Q ∴ P。')}</p>
        <textarea autoFocus lang={zh ? 'zh' : 'en'} rows={6} maxLength={2200} aria-label={t('Argument in words', '自然语言论证')} value={text} onChange={e => { setText(e.target.value); error('') }} placeholder={sampleText[Number(zh)]} />
        <button className="link" type="button" onClick={() => { setText(sampleText[Number(zh)]); error('') }}>{t('Use the Socrates example', '填入苏格拉底示例')}</button>
        {err && <p className="error" role="alert">{err}</p>}
        <details className="syntax-help">
          <summary>{t('If, only if, unless', '如果、只有和除非')}</summary>
          <p>{t('A if B means B → A. A only if B means A → B. A unless B means ¬B → A. Use “then” for a compound condition.', '“只有 A，才 B”表示 B → A。“只要 A，就 B”表示 A → B。“除非 A，否则 B”表示 ¬A → B。复合条件请用“那么”标明范围。')}</p>
        </details>
        <p className="note">{t('This local rule-based draft replaces the formula fields for review. Check all names, negations and repeated clauses before applying.', '本地规则会生成草稿并替换当前公式字段。应用前请核对指代、否定词和重复出现的命题。')}</p>
      </div> : <>
        {proposal && <p className="note">{proposal === 'grounded' ? t('The name in the argument replaces “someone”. This checks only that instance. Review the formulas below.', '这里把“某人”具体化为文中点名的人。本次只验证这个个例，请核对以下公式。') : t('Review every binding and formula. Wording differences can create separate propositions.', '请核对每个命题和公式。措辞不同的句子可能被识别为不同的命题。')}</p>}
        <input className="arg-name" aria-label={t('Argument name', '论证名称')} placeholder={t('Argument name (optional)', '论证名称（可选）')} maxLength={88} value={arg.title} onChange={e => set({ ...arg, title: e.target.value })} />
        <div className="operator-bar">{['¬', '∧', '∨', '→', '↔', '(', ')'].map((op, i) => <button key={op} type="button" title={['NOT', 'AND', 'OR', '->', '<->', '(', ')'][i]} onMouseDown={e => e.preventDefault()} onClick={() => insert(op)}>{op}</button>)}
          <span>{t('or type !  &  |  ->  <->', '也可输入 !  &  |  ->  <->')}</span></div>
        {all.map((s, i) => {
          const show = issues[i] && (s.formula.trim() || submitted)
          const name = i === n ? t('Conclusion', '结论') : t('Premise ', '前提 ') + (i + 1)
          return <div className="statement" key={i === n ? 'c' : i}>
            {i === n && n < MAX_PREMISES && <button type="button" className="link add" onClick={() => {
              set({ ...arg, premises: [...arg.premises, { formula: '', text: '' }] })
              requestAnimationFrame(() => fields.current[n]?.focus())
            }}><Icon name="plus" size={15} />{t('Add premise', '添加前提')}</button>}
            <div className="field-head"><label htmlFor={'formula' + i}>{name}</label>
              {i !== n && <><label className="subcheck"><input type="checkbox" checked={!!s.assumption} onChange={e => patch(i, { assumption: e.target.checked })} />{t('Assumption', '隐含假设')}</label>
                {n > 1 && <button type="button" className="icon-btn" title={t('Remove premise ', '移除前提 ') + (i + 1)} onClick={() => {
                  set({ ...arg, premises: arg.premises.filter((_, j) => j !== i) }); select(Math.min(selected, n - 1))
                }}><Icon name="trash" size={15} /></button>}</>}
            </div>
            <div className="field-pair">
              <input ref={el => { fields.current[i] = el }} id={'formula' + i} className="formula-input" spellCheck={false} autoComplete="off" aria-invalid={!!show} value={s.formula} maxLength={MAX_LENGTH} onFocus={() => select(i)} placeholder={i === n ? 'Q' : i === 0 ? 'P → Q' : i === 1 ? 'P' : 'R'} onChange={e => patch(i, { formula: e.target.value })} />
              <input aria-label={name + t(' description', '描述')} value={s.text} maxLength={220} onChange={e => patch(i, { text: e.target.value })} placeholder={t('Description (optional)', '自然语言描述（选填）')} />
            </div>
            {show && <small className="error">{issues[i]}</small>}
          </div>
        })}
        {!!names.length && <div className="definitions">
          <h3>{t('Propositions', '命题含义')} <small>{t('Optional', '选填')}</small></h3>
          {names.map(name => <label key={name}><i>{name}</i>
            <input value={arg.labels[name] || ''} placeholder={t('What does ' + name + ' mean?', name + ' 代表什么？')} maxLength={140} onChange={e => set({ ...arg, labels: { ...arg.labels, [name]: e.target.value } })} />
          </label>)}
        </div>}
        {!fresh && <p className="micro">{t('Editing a formula clears its old description. Check the wording after changing proposition meanings.', '修改公式会清除原描述。更改命题含义后，请核对各句描述。')}</p>}
        {mainError && <p className="error" role="alert">{mainError}</p>}
      </>}
    </div>
    <div className="modal-foot">
      {!writing && result && <span className={'preview ' + (result.inconsistent ? 'amber' : result.valid ? 'true' : 'false')} role="status">{status}</span>}
      <button className="secondary" type="button" onClick={cancel}>{t('Cancel', '取消')}</button>
      <button className="primary" type="submit">{writing ? t('Review formulas', '核对公式') : fresh ? t('Analyze argument', '分析论证') : t('Apply changes', '应用修改')}<Icon name="arrow" size={17} /></button>
    </div>
  </form>
}
