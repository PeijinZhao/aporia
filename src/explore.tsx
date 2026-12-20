import * as React from 'react'
import {
  type Analysis, type Argument, type Row, type Relation, type Expr,
  format, grayGrid, contrast, trace, members, maskOf, hypotheses, withConverse,
  variables, worldIndex, MAX_PREMISES
} from './logic'
import { describe } from './language'
import { Icon, MathText } from './visuals'

type Shared = { a: Analysis, arg: Argument, row: Row, zh: boolean }
const relations: Record<Relation, [string, string]> = {
  open: ['Either outcome is possible', '结论可真可假'],
  entailed: ['Conclusion follows', '结论必然成立'],
  refuted: ['Conclusion ruled out', '结论必然为假'],
  inconsistent: ['Premises conflict', '前提相互矛盾']
}
export function relationLabel(r: Relation, zh: boolean) { return relations[r][Number(zh)] }
const state = (r: Row) => r.counter ? 'counter' : r.holds ? 'support' : 'excluded'
const bits = (row: Row, names: string[]) => names.map(k => row.world[k] ? 'T' : 'F').join('') || '∅'
const description = (r: Row, zh: boolean) => r.counter ? (zh ? '反例' : 'Counterexample') :
  r.holds ? (zh ? '结论成立' : 'Conclusion true') : (zh ? '前提未全真' : 'Premise failed')

export function Spectrum({ a, zh, onOpen }: { a: Analysis, zh: boolean, onOpen?: () => void }) {
  const data = [
    ['support', a.supports.length, zh ? '成立' : 'Holds'],
    ['counter', a.counters.length, zh ? '反例' : 'Counter'],
    ['excluded', a.rows.length - a.models.length, zh ? '排除' : 'Excluded']
  ] as const
  const content = <>
    <span className="spectrum-line" aria-hidden="true">{data.map(([key, n]) =>
      n ? <span key={key} className={key} style={{ flex: n }} /> : null)}</span>
    <span className="spectrum-key">{data.map(([key, n, label]) =>
      <span key={key}><i className={key} /><b>{n}</b>{label}</span>)}</span>
  </>
  return onOpen ? <button className="spectrum" onClick={onOpen} title={zh ? '探索可能世界' : 'Explore possible worlds'}>{content}</button> :
    <div className="spectrum">{content}</div>
}

export function Calculation({ a, row, zh, arg }: Shared) {
  const [index, setIndex] = React.useState(0)
  const t = (en: string, cn: string) => zh ? cn : en
  const list = [...a.p, a.c]
  const truth = (v: boolean) => v ? t('True', '真') : t('False', '假')
  return <div className="calculation">
    <div className="trace-tabs">
      {list.map((_, i) => <button key={i} aria-pressed={index === i} onClick={() => setIndex(i)}>
        {i === a.p.length ? t('Conclusion', '结论') : t('Premise ', '前提 ') + (i + 1)}
      </button>)}
    </div>
    <div className="trace-rows">
      {trace(list[index], row.world).map(step => <div key={step.formula}>
        <MathText value={step.formula} />
        <span>{step.inputs.length === 2 ? step.inputs.map(truth).join(' ' + step.operator + ' ') :
          step.inputs.length ? '¬ ' + truth(step.inputs[0]) : arg.labels[step.formula] || t('Given', '已知')}</span>
        <b className={String(step.value)}>{truth(step.value)}</b>
      </div>)}
    </div>
    {list[index].kind === 'binary' && list[index].op === '→' &&
      <p className="micro">{t('An implication fails only when its antecedent is true and its consequent false.', '只有前件为真且后件为假时，蕴涵式才为假。')}</p>}
  </div>
}

