import * as React from 'react'
import { render } from 'react-dom'
import { check, sequent, nearest, worldIndex, type Argument } from './logic'
import { examples, example, blank } from './language'
import { Logo, Icon, MathText } from './visuals'
import { ArgumentMap, TruthTable } from './map'
import { AnalysisPanel, Evidence, Status, patternName } from './analysis'
import { Editor } from './editor'
import { Calculation, PremiseLab, WorldSummary, Worlds } from './explore'
import { readCases, writeCases, rawCases, clearCases, CorruptCasesError, report, download, csv, serializeCase, parseCase, MAX_CASE_BYTES, type RecordEntry } from './storage'

type View = 'map' | 'worlds' | 'table'
type Dialog = 'examples' | 'saved' | 'guide' | 'edit' | 'new' | 'evidence' | 'copy' | 'lab' | 'trace'
type StorageIssue = '' | 'unavailable' | 'corrupt'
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
    <p>{t('Click a node to edit it. Drag a node or focus it and use the arrow keys. Hold Shift for finer steps. Select a row in the truth table to set all values at once. The fit control restores the original layout.', '点击节点进入编辑，拖动节点调整位置，也可以聚焦节点后用方向键移动，按住 Shift 可微调。在真值表中选中一行即可同步所有真值。点击适应视图按钮恢复布局。')}</p>
    <div className="ops">
      {['¬', '∧', '∨', '→', '↔'].map((op, i) => <div key={op}><b>{op}</b><span>{(zh ? ['否定', '合取', '包含性析取', '实质蕴涵', '双条件'] : ['Negation', 'Conjunction', 'Inclusive or', 'Implication', 'Equivalence'])[i]}</span><code>{['!   ~   NOT', '&   AND', '|   OR', '->   IMPLIES', '<->   IFF'][i]}</code></div>)}
    </div>
    <p>{t('Precedence is highest at the top. Implication groups to the right. Use parentheses to group equivalences. Identifiers are case-insensitive Latin letters followed by letters, digits or underscores. TRUE and FALSE are constants.', '上表从高到低排列优先级。蕴涵向右结合。双条件连用时请加括号。命题名以英文字母开头，可含字母、数字和下划线，不区分大小写。TRUE 和 FALSE 是常量。')}</p>
    <h3>{t('Check a translation', '核对文本转换')}</h3>
    <p>{t('Choose New argument → From text → Try a wording change. Check the highlighted pair before using the formulas. Link statements only if they must share a truth value, or choose a negation if they must always have opposite values. The review also lets you link other statements manually.', '选择「新建论证 → 从文本转换 → 试试一字之差」，核对相似句子。始终同真同假才选同一命题，始终一真一假才选否定。其余情况保留独立命题。也可手动对应其他句子。')}</p>
    <h3>{t('Explore the argument', '探索论证')}</h3>
    <p>{t('Worlds arranges assignments in Gray code order. Neighbors differ by one value. The outlined alternative uses the fewest flips to reverse the conclusion while keeping the premises true. If a premise fails, the alternative instead satisfies all premises.', '可能世界按格雷码排列，相邻格仅差一个真值。虚线框表示保持前提全真、翻转结论需要改动最少的赋值。如果当前有前提为假，虚线框会定位最近的前提全真赋值。')}</p>
    <p>{t('Premise lab tests any subset. A minimal set loses its property when you remove any one member. Suggested hypotheses are conditional experiments. Check their factual basis yourself.', '前提实验室可以测试任意组合。最小组中的每个成员都不可删除。建议添加的假设仅用于推演，需另行核实。')}</p>
    <div className="keys">{[['1 / 2 / 3', t('Map, worlds, table', '论证图、可能世界、真值表')], ['N / E / L', t('New, edit, premise lab', '新建、编辑、前提实验室')], ['⌘ / Ctrl + Z', t('Undo, add Shift to redo', '撤销，加 Shift 重做')]].map(([k, v]) => <div key={k}><kbd>{k}</kbd>{v}</div>)}</div>
    <h3>{t('Is it still the same ship?', '它还是原来那艘船吗？')}</h3>
    <p>{t('Open The ship of Theseus in Examples and press L. Leave the two observations on. Switch off assumption 4, then try switching off only 3. Which criterion for identity would you defend? Turn both off to see what the observations alone establish.', '选择「示例 → 忒修斯之船」，打开前提实验室。保留前两条观察，先只关闭假设 4，再只关闭假设 3。你愿意为哪种同一性标准辩护？再把两条假设都关闭，看看仅靠观察能得出什么。')}</p>
    <h3>{t('What APORIA verifies', '验证范围')}</h3>
    <p>{t('One conclusion, 1–6 premises and up to 10 propositions. A marked assumption counts as a premise. No models of the premises means vacuous validity. Text drafts use a few English and Chinese patterns. Check the formulas and facts yourself.', '支持一个结论、1–6 个前提和最多 10 个命题。标记为假设的陈述同样计入前提。如果前提没有模型，论证空真有效。文本转换使用有限的中英文规则，请自行核对公式和事实。')}</p>
    <p>{t('The playground runs locally. Bookmarks and the language preference use this browser’s storage. JSON files reopen with editable formulas and the selected world. Export analysis creates a Markdown report.', '所有计算都在本地进行。浏览器保存收藏和语言偏好。JSON 文件可恢复公式和当前赋值，导出分析会生成 Markdown 报告。')}</p>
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
  const [zh, setZh] = React.useState(() => {
    try { return localStorage.getItem('aporia:language') === 'zh' } catch { return false }
  })
  const [current, setCurrent] = React.useState(() => initial(zh))
  const [past, setPast] = React.useState<RecordEntry[]>([])
  const [future, setFuture] = React.useState<RecordEntry[]>([])
  const upload = React.useRef<HTMLInputElement>(null)
  const { arg, row: index, source, id } = current
  const a = React.useMemo(() => check(arg), [arg])
  const row = a.rows[index] ?? a.rows[0]
  const [view, setView] = React.useState<View>('map')
  const [modal, open] = React.useState<Dialog | null>(null)
  const [field, focus] = React.useState(0)
  const [proposal, suggest] = React.useState<Argument | null>(null)
  const [full, expand] = React.useState(false)
  const [highlight, light] = React.useState('')
  const [toast, notify] = React.useState('')
  const [saved, save] = React.useState<RecordEntry[]>([])
  const [remove, confirm] = React.useState('')
  const [storageIssue, storageProblem] = React.useState<StorageIssue>('')
  const [version, revise] = React.useState(0)
  const t = (en: string, cn: string) => zh ? cn : en
  const pick = (i: number) => setCurrent(old => ({ ...old, row: i }))
  function edit(i: number) { focus(i); open('edit') }
  function close() { open(null); confirm(''); suggest(null) }
  function replace(next: RecordEntry) {
    setCurrent(next.source < 0 ? next : { ...next, arg: example(next.source, zh) }); setView('map'); close(); expand(false); light('')
    revise(v => v + 1)
  }
  // History covers structural changes. Exploring truth assignments does not
  // consume undo slots, but the active world travels with each snapshot.
  function load(next: RecordEntry) {
    setPast(items => [...items.slice(-31), current])
    setFuture([])
    replace(next)
  }
  function undo() {
    if (!past.length) return
    setPast(past.slice(0, -1))
    setFuture([...future, current])
    replace(past[past.length - 1])
  }
  function redo() {
    if (!future.length) return
    setFuture(future.slice(0, -1))
    setPast([...past, current])
    replace(future[future.length - 1])
  }
  function propose(candidate: Argument) {
    suggest(candidate)
    edit(arg.premises.length)
  }
  async function importCase(file?: File) {
    if (!file) return
    try {
      if (file.size > MAX_CASE_BYTES) throw Error()
      const incoming = parseCase(await file.text())
      load(incoming)
      notify(t('Case opened. Save to bookmark it.', '已打开论证，点击书签即可收藏。'))
    } catch {
      notify(t('Cannot open this case. Use a valid APORIA JSON file up to 96 KiB.', '无法读取。请使用不超过 96 KiB 的 APORIA JSON 文件。'))
    }
  }
  function storageMessage() {
    return t('Browser storage unavailable. Save JSON to keep an editable copy.', '浏览器存储不可用，请保存 JSON 以保留可编辑副本。')
  }
  function corruptMessage() {
    return t('Saved arguments could not be read. Download the stored data to keep a copy, or clear it to start again.',
      '收藏的数据无法读取。可以先下载原始数据留底，再清空后重新开始。')
  }
  function refresh(): { cases: RecordEntry[], issue: '' } | { cases: null, issue: 'unavailable' | 'corrupt' } {
    try { const all = readCases(); save(all); storageProblem(''); return { cases: all, issue: '' } }
    catch (error) {
      const issue = error instanceof CorruptCasesError ? 'corrupt' : 'unavailable'
      storageProblem(issue)
      return { cases: null, issue }
    }
  }
  function persist(entries: RecordEntry[]) {
    try { writeCases(entries); save(entries); return true }
    catch { notify(storageMessage()); return false }
  }
  function bookmark() {
    const { cases: all, issue } = refresh()
    if (!all) return notify(issue === 'corrupt' ? corruptMessage() : storageMessage())
    const entry = { ...current, id: id || Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8) }
    if (persist([entry, ...all.filter(e => e.id !== entry.id)])) {
      setCurrent(entry)
      notify(t('Saved in this browser', '已保存在此浏览器中'))
    }
  }
  function clearSaved() {
    try {
      clearCases(); confirm(''); storageProblem(''); save([])
      notify(t('Saved arguments cleared', '已清空收藏'))
    } catch { notify(storageMessage()) }
  }
  function downloadStored() {
    try { download(rawCases() || '[]', 'APORIA-saved-cases.json', 'application/json') }
    catch { notify(storageMessage()) }
  }
  function changeLanguage() {
    setZh(!zh)
    try { localStorage.setItem('aporia:language', !zh ? 'zh' : 'en') } catch { /* session only */ }
    if (source >= 0) setCurrent({ ...current, arg: example(source, !zh) })
  }
  function inspect() {
    const best = nearest(row, a.counters.length ? a.counters : a.models)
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
  React.useLayoutEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (modal || e.altKey || e.repeat || e.isComposing || e.defaultPrevented) return
      if (e.target instanceof HTMLElement && (e.target.isContentEditable || e.target.closest('input, textarea, select'))) return
      if (e.metaKey || e.ctrlKey) {
        if (e.key.toLowerCase() === 'z') {
          e.preventDefault()
          if (e.shiftKey) redo()
          else undo()
        }
        return
      }
      if (e.key === 'Escape') expand(false)
      if (e.key === '?') open('guide')
      if (e.key === '1') setView('map')
      if (e.key === '2') setView('worlds')
      if (e.key === '3') setView('table')
      if (e.key === 'e') edit(0)
      if (e.key === 'n') open('new')
      if (e.key === 'l') open('lab')
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [modal, past, future, current, zh])
  const dialogTitles = {
    lab: t('Premise lab', '前提实验室'), trace: t('Trace values', '逐步求值'),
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
        <div className="brand"><Logo /><span>APORIA</span><small>v0.3</small></div>
        <nav>
          <button className="active" aria-current="page" onClick={() => { setView('map'); close() }}><Icon name="network" size={17} />{t('Playground', '逻辑实验室')}</button>
          <button onClick={() => open('examples')}><Icon name="book" size={17} />{t('Examples', '示例')}</button>
          <button onClick={() => { refresh(); open('saved') }}><Icon name="saved" size={17} />{t('Saved', '收藏')}</button>
        </nav>
        <div className="actions">
          <button className="language" onClick={changeLanguage} title={t('Switch to Chinese', 'Switch to English')}><Icon name="globe" size={17} />{t('中文', 'EN')}</button>
          <button className="icon-btn" title={t('Help and syntax (?)', '使用指南与语法 (?)')} onClick={() => open('guide')}><Icon name="help" size={19} /></button>
          <span className="sep" />
          <button className="secondary new" aria-label={t('New argument', '新建论证')} onClick={() => open('new')}><Icon name="plus" size={18} /><span>{t('New argument', '新建论证')}</span></button>
        </div>
      </div>
    </header>
    <main className="wrap">
      <section className="hero">
        <div className="heading">
          <h1>{zh ? '逻辑' : 'Logic '}<em>{zh ? '实验室' : 'Playground'}</em></h1>
          <button className="case-name" onClick={() => open('examples')} title={arg.title}>
            <Icon name="book" size={16} /><span>{arg.title}</span><Icon name="down" size={14} />
          </button>
        </div>
        <WorldSummary {...{ a, row, zh }} open={() => setView('worlds')} />
      </section>
      <button className="small-verdict" onClick={inspect}>
        <Status {...{ a, zh }} /><span>{patternName(a, zh)}</span><Icon name="arrow" size={15} />
      </button>
      <div className="workspace">
        <section className={'panel graph' + (full ? ' fullscreen' : '')} aria-label={t('Argument workspace', '论证工作区')}>
          <div className="panel-bar">
            <div className="views">
              <button aria-pressed={view === 'map'} onClick={() => setView('map')}><Icon name="network" size={18} />{t('Argument map', '论证图')}</button>
              <button aria-pressed={view === 'worlds'} onClick={() => setView('worlds')}><Icon name="playground" size={17} />{t('Worlds', '可能世界')}</button>
              <button aria-pressed={view === 'table'} onClick={() => setView('table')}><Icon name="table" size={18} />{t('Truth table', '真值表')}</button>
            </div>
            <div className="graph-tools">
              <button className="edit" title={t('Edit argument', '编辑论证')} onClick={() => edit(0)}><Icon name="edit" size={15} /><span>{t('Edit argument', '编辑论证')}</span></button>
              <button className={'icon-btn' + (bookmarked ? ' filled' : '')} title={id ? t('Update saved argument', '更新收藏') : t('Save argument', '收藏论证')} onClick={bookmark}><Icon name="saved" fill={bookmarked} size={18} /></button>
              {view !== 'map' && full && <button className="icon-btn" title={t('Exit full screen', '退出全屏')} onClick={() => expand(false)}><Icon name="shrink" /></button>}
            </div>
          </div>
          <ArgumentMap key={version} hidden={view !== 'map'} {...{ a, arg, row, zh, edit, full, highlight }} expand={() => expand(!full)} inspect={() => open('trace')} />
          {view === 'worlds' && <Worlds {...{ a, arg, row, zh, pick }} inspect={() => open('trace')} />}
          {view === 'table' && <TruthTable {...{ a, row, zh, pick }} csv={() => download(csv(a), 'APORIA-table.csv', 'text/csv')} />}
          <div className="notation">
            <span className="formal-mark" aria-hidden="true">⊢</span>
            <MathText value={sequent(a)} highlight={highlight} />
            <button className="icon-btn" title={t('Copy formula', '复制公式')} onClick={copy}><Icon name="copy" size={17} /></button>
            <button className="lab-button" onClick={() => open('lab')} title={t('Test premise subsets (L)', '测试前提组合 (L)')}><Icon name="sliders" size={16} />{t('Premise lab', '前提实验室')}</button>
          </div>
        </section>
        <AnalysisPanel {...{ a, arg, row, zh, pick, inspect, light }} worlds={() => setView('worlds')} />
      </div>
      <footer>
        <div className="history">
          <button className="icon-btn" title={t('Undo', '撤销')} disabled={!past.length} onClick={undo}><Icon name="undo" size={16} /></button>
          <button className="icon-btn" title={t('Redo', '重做')} disabled={!future.length} onClick={redo}><Icon name="redo" size={16} /></button>
        </div>
        <span className="sep" />
        <span className="checked">{zh ? '已检验 ' + a.rows.length + ' 种赋值' : a.rows.length + (a.rows.length === 1 ? ' world' : ' worlds') + ' checked'}</span>
        <input type="file" ref={upload} accept=".json,application/json" hidden aria-label={t('Import argument', '导入论证')} onChange={e => {
          const file = e.target.files?.[0]
          e.target.value = ''
          void importCase(file)
        }} />
        <button className="import" onClick={() => upload.current?.click()}><Icon name="upload" size={15} />{t('Open JSON', '打开 JSON')}</button>
        <button onClick={() => download(serializeCase(arg, row), 'APORIA-case.json', 'application/json')}><Icon name="download" size={15} />{t('Save JSON', '保存 JSON')}</button>
        <span className="sep" />
        <button className="export" onClick={() => download(report(arg, a, row, zh))}><Icon name="text" size={16} />{t('Export analysis', '导出分析')}</button>
      </footer>
    </main>
    {modal && <Modal key={modal} title={dialogTitles[modal]} close={close} wide={modal === 'new' || modal === 'edit' || modal === 'lab' || modal === 'trace'}>
      {modal === 'guide' && <Guide zh={zh} />}
      {modal === 'trace' && <div className="modal-body">
        <p>{t('Selected world', '当前赋值')} #{row.i + 1} · {t('Read each formula from its atoms to its final value.', '从命题字母开始，逐层求出公式的真值。')}</p>
        <Calculation {...{ a, arg, row, zh }} />
      </div>}
      {modal === 'lab' && <PremiseLab {...{ a, arg, row, zh, close, propose }} apply={(variant, i) => load({ id: '', arg: variant, source: -1, row: i })} />}
      {modal === 'copy' && <div className="modal-body"><p>{t('Select and copy the formula below.', '请选中下方公式并复制。')}</p><input readOnly autoFocus onFocus={e => e.target.select()} value={sequent(a)} /></div>}
      {(modal === 'new' || modal === 'edit') && <Editor fresh={modal === 'new'} zh={zh} start={modal === 'new' ? blank() : (proposal || arg)} focus={modal === 'edit' ? field : 0} cancel={close} apply={updated => {
        const sameLogic = modal === 'edit' && sequent(check(updated)) === sequent(a)
        load({
          id: modal === 'new' || proposal ? '' : id, source: -1, arg: updated,
          row: sameLogic ? worldIndex(a.names, row.world) : freshRow(updated)
        })
      }} />}
      {modal === 'evidence' && <Evidence socrates={source === 0} {...{ arg, a, row, zh, pick }} propose={propose}
        table={() => { setView('table'); close() }}
        explore={() => { if (a.valid) open('lab'); else { setView('worlds'); close() } }} />}
      {(modal === 'examples' || library) && <div className="modal-body cases">
        {library && storageIssue && <div className="storage-issue" role="alert">
          <p>{storageIssue === 'corrupt' ? corruptMessage() : storageMessage()}</p>
          {storageIssue === 'corrupt' && <>
            <div className="storage-actions">
              <button type="button" className="secondary" onClick={downloadStored}>{t('Download stored data', '下载原始数据')}</button>
              <button type="button" className="secondary" onClick={() => confirm('__clear__')}>{t('Clear saved arguments', '清空收藏')}</button>
            </div>
            {remove === '__clear__' && <div className="delete-case">
              <span>{t('Clear all saved arguments? This cannot be undone.', '清空全部收藏？此操作不可撤销。')}</span>
              <button type="button" onClick={() => confirm('')}>{t('Cancel', '取消')}</button>
              <button type="button" className="false" onClick={clearSaved}>{t('Clear', '清空')}</button>
            </div>}
          </>}
        </div>}
        {library && !storageIssue && !saved.length && <div className="empty"><Icon name="saved" size={28} /><h3>{t('No saved arguments yet', '还没有收藏')}</h3><p>{t('Use the bookmark next to Edit argument to save the formulas and current truth values here.', '点击编辑论证旁边的书签，收藏公式和当前真值。')}</p></div>}
        {!(library && storageIssue) && (library ? saved : examples.map((_, i) => initial(zh, i))).map((entry, i) => {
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
                const { cases: all } = refresh()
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
