import * as React from 'react'
import type { Argument, Analysis, Row } from './logic'
import { format } from './logic'
import { describe } from './language'
import { Icon, MathText } from './visuals'

type Point = { x: number, y: number }
type Props = {
  arg: Argument, a: Analysis, row: Row, zh: boolean,
  edit: (index: number) => void, full: boolean, expand: () => void, hidden: boolean
}
function useSize(ref: React.RefObject<HTMLDivElement | null>) {
  const [size, set] = React.useState({ width: 800, height: 460 })
  React.useLayoutEffect(() => {
    const el = ref.current!
    const update = () => { if (el.clientWidth && el.clientHeight) set({ width: el.clientWidth, height: el.clientHeight }) }
    const ro = new ResizeObserver(update)
    ro.observe(el); update()
    return () => ro.disconnect()
  }, [ref])
  return size
}
type Drag = { id: number, index: number, start: Point, origin: Point, moving: boolean }
const zero = { x: 0, y: 0 }
export function ArgumentMap({ arg, a, row, zh, edit, full, expand, hidden }: Props) {
  const ref = React.useRef<HTMLDivElement>(null)
  const { width: w, height: h } = useSize(ref)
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
      const hw = (d.index === n ? destW : boxWidth) / 2 + 3, hh = (d.index === n ? destH : nodeHeight) / 2 + 3
      setPositions(prev => ({
        ...prev, [d.index]: {
          x: clamp(d.origin.x + dx / zoom, hw, w - hw) / w, y: clamp(d.origin.y + dy / zoom, hh, h - hh) / h
        }
      }))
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
  const minHeight = (nodeHeight === 148 ? 454 : 416) + (rows - 1) * (nodeHeight + 36)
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
            const outer = columns === 3 && i % columns === 1 ? p.x + step * .5 : p.x + via * step * .5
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
        <div className="junction" aria-hidden="true" style={{ left: joint.x, top: joint.y }}>∴</div>
        {statements.map((s, i) => {
          const goal = i === n, val = truth[i]
          const name = goal ? (zh ? '结论' : 'Conclusion') : (s.assumption ? (zh ? '假设' : boxWidth < 195 ? 'Assume' : 'Assumption') : (zh ? '前提' : 'Premise')) + ' ' + String(i + 1).padStart(2, '0')
          const formula = format(formulas[i])
          const label = s.text || describe(formulas[i], arg.labels, zh)
          return <button key={i} className={'node ' + (goal ? 'goal ' : '') + (val ? 'yes' : 'no') + (small ? ' small' : '') + (boxWidth < 238 && !goal ? ' narrow' : '')}
            onPointerDown={e => start(e, i)} onClick={e => { if (e.detail === 0) edit(i) }}
            style={{ left: pts[i].x, top: pts[i].y, width: goal ? destW : boxWidth, height: goal ? destH : nodeHeight }}
            title={name + ' · ' + formula + '\n' + label + '\n' + (zh ? '点击编辑，拖动调整位置' : 'Click to edit · Drag to move')}>
            <span className="node-meta"><span>{name}</span><span className="bool"><Icon name={val ? 'check' : 'close'} size={13} />{val ? (zh ? '真' : 'True') : (zh ? '假' : 'False')}</span></span>
            <span className={'formula' + (formula.length > 13 ? ' long' : '')}><MathText value={formula} /></span>
            <span className="claim">{label}</span><span className="port" />
          </button>
        })}
      </div>
    </div>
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

export function TruthTable({ a, row, zh, pick }: { a: Analysis, row: Row, zh: boolean, pick: (i: number) => void }) {
  const [only, setOnly] = React.useState(false)
  const ref = React.useRef<HTMLDivElement>(null)
  const list = only ? a.models : a.rows
  React.useEffect(() => {
    const el = ref.current, tr = el?.querySelector('tr.selected') as HTMLElement | undefined
    if (el && tr && (tr.offsetTop < el.scrollTop + 48 || tr.offsetTop > el.scrollTop + el.clientHeight - 45))
      el.scrollTop = Math.max(0, tr.offsetTop - el.clientHeight / 2)
  }, [row, only])
  return <section className="truth-pane">
    <div className="table-tools">
      <span>{zh ? '共 ' + a.rows.length + ' 种赋值，反例 ' + a.counters.length + ' 个' : a.rows.length + ' worlds · ' + a.counters.length + ' counterexample' + (a.counters.length === 1 ? '' : 's')}</span>
      <label><input type="checkbox" checked={only} onChange={e => setOnly(e.target.checked)} />{zh ? '只看前提全真' : 'All premises true'}</label>
    </div>
    <div className="table-wrap" ref={ref}>
      <table>
        <thead><tr>
          <th>#</th>
          {a.names.map(v => <th key={v}><MathText value={v} /></th>)}
          {[...a.p, a.c].map((x, i) => <th key={i} className="computed">
            <small>{i === a.p.length ? (zh ? '结论' : 'Conclusion') : (zh ? '前提 ' : 'Premise ') + (i + 1)}</small>
            <MathText value={format(x)} />
          </th>)}
          <th>{zh ? '检验' : 'Test'}</th>
        </tr></thead>
        <tbody>{list.map(r => <tr key={r.i} className={(r.i === row.i ? 'selected ' : '') + (r.counter ? 'witness' : '')} onClick={() => pick(r.i)}>
          <td><button aria-label={(zh ? '选择第 ' + (r.i + 1) + ' 行' : 'Select row ' + (r.i + 1))} aria-pressed={row.i === r.i}>{r.i + 1}</button></td>
          {[...a.names.map(v => r.world[v]), ...r.truth, r.result].map((v, j) =>
            <td key={j} className={(v ? 'true' : 'false') + (j >= a.names.length ? ' computed' : '')}>{v ? (zh ? '真' : 'T') : (zh ? '假' : 'F')}</td>)}
          <td className={r.counter ? 'false' : r.holds ? 'true' : ''}>{r.counter ? (zh ? '反例' : 'Counterexample') : r.holds ? (zh ? '成立' : 'Holds') : '—'}</td>
        </tr>)}</tbody>
      </table>
      {!list.length && <p className="empty">{zh ? '没有能使所有前提同时成立的赋值。' : 'No world satisfies all premises.'}</p>}
    </div>
    <p className="table-tip">{zh ? '选择一行即可在论证图中查看该赋值。“—”表示至少一个前提为假。' : 'Select a row to explore that world. A dash means at least one premise is false.'}</p>
  </section>
}