// Cells use Gray order within each axis. The selected world's ordinary table
// index remains stable across views. One tab stop covers the whole grid.
export function Worlds({ a, arg, row, zh, pick, inspect }: Shared & { pick: (i: number) => void, inspect: () => void }) {
  const t = (en: string, cn: string) => zh ? cn : en
  const { cells, yBits } = React.useMemo(() => grayGrid(a.names.length), [a])
  const { other, changed } = contrast(a, row)
  const w = cells[0].length, h = cells.length
  const entries = React.useRef<(HTMLButtonElement | null)[]>([])
  const scroll = React.useRef<HTMLDivElement>(null)
  const list = a.names.join(' · ') || t('Constants', '常量')
  const label = (r: Row) => '#' + (r.i + 1) + ' · ' + a.names.map(k => k + '=' + (r.world[k] ? 'T' : 'F')).join(' ') + ' · ' + description(r, zh)
  const compact = a.rows.length > 16
  React.useLayoutEffect(() => {
    const parent = scroll.current, target = entries.current[row.i]
    if (!parent || !target) return
    const box = target.getBoundingClientRect(), frame = parent.getBoundingClientRect()
    if (box.left < frame.left || box.right > frame.right) parent.scrollLeft += (box.left + box.right - frame.left - frame.right) / 2
    if (box.top < frame.top || box.bottom > frame.bottom) parent.scrollTop += (box.top + box.bottom - frame.top - frame.bottom) / 2
  }, [row])
  function navigate(e: React.KeyboardEvent, y: number, x: number) {
    const moves: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
    if (!Object.hasOwn(moves, e.key)) return
    e.preventDefault()
    const [dx, dy] = moves[e.key]
    const i = cells[(y + dy + h) % h][(x + dx + w) % w]
    pick(i)
    entries.current[i]?.focus({ preventScroll: true })
  }
  const mini = w > 8
  return <section className="worlds">
    <div className="world-head">
      <div><small className="eyebrow">{t('Possible worlds', '可能世界')}</small>
        <div className="world-order" title={list}>{list}</div>
      </div>
      <button className="trace-btn" onClick={inspect}><Icon name="layers" size={15} />{t('Trace values', '逐步求值')}</button>
    </div>
    <div className="grid-viewport" ref={scroll}>
      <div className={'world-grid' + (compact ? ' compact' : '') + (mini ? ' miniature' : '')}
        role="group" aria-label={t('Assignments in Gray code order', '按格雷码排列的赋值')}
        style={{
          gridTemplateColumns: 'repeat(' + w + ', minmax(' + (mini ? 19 : compact ? 32 : 52) + 'px, 1fr))',
          maxWidth: w * (mini ? 28 : compact ? 64 : 196)
        }}>
        {cells.flatMap((line, y) => line.map((i, x) => {
          const r = a.rows[i]
          const selected = i === row.i
          return <button key={i} ref={el => { entries.current[i] = el }} aria-label={label(r)} title={label(r)}
            aria-pressed={selected} tabIndex={selected ? 0 : -1}
            className={state(r) + (i === other?.i ? ' contrast' : '')}
            onClick={() => pick(i)} onKeyDown={e => navigate(e, y, x)}>
            {!mini && <span>{compact ? i + 1 : bits(r, a.names)}</span>}
            {!compact && <small>{description(r, zh)}</small>}
            {mini && (selected ? '●' : i === other?.i ? '○' : '')}
          </button>
        }))}
      </div>
    </div>
    <div className="world-caption">
      <span>{mini ? t('Arrow keys to move', '方向键移动') : compact ? t('Table row numbers', '对应真值表行号') : t('T = true · F = false', 'T 为真 · F 为假')}</span>
      <span>{yBits ? t('Adjacent cells differ by one value', '上下或左右相邻仅差一个真值') : t('Select a world', '选择赋值')}</span>
    </div>
    <div className="world-comparison">
      <div className="world-line"><b>#{row.i + 1}</b><strong className={state(row)}>{description(row, zh)}</strong>
        <span title={label(row)}>{bits(row, a.names)}</span></div>
      {other ? <>
        <p>{row.holds ? t('Keep every premise true and change the conclusion by flipping', '保持所有前提为真，翻转以下命题即可改变结论') :
          t('To satisfy every premise, flip', '翻转以下命题可使所有前提为真')}
          {' '}{changed.map(name => <b key={name} title={arg.labels[name] || name}>{name}</b>)}</p>
        <button className="jump-world" onClick={() => pick(other.i)}><Icon name="arrow" size={16} />
          <span>{!row.holds ? t('Satisfy all premises', '让前提全部成立') :
            other.counter ? t('Nearest counterexample', '最近的反例') : t('Make the conclusion true', '让结论成立')} · #{other.i + 1}</span>
          <small>{changed.length + t(' change' + (changed.length === 1 ? '' : 's'), ' 处变化')}</small>
        </button>
      </> : <p>{a.inconsistent ? t('No assignment satisfies all the premises. Use the premise lab to locate the conflict.', '没有赋值能让所有前提同时成立。打开前提实验室定位冲突。') :
        a.valid ? t('Every world satisfying the premises has a true conclusion.', '在所有前提都成立的世界里，结论都为真。') :
          t('Every world satisfying the premises has a false conclusion.', '在所有前提都成立的世界里，结论都为假。')}</p>}
    </div>
  </section>
}

