import * as React from 'react'
import { render } from 'react-dom'
import { check, sequent, type Argument } from './logic'
import { examples, example, blank } from './language'
import { Logo, Icon, Figure, MathText } from './visuals'
import { ArgumentMap, TruthTable } from './map'
import { AnalysisPanel, Evidence, Status, patternName } from './analysis'
import { Editor } from './editor'
import { readCases, writeCases, report, download, type RecordEntry } from './storage'

type View = 'map' | 'table'
type Dialog = 'examples' | 'saved' | 'guide' | 'edit' | 'new' | 'evidence' | 'copy'
function Modal({ title, close, children, wide }: { title: string, close: () => void, children: React.ReactNode, wide?: boolean }) {
  const ref = React.useRef<HTMLDialogElement>(null)
  React.useLayoutEffect(() => {
    const el = ref.current!
    const before = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    el.showModal()
    return () => { el.close(); document.body.style.overflow = before }
  }, [])
  return <dialog ref={ref} className={wide ? 'wide' : ''} aria-labelledby="dialog-title"
    onCancel={e => { e.preventDefault(); close() }} onClick={e => {
      if (e.target === e.currentTarget) {
        const box = e.currentTarget.getBoundingClientRect()
        if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) close()
      }
    }}>
    <div className="modal-head"><h2 id="dialog-title">{title}</h2><button title="Close / 关闭" onClick={close} className="icon-btn"><Icon name="close" size={21} /></button></div>
    {children}
  </dialog>
}
function Guide({ zh }: { zh: boolean }) {
  const t = (en: string, cn: string) => zh ? cn : en
  return <div className="modal-body guide">
    <h3>{t('Can the conclusion be false?', '结论可能为假吗？')}</h3>
    <p>{t('An argument fails if even one assignment makes every premise true and the conclusion false. A green premise only tells you about the selected assignment. The verdict covers every assignment.', '只要有一种赋值使前提全真、结论为假，推理就无效。绿色的前提只代表它在当前赋值下成立。有效性判断会检查所有赋值。')}</p>
    <p>{t('Try the Socrates example. Switch P to True, then find the counterexample. Edit the second premise to P and the conclusion to Q to see modus ponens.', '打开苏格拉底示例。把 P 切换为真，再寻找反例。把第二个前提改成 P、结论改成 Q，就能得到肯定前件式。')}</p>
    <h3>{t('How to edit', '编辑方法')}</h3>
    <p>{t('Click a node to edit it. Drag a node to move it. Select a row in the truth table to set all values at once. The fit control restores the original layout.', '点击节点进入编辑，拖动节点调整位置。在真值表中选中一行即可同步所有真值。点击适应视图按钮恢复布局。')}</p>
    <div className="ops">
      {['¬', '∧', '∨', '→', '↔'].map((op, i) => <div key={op}><b>{op}</b><span>{(zh ? ['否定', '合取', '包含性析取', '实质蕴涵', '双条件'] : ['Negation', 'Conjunction', 'Inclusive or', 'Implication', 'Equivalence'])[i]}</span><code>{['!   ~   NOT', '&   AND', '|   OR', '->   IMPLIES', '<->   IFF'][i]}</code></div>)}
    </div>
    <p>{t('Precedence is highest at the top. Implication groups to the right. Use parentheses to group equivalences. Identifiers are case-insensitive Latin letters followed by letters, digits or underscores. TRUE and FALSE are constants.', '上表从高到低排列优先级。蕴涵向右结合。双条件连用时请加括号。命题名以英文字母开头，可含字母、数字和下划线，不区分大小写。TRUE 和 FALSE 是常量。')}</p>
    <h3>{t('What APORIA verifies', '验证范围')}</h3>
    <p>{t('One conclusion, 1–6 premises and up to 10 propositions. A marked assumption counts as a premise. No models of the premises means vacuous validity. Text drafts use a few English and Chinese patterns. Check the formulas and facts yourself.', '支持一个结论、1–6 个前提和最多 10 个命题。标记为假设的陈述同样计入前提。如果前提没有模型，论证空真有效。文本转换使用有限的中英文规则，请自行核对公式和事实。')}</p>
    <p>{t('The playground runs locally. Only bookmarked arguments are stored, in this browser. Export a Markdown report to keep a separate copy.', '所有计算都在本地进行。只有主动收藏的论证才保存在当前浏览器中。可导出 Markdown 报告进行备份。')}</p>
  </div>
}
function freshRow(arg: Argument) {
  const a = check(arg)
  return (a.counters[0] || a.models[0] || a.rows[0]).i
}
function initial(zh: boolean, index = 0): RecordEntry {
  const arg = example(index, zh)
  return { id: '', arg, source: index, row: freshRow(arg) }
}
function App() {
  const [zh, setZh] = React.useState(false)
  const [current, setCurrent] = React.useState(() => initial(false))
  const { arg, row: index, source, id } = current
  const a = React.useMemo(() => check(arg), [arg])
  const row = a.rows[index] ?? a.rows[0]
  const [view, setView] = React.useState<View>('map')
  const [modal, open] = React.useState<Dialog | null>(null)
  const [field, focus] = React.useState(0)
  const [proposal, suggest] = React.useState<Argument | null>(null)
  const [full, expand] = React.useState(false)
  const [toast, notify] = React.useState('')
  const [saved, save] = React.useState<RecordEntry[]>([])
  const [remove, confirm] = React.useState('')
  const [storageFailed, failure] = React.useState(false)
  const [version, revise] = React.useState(0)
  const t = (en: string, cn: string) => zh ? cn : en
  const pick = (i: number) => setCurrent(old => ({ ...old, row: i }))
  function edit(i: number) { focus(i); open('edit') }
  function close() { open(null); confirm(''); suggest(null) }
  function load(next: RecordEntry) {
    setCurrent(next); setView('map'); close(); expand(false)
    revise(v => v + 1)
  }
  function storageMessage() {
    return t('Browser storage unavailable. Export the analysis to keep a copy.', '浏览器存储不可用，请导出分析报告以保留副本。')
  }
  function refresh() {
    try { const all = readCases(); save(all); failure(false); return all }
    catch { failure(true); return null }
  }
  function persist(entries: RecordEntry[]) {
    try { writeCases(entries); save(entries); return true }
    catch { notify(storageMessage()); return false }
  }
  function bookmark() {
    const all = refresh()
    if (!all) return notify(storageMessage())
    const entry = { ...current, id: id || Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8) }
    if (persist([entry, ...all.filter(e => e.id !== entry.id)])) {
      setCurrent(entry)
      notify(t('Saved in this browser', '已保存在此浏览器中'))
    }
  }
  function changeLanguage() {
    setZh(!zh)
    if (source >= 0) setCurrent({ ...current, arg: example(source, !zh) })
  }
  function inspect() {
    const best = a.counters[0] ?? a.models[0]
    if (best && !(a.valid ? row.holds : row.counter)) pick(best.i)
    open('evidence')
  }
  async function copy() {
    try {
      if (!navigator.clipboard) throw Error()
      await navigator.clipboard.writeText(sequent(a))
      notify(t('Formula copied', '已复制公式'))
    } catch { open('copy') }
  }
  React.useEffect(() => { document.documentElement.lang = zh ? 'zh-CN' : 'en' }, [zh])
  React.useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => notify(''), 2700)
    return () => clearTimeout(timer)
  }, [toast])
  React.useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (modal || e.metaKey || e.altKey || e.ctrlKey) return
      if (e.key === 'Escape') expand(false)
      if (e.key === '?') open('guide')
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [modal])
  const dialogTitles = {
    examples: t('Example arguments', '论证示例'), saved: t('Saved arguments', '收藏的论证'),
    new: t('New argument', '新建论证'), edit: t('Edit argument', '编辑论证'),
    guide: t('Playground guide', '使用指南'), copy: t('Copy formula', '复制公式'),
    evidence: a.inconsistent ? t('Conflicting premises', '冲突前提') : a.valid ? t('Validity proof', '有效性证明') : t('Counterexample', '反例')
  }
  const library = modal === 'saved'
  const bookmarked = saved.some(e => e.id === id && e.row === row.i &&
    (e.arg === arg || (source >= 0 && e.source === source)))
  return <>
    <header className="topbar">
      <div className="wrap top-inner">
        <div className="brand"><Logo /><span>APORIA</span></div>
        <nav>
          <button className="active" aria-current="page" onClick={() => { setView('map'); close() }}><Icon name="network" size={17} />{t('Playground', '逻辑实验室')}</button>
          <button onClick={() => open('examples')}><Icon name="book" size={17} />{t('Examples', '示例')}</button>
          <button onClick={() => { refresh(); open('saved') }}><Icon name="saved" size={17} />{t('Saved', '收藏')}</button>
        </nav>
        <div className="actions">
          <button className="language" onClick={changeLanguage} title={t('Switch to Chinese', 'Switch to English')}><Icon name="globe" size={17} />{t('中文', 'EN')}</button>
          <button className="icon-btn" title={t('Help and syntax (?)', '使用指南与语法 (?)')} onClick={() => open('guide')}><Icon name="help" size={19} /></button>
          <span className="sep" />
          <button className="secondary new" onClick={() => open('new')}><Icon name="plus" size={18} /><span>{t('New argument', '新建论证')}</span></button>
        </div>
      </div>
    </header>
    <main className="wrap">
      <section className="hero">
        <Figure />
        <div className="heading">
          <h1>{zh ? '逻辑' : 'Logic '}<em>{zh ? '实验室' : 'Playground'}</em></h1>
          <p>{t('Think clearly. Question everything.', '清晰思考，质疑一切。')}</p>
        </div>
      </section>
      <div className="workspace">
        <section className={'panel graph' + (full ? ' fullscreen' : '')} aria-label={t('Argument workspace', '论证工作区')}>
          <div className="panel-bar">
            <div className="views">
              <button aria-pressed={view === 'map'} onClick={() => setView('map')}><Icon name="network" size={18} />{t('Argument map', '论证图')}</button>
              <button aria-pressed={view === 'table'} onClick={() => setView('table')}><Icon name="table" size={18} />{t('Truth table', '真值表')}</button>
            </div>
            <div className="graph-tools">
              <button className="edit" title={t('Edit argument', '编辑论证')} onClick={() => edit(0)}><Icon name="edit" size={15} /><span>{t('Edit argument', '编辑论证')}</span></button>
              <button className={'icon-btn' + (bookmarked ? ' filled' : '')} title={id ? t('Update saved argument', '更新收藏') : t('Save argument', '收藏论证')} onClick={bookmark}><Icon name="saved" fill={bookmarked} size={18} /></button>
              {view === 'table' && full && <button className="icon-btn" title={t('Exit full screen', '退出全屏')} onClick={() => expand(false)}><Icon name="shrink" /></button>}
            </div>
          </div>
          <ArgumentMap key={version} hidden={view !== 'map'} {...{ a, arg, row, zh, edit, full }} expand={() => expand(!full)} />
          {view === 'table' && <TruthTable {...{ a, row, zh, pick }} />}
          <div className="notation">
            <div className="eyebrow">{t('Formal notation', '形式表达')}</div>
            <MathText value={sequent(a)} />
            <button className="icon-btn" title={t('Copy formula', '复制公式')} onClick={copy}><Icon name="copy" size={17} /></button>
          </div>
        </section>
        <AnalysisPanel {...{ a, arg, row, zh, pick, inspect }} />
      </div>
      <footer>
        <button className="case-name" onClick={() => open('examples')}><Icon name="book" size={16} /><span>{arg.title}</span><Icon name="down" size={14} /></button>
        <span className="sep" />
        <span className="checked">{zh ? '已检验 ' + a.rows.length + ' 种赋值' : a.rows.length + (a.rows.length === 1 ? ' world' : ' worlds') + ' checked'}</span>
        <button className="export" onClick={() => download(report(arg, a, row, zh))}><Icon name="download" size={16} />{t('Export analysis', '导出分析')}</button>
      </footer>
    </main>
    {modal && <Modal key={modal} title={dialogTitles[modal]} close={close} wide={modal === 'new' || modal === 'edit'}>
      {modal === 'guide' && <Guide zh={zh} />}
      {modal === 'copy' && <div className="modal-body"><p>{t('Select and copy the formula below.', '请选中下方公式并复制。')}</p><input readOnly autoFocus onFocus={e => e.target.select()} value={sequent(a)} /></div>}
      {(modal === 'new' || modal === 'edit') && <Editor fresh={modal === 'new'} zh={zh} start={modal === 'new' ? blank() : (proposal || arg)} focus={modal === 'edit' ? field : 0} cancel={close} apply={updated => {
        load({ id: modal === 'new' ? '' : id, source: -1, arg: updated, row: freshRow(updated) })
      }} />}
      {modal === 'evidence' && <Evidence socrates={source === 0} {...{ arg, a, row, zh, pick }} propose={candidate => { suggest(candidate); edit(arg.premises.length) }} table={() => { setView('table'); close() }} />}
      {(modal === 'examples' || library) && <div className="modal-body cases">
        {library && storageFailed && <p role="alert">{storageMessage()}</p>}
        {library && !storageFailed && !saved.length && <div className="empty"><Icon name="saved" size={28} /><h3>{t('No saved arguments yet', '还没有收藏')}</h3><p>{t('Use the bookmark next to Edit argument to save the formulas and current truth values here.', '点击编辑论证旁边的书签，收藏公式和当前真值。')}</p></div>}
        {(library ? saved : examples.map((_, i) => initial(zh, i))).map((entry, i) => {
          const result = check(entry.arg)
          return <div key={entry.id || i} className="case">
            <button onClick={() => load(entry)}>
              <span className="case-number">{String(i + 1).padStart(2, '0')}</span>
              <div><strong>{entry.arg.title}</strong><div className="snippet"><MathText value={sequent(result)} /><small>{patternName(result, zh)}</small></div></div>
              <Status a={result} zh={zh} />
            </button>
            {library && <button className="icon-btn" title={t('Delete saved copy', '删除收藏')} onClick={() => confirm(entry.id)}><Icon name="trash" size={17} /></button>}
            {library && remove === entry.id && <div className="delete-case">
              <span>{t('Delete this saved copy?', '删除这条收藏？')}</span><button onClick={() => confirm('')}>{t('Cancel', '取消')}</button>
              <button className="false" onClick={() => {
                const all = refresh()
                if (all && persist(all.filter(x => x.id !== remove))) { if (id === remove) setCurrent({ ...current, id: '' }); confirm('') }
              }}>{t('Delete', '删除')}</button>
            </div>}
          </div>
        })}
      </div>}
    </Modal>}
    {toast && <div role="status" className="toast">{toast}</div>}
  </>
}
render(<App />, document.getElementById('root')!)
