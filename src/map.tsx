import * as React from 'react'
import type { Argument, Analysis, Row } from './logic'
import { format } from './logic'
import { describe } from './language'
import { Icon, MathText } from './visuals'

type Point = { x: number, y: number }
type Props = {
  arg: Argument, a: Analysis, row: Row, zh: boolean,
  highlight: string, edit: (index: number) => void, full: boolean, expand: () => void, hidden: boolean, inspect: () => void
}
function useSize(ref: React.RefObject<HTMLDivElement | null>) {
  const [size, set] = React.useState({ width: 800, height: 460 })
  React.useLayoutEffect(() => {
    const el = ref.current!
    const update = () => {
      const width = el.clientWidth, height = el.clientHeight
      if (width && height) set(old => old.width === width && old.height === height ? old : { width, height })
    }
    if (typeof ResizeObserver === 'undefined') {
      update()
      window.addEventListener('resize', update)
      return () => window.removeEventListener('resize', update)
    }
    const ro = new ResizeObserver(update)
    ro.observe(el); update()
    return () => ro.disconnect()
  }, [ref])
  return size
}
type Drag = { id: number, index: number, start: Point, origin: Point, moving: boolean }
const zero = { x: 0, y: 0 }
export function ArgumentMap({ arg, a, row, zh, edit, full, expand, hidden, inspect, highlight }: Props) {
  const ref = React.useRef<HTMLDivElement>(null)
  const { width: w, height: measured } = useSize(ref)
  const drag = React.useRef<Drag | null>(null)
  const [positions, setPositions] = React.useState<Record<number, Point>>({})
  const [pan, setPan] = React.useState(zero)
  const [zoom, setZoom] = React.useState(1)
  const [moving, setMoving] = React.useState(false)
  const n = a.p.length, small = w < 550
  const columns = Math.min(n, small ? 2 : 3)
  const rows = Math.ceil(n / columns)
  const step = Math.min(columns === 3 ? 294 : 366, w / (columns + (small ? .08 : .32)))
  const boxWidth = Math.round(Math.min(columns === 1 ? 286 : 282, step * (small ? .936 : columns === 3 ? .925 : .847)))
  const nodeHeight = boxWidth < 238 ? 148 : 132
  const minHeight = (nodeHeight === 148 ? 454 : 416) + (rows - 1) * (nodeHeight + 36)
  const h = Math.max(measured, minHeight)
  const margin = rows === 1 ? Math.min(78, Math.max(small ? 21 : 32, (h - nodeHeight * 2 - 94) / 2 - 6)) : 30
  const bottom = h - margin - nodeHeight / 2 - 16
  const destW = Math.max(boxWidth, small ? Math.min(w * .76, 250) : 264)
  const destH = small ? 122 : 124
  const home = Array.from({ length: n }, (_, i) => {
    const line = Math.floor(i / columns), num = Math.min(columns, n - line * columns)
    return { x: w / 2 + step * (i % columns - (num - 1) / 2), y: margin + nodeHeight / 2 + line * (nodeHeight + 36) }
  })
  home.push({ x: w / 2, y: bottom })
  const pts = home.map((p, i) => positions[i] ? { x: positions[i].x * w, y: positions[i].y * h } : p)
  const goal = pts[n], endpoint = goal.y - destH / 2
  const joint = { x: goal.x, y: endpoint - Math.min(49, Math.max(34, (endpoint - home[n - 1].y - nodeHeight / 2) / 2)) }
  const clamp = (x: number, low: number, high: number) => Math.min(high, Math.max(low, x))
  function start(e: React.PointerEvent, index: number) {
    if (!e.isPrimary || e.button !== 0 || drag.current) return
    e.stopPropagation()
    drag.current = { id: e.pointerId, index, start: { x: e.clientX, y: e.clientY }, origin: index < 0 ? pan : pts[index], moving: false }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  function position(i: number, x: number, y: number) {
    const hw = (i === n ? destW : boxWidth) / 2 + 3, hh = (i === n ? destH : nodeHeight) / 2 + 3
    setPositions(prev => ({
      ...prev, [i]: {
        x: clamp(x, hw, w - hw) / w, y: clamp(y, hh, h - hh) / h
      }
    }))
  }
  function nudge(e: React.KeyboardEvent, i: number) {
    if (e.ctrlKey || e.metaKey || e.altKey || drag.current) return
    const steps: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]
    }
    if (!Object.hasOwn(steps, e.key)) return
    e.preventDefault()
    const [dx, dy] = steps[e.key], step = e.shiftKey ? 1 : 8
    position(i, pts[i].x + dx * step, pts[i].y + dy * step)
  }
  function move(e: React.PointerEvent) {
    const d = drag.current
    if (!d || e.pointerId !== d.id) return
    const dx = e.clientX - d.start.x, dy = e.clientY - d.start.y
    if (!d.moving && Math.hypot(dx, dy) < 4) return
    d.moving = true
    setMoving(true)
    if (d.index < 0) {
      setPan({ x: clamp(d.origin.x + dx, -w * .75, w * .75), y: clamp(d.origin.y + dy, -h * .75, h * .75) })
    } else {
      position(d.index, d.origin.x + dx / zoom, d.origin.y + dy / zoom)
    }
  }
  function finish(e: React.PointerEvent) {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    drag.current = null
    setMoving(false)
    if (e.type === 'pointerup' && !d.moving && d.index >= 0) edit(d.index)
  }
  function reset() { setZoom(1); setPan(zero); setPositions({}) }
  function resize(delta: number) { setZoom(s => clamp(Math.round((s + delta) * 10) / 10, .5, 1.8)) }
  const statements = [...arg.premises, arg.conclusion]
  const formulas = [...a.p, a.c]
  const truth = [...row.truth, row.result]
  const primary = row.counter ? 'var(--red)' : row.holds ? 'var(--green)' : 'var(--purple)'
  return <div hidden={hidden} className={'map' + (moving ? ' moving' : '')} ref={ref} style={{
    minHeight,
    backgroundPosition: (w / 2 + pan.x) + 'px ' + (h / 2 + pan.y) + 'px', backgroundSize: 22 * zoom + 'px ' + 22 * zoom + 'px'
  }}>
    <div className="paper" onPointerDown={e => start(e, -1)} onPointerMove={move} onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish}>
      <div className="map-layer" style={{ transform: 'translate(' + pan.x + 'px,' + pan.y + 'px) scale(' + zoom + ')' }}>
        <svg className="links" width="100%" height="100%" aria-hidden="true">
          {pts.slice(0, n).map((p, i) => {
            const y = p.y + nodeHeight / 2
            const mid = y + (joint.y - y) * .58
            const line = Math.floor(i / columns)
            const via = (i % columns < (columns - 1) / 2 ? -1 : 1)
            const outer = columns === 3 && n === 5 && i === 1 ? w / 2 : p.x + via * step * .5
            const side = clamp(outer, 7, w - 7)
            const track = joint.y - 15
            const d = line < rows - 1 ?
              'M' + p.x + ' ' + y + ' C' + p.x + ' ' + (y + 28) + ' ' + side + ' ' + y + ' ' + side + ' ' + (y + 32) + ' L' + side + ' ' + track + ' C' + side + ' ' + (joint.y + 9) + ' ' + joint.x + ' ' + (joint.y - 4) + ' ' + joint.x + ' ' + joint.y :
              'M' + p.x + ' ' + y + ' C' + p.x + ' ' + (mid + 18) + ' ' + joint.x + ' ' + (mid - 22) + ' ' + joint.x + ' ' + joint.y
            return <path key={i} d={d} stroke={row.truth[i] ? '#a38aef' : '#e48a9e'} strokeDasharray={row.truth[i] ? undefined : '5 4'} />
          })}
          <path d={'M' + joint.x + ' ' + joint.y + ' V' + (endpoint - 2)} stroke={primary} strokeDasharray={row.counter ? '4 4' : undefined} />
          <path d={'M' + (joint.x - 4) + ' ' + (endpoint - 11) + 'l4 5 4-5'} stroke={primary} strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <button className="junction" title={zh ? '逐步求值' : 'Trace values'} onPointerDown={e => e.stopPropagation()} onClick={inspect} style={{ left: joint.x, top: joint.y }}>∴</button>
        {statements.map((s, i) => {
          const goal = i === n, val = truth[i]
          const name = goal ? (zh ? '结论' : 'Conclusion') : (s.assumption ? (zh ? '假设' : boxWidth < 195 ? 'Assume' : 'Assumption') : (zh ? '前提' : 'Premise')) + ' ' + String(i + 1).padStart(2, '0')
          const formula = format(formulas[i])
          const label = s.text || describe(formulas[i], arg.labels, zh)
          return <button key={i} className={'node ' + (goal ? 'goal ' : '') + (val ? 'yes' : 'no') + (small ? ' small' : '') + (boxWidth < 238 && !goal ? ' narrow' : '')}
            onKeyDown={e => nudge(e, i)} onPointerDown={e => start(e, i)} onClick={e => { if (e.detail === 0) edit(i) }}
            style={{ left: pts[i].x, top: pts[i].y, width: goal ? destW : boxWidth, height: goal ? destH : nodeHeight }}
            title={name + ' · ' + formula + '\n' + label + '\n' + (zh ? '点击编辑，拖动或用方向键调整位置' : 'Click to edit · Drag or use arrows to move')}>
            <span className="node-meta"><span>{name}</span><span className="bool"><Icon name={val ? 'check' : 'close'} size={13} />{val ? (zh ? '真' : 'True') : (zh ? '假' : 'False')}</span></span>
            <span className={'formula' + (formula.length > 13 ? ' long' : '')}><MathText value={formula} highlight={highlight} /></span>
            <span className="claim">{label}</span><span className="port" />
          </button>
        })}
      </div>
    </div>
    <button className="trace-btn map-trace" onClick={inspect}><Icon name="layers" size={15} />{zh ? '逐步求值' : 'Trace values'}</button>
    <div className="zoom-controls">
      <button title={zh ? '缩小' : 'Zoom out'} disabled={zoom <= .5} onClick={() => resize(-.1)}><Icon name="minus" size={16} /></button>
      <button className="percentage" title={zh ? '重置视图' : 'Reset view'} onClick={reset}>{Math.round(zoom * 100)}%</button>
      <button title={zh ? '放大' : 'Zoom in'} disabled={zoom >= 1.8} onClick={() => resize(.1)}><Icon name="plus" size={16} /></button>
      <span className="sep" />
      <button title={zh ? '恢复布局' : 'Fit and reset layout'} onClick={reset}><Icon name="fit" size={16} /></button>
    </div>
    <button className="expand" title={full ? (zh ? '退出全屏' : 'Exit full screen') : (zh ? '全屏' : 'Full screen')} onClick={expand}><Icon name={full ? 'shrink' : 'full'} size={17} /></button>
  </div>
}