export function Assumptions({ a, arg, zh, propose }: Pick<Shared, 'a' | 'arg' | 'zh'> & { propose: (arg: Argument) => void }) {
  const t = (en: string, cn: string) => zh ? cn : en
  const options = React.useMemo(() => {
    const converse = withConverse(a)
    const suggestions = hypotheses(a)
    return [
      ...(converse ? [{ formula: converse, kept: a.supports.length, converse: true }] : []),
      ...suggestions.map(s => ({ ...s, converse: false }))
    ]
  }, [a])
  if (!options.length) return null
  return <div className="assumption">
    <h3>{t('What would close the gap?', '什么假设可以补足推理？')}</h3>
    <p>{t('Each option removes every counterexample while preserving some models. You still need independent evidence for it.', '每条建议都能排除所有反例，并保留至少一个模型。假设本身仍然需要独立证据。')}</p>
    {options.slice(0, 4).map(option => <button className="secondary hypothesis" key={option.formula}
      onClick={() => propose({ ...arg, premises: [...arg.premises, { formula: option.formula, text: '', assumption: true }] })}>
      <span>{option.converse ? t('Try the converse', '尝试逆命题') : t('Try assuming', '尝试加入假设')}</span>
      <MathText value={option.formula} /><small>{option.kept + ' / ' + a.models.length + t(' remain', ' 保留')}</small><Icon name="arrow" size={16} />
    </button>)}
    {options.length > 4 && <p className="micro">{t('Showing 4 of ', '仅显示前 4 条，共 ') + options.length + t(' options.', ' 条。')}</p>}
  </div>
}

function selectionName(indices: number[], zh: boolean) {
  return indices.length ? indices.map(i => String(i + 1).padStart(2, '0')).join(' + ') : zh ? '无需前提' : 'No premises'
}

export function PremiseLab({ a, arg, row, zh, apply, close, propose }: Shared & {
  apply: (arg: Argument, row: number) => void, close: () => void, propose: (arg: Argument) => void
}) {
  const [mask, setMask] = React.useState(a.full)
  const t = (en: string, cn: string) => zh ? cn : en
  const now = a.subsets[mask]
  const selected = members(mask)
  const witness = a.rows.find(r => (r.mask & mask) === mask && !r.result)
  const keep = a.rows.find(r => (r.mask & mask) === mask)
  const preview = witness ?? keep ?? row
  const diff = mask !== a.full
  function commit() {
    const premises = selected.map(i => arg.premises[i])
    const names = variables([...selected.map(i => a.p[i]), a.c])
    const labels = Object.fromEntries(names.map(name => [name, arg.labels[name] ?? '']))
    const title = (arg.title.slice(0, 74) + t(' · Variant', ' · 变体'))
    apply({ ...arg, title, premises, labels }, worldIndex(names, preview.world))
  }
  return <>
    <div className="modal-body lab">
      <p>{t('Switch premises off to test the inference. Your original argument stays intact.', '逐条关闭前提，观察推理如何变化。原论证会保留。')}</p>
      <div className="lab-summary">
        <div><small>{t('Active premises', '启用前提')}</small><b>{selected.length} / {a.p.length}</b></div>
        <div><small>{t('All true', '前提全真')}</small><b>{now.models}</b></div>
        <div><small>{t('Counterexamples', '反例')}</small><b>{now.counters}</b></div>
      </div>
      <div className="lab-list">
        {a.p.map((p, i) => {
          const flag = 1 << i, active = !!(mask & flag), other = a.subsets[mask ^ flag]
          return <button className="premise-choice" key={i} aria-pressed={active} onClick={() => setMask(mask ^ flag)}>
            <span className="check-box">{active && <Icon name="check" size={15} />}</span>
            <span className="number">{String(i + 1).padStart(2, '0')}</span>
            <span><MathText value={format(p)} />
              {arg.premises[i].assumption && <span className="assumption-label">{t('Assumption', '假设')}</span>}
              <small>{arg.premises[i].text || describe(p, arg.labels, zh)}</small>
            </span>
            <small className="effect">{active ? t('Off', '关闭后') : t('On', '开启后')} → {
              other.relation === 'inconsistent' ? t('Conflict', '前提矛盾') :
                other.relation === 'entailed' ? t('Follows', '必然为真') :
                  other.relation === 'refuted' ? t('Ruled out', '必然为假') :
                    other.counters + t(other.counters === 1 ? ' counterexample' : ' counterexamples', ' 个反例')
            }</small>
          </button>
        })}
      </div>
      <div className="lab-result" role="status">
        <div><MathText value={'∴ ' + format(a.c)} /><b className={now.relation === 'entailed' ? 'true' : now.relation === 'inconsistent' ? 'amber' : 'false'}>{relationLabel(now.relation, zh)}</b></div>
        <p>{!keep ? t('No model satisfies this selection. Apparent validity is vacuous.', '当前组合没有模型，因此形式上空真有效。') :
          witness ? t('Counterexample', '反例') + ' · ' + (a.names.map(k => k + ' = ' + (witness.world[k] ? 'T' : 'F')).join('   ') || '∅') :
            t('Every satisfying world has a true conclusion.', '每个满足当前前提的世界中，结论都为真。')}</p>
      </div>
      <p className="micro">{t('Counts use all ' + a.rows.length + ' original assignments for comparison. A new variant omits unused variables.', '为方便比较，始终按原始的 ' + a.rows.length + ' 种赋值统计。保存变体时会去掉未使用的命题。')}</p>
      {a.cores.length > 0 && <div className="subsets">
        <h3>{a.inconsistent ? t('Minimal conflicts', '最小冲突组') : t('Minimal sufficient sets', '不可再删的充分前提组')}</h3>
        <p>{t('Select a group to isolate it. Every premise in that group is necessary within the group.', '点击一组，仅保留该组前提。在这一组内，再删去任一前提，原有结果就会改变。')}</p>
        <div>{a.cores.map(set => <button key={maskOf(set)} aria-pressed={mask === maskOf(set)} onClick={() => setMask(maskOf(set))}>{selectionName(set, zh)}</button>)}</div>
      </div>}
      {a.repairs.length > 0 && <div className="subsets">
        <h3>{t('Restore consistency', '恢复一致性')}</h3>
        <p>{t('Each option removes a minimal group of premises. The conclusion may still fail.', '每个选项都移除一组不能再缩小的前提，使其他前提相容。结论仍可能不成立。')}</p>
        <div>{a.repairs.map(set => <button key={maskOf(set)} aria-pressed={mask === (a.full ^ maskOf(set))}
          onClick={() => setMask(a.full ^ maskOf(set))}>{t('Remove ', '移除 ')}{selectionName(set, zh)}</button>)}</div>
      </div>}
      {!diff && a.relation === 'open' && a.p.length < MAX_PREMISES && <Assumptions {...{ a, arg, zh, propose }} />}
      {!diff && a.relation === 'refuted' && <p className="note">{t('The premises imply the negation of the conclusion. Adding assumptions can only rule out more worlds. Revise a premise first.', '现有前提已经推出结论的否定。再加入假设只会排除更多可能世界，请先调整前提。')}</p>}
    </div>
    <div className="modal-foot">
      <button className="link reset-lab" onClick={() => setMask(a.full)} disabled={!diff}><Icon name="reset" size={15} />{t('Reset', '重置')}</button>
      <button className="secondary" onClick={close}>{t('Close', '关闭')}</button>
      <button className="primary" disabled={!mask || !diff} onClick={commit}>{t('Open as variant', '打开为变体')}<Icon name="arrow" size={16} /></button>
    </div>
  </>
}

// The masthead is a live excerpt of the truth table. Use numbered columns
// for long expressions so the full statement remains available on the map.
export function WorldSummary({ a, row, zh, open }: Pick<Shared, 'a' | 'row' | 'zh'> & { open: () => void }) {
  const columns = [...a.p, a.c].map(x => format(x))
  const simple = columns.join('').length <= 18 && columns.length <= 4
  const values = [...row.truth, row.result]
  const jump = zh ? '查看可能世界' : 'Explore worlds'
  const status = description(row, zh)
  return <button className="world-summary" title={jump} onClick={open}
    aria-label={jump + ' · #' + (row.i + 1) + ' · ' + status}>
    <span className="world-index">
      <span>#{row.i + 1} / {a.rows.length}</span>
      <span className={row.counter ? 'false' : ''}>{status} <Icon name="arrow" size={14} /></span>
    </span>
    <span className="world-strip" aria-hidden="true">
      {columns.map((formula, i) => <span key={i} title={formula}>
        {simple ? <MathText value={formula} /> :
          <span className="math">{i < a.p.length ? <i>A<sub>{i + 1}</sub></i> : 'φ'}</span>}
        <span className={String(values[i])}>{values[i] ? 'T' : 'F'}</span>
      </span>)}
    </span>
  </button>
}