const PAGE_SIZE = 48
type Filter = 'all' | 'models' | 'counter' | 'support'
export function TruthTable({ a, row, zh, pick, csv }: {
  a: Analysis, row: Row, zh: boolean, pick: (i: number) => void, csv: () => void
}) {
  const [filter, setFilter] = React.useState<Filter>('all')
  const [browse, setBrowse] = React.useState<{ page: number, selected: number } | null>(null)
  const ref = React.useRef<HTMLDivElement>(null)
  const t = (en: string, cn: string) => zh ? cn : en
  const lists = { all: a.rows, models: a.models, counter: a.counters, support: a.supports }
  const list = lists[filter]
  const offset = list.indexOf(row)
  const max = Math.max(1, Math.ceil(list.length / PAGE_SIZE))
  const page = browse && browse.selected === row.i ? Math.min(browse.page, max - 1) : Math.max(0, Math.floor(offset / PAGE_SIZE))
  const visible = list.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)
  const selectedHere = visible.includes(row)
  function changeFilter(to: Filter) {
    setBrowse(null)
    setFilter(to)
    if (lists[to].length && !lists[to].includes(row)) pick(lists[to][0].i)
  }
  React.useLayoutEffect(() => {
    const el = ref.current, tr = el?.querySelector('tr.selected') as HTMLElement | undefined
    if (!el) return
    if (!tr) { el.scrollTop = 0; return }
    if (tr.offsetTop < el.scrollTop + 57 || tr.offsetTop > el.scrollTop + el.clientHeight - 45)
      el.scrollTop = Math.max(0, tr.offsetTop - el.clientHeight / 2)
  }, [row, filter, page])
  return <section className="truth-pane">
    <div className="table-tools">
      <label><input type="checkbox" checked={filter !== 'all'} onChange={e => changeFilter(e.target.checked ? 'models' : 'all')} />{t('All premises true', '只看前提全真')}</label>
      <div className="table-filters">
        {(['counter', 'support'] as const).map(key => <button key={key} aria-pressed={filter === key} onClick={() => changeFilter(filter === key ? 'all' : key)}>
          {key === 'counter' ? t('Counterexamples', '反例') : t('Holds', '成立')} · {lists[key].length}
        </button>)}
      </div>
      <button className="csv" onClick={csv} title={t('Download full table', '下载完整真值表')}><Icon name="download" size={15} />CSV</button>
    </div>
    <div className="table-wrap" ref={ref}>
      <table aria-label={t('Truth table', '真值表')}>
        <thead><tr>
          <th>#</th>
          {a.names.map(v => <th key={v}><MathText value={v} /></th>)}
          {[...a.p, a.c].map((x, i) => <th key={i} className="computed">
            <small>{i === a.p.length ? t('Conclusion', '结论') : t('Premise ', '前提 ') + (i + 1)}</small>
            <MathText value={format(x)} />
          </th>)}
          <th>{t('Test', '检验')}</th>
        </tr></thead>
        <tbody>{visible.map(r => <tr key={r.i} className={(r.i === row.i ? 'selected ' : '') + (r.counter ? 'witness' : '')} onClick={() => { setBrowse(null); pick(r.i) }}>
          <td><button aria-label={(zh ? '选择第 ' + (r.i + 1) + ' 行' : 'Select row ' + (r.i + 1))} aria-pressed={row.i === r.i}>{r.i + 1}</button></td>
          {[...a.names.map(v => r.world[v]), ...r.truth, r.result].map((v, j) =>
            <td key={j} className={(v ? 'true' : 'false') + (j >= a.names.length ? ' computed' : '')}>{v ? t('T', '真') : t('F', '假')}</td>)}
          <td className={r.counter ? 'false' : r.holds ? 'true' : ''}>{r.counter ? t('Counterexample', '反例') : r.holds ? t('Holds', '成立') : '—'}</td>
        </tr>)}</tbody>
      </table>
      {!list.length && <p className="empty">{t('No worlds match this filter.', '没有符合筛选条件的赋值。')}</p>}
    </div>
    <div className="table-bottom">
      <span>{list.length ? (page * PAGE_SIZE + 1) + '–' + (page * PAGE_SIZE + visible.length) : 0} / {list.length}</span>
      {!selectedHere && <button onClick={() => { setBrowse(null); if (offset < 0) setFilter('all') }}>{t('Show selected', '定位当前行')} #{row.i + 1}</button>}
      {max > 1 ? <div className="table-page">
        <button className="icon-btn" title={t('Previous page', '上一页')} disabled={page === 0} onClick={() => setBrowse({ page: page - 1, selected: row.i })}><Icon name="back" size={16} /></button>
        {page + 1} / {max}
        <button className="icon-btn" title={t('Next page', '下一页')} disabled={page + 1 === max} onClick={() => setBrowse({ page: page + 1, selected: row.i })}><Icon name="arrow" size={16} /></button>
      </div> : selectedHere && <span>{t('Select a row to inspect it. A dash marks a false premise.', '点击行查看赋值。“—”表示前提未全真。')}</span>}
    </div>
  </section>
}
