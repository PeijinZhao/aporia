import * as React from 'react'
const paths = {
  undo: 'M9 5 3 11l6 6M4 11h11q6 0 6 6v2',
  redo: 'm15 5 6 6-6 6m5-6H9q-6 0-6 6v2',
  upload: 'M12 15V3m-5 5 5-5 5 5M4 15v4q0 2 2 2h12q2 0 2-2v-4',
  sliders: 'M3 7h3m5 0h10M3 17h10m5 0h3M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Zm7 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z',
  network: 'M9 3h6v5H9zM3 16h6v5H3zM15 16h6v5h-6zM12 8v4M6 16v-4h12v4',
  playground: 'M4 5h5v5H4zM15 14h5v5h-5zM15 5h5v5h-5zM4 14h5v5H4z',
  book: 'M12 6c-2-2-7-2.5-10-1v14c3-1.5 8-1 10 1 2-2 7-2.5 10-1V5c-3-1.5-8-1-10 1v14',
  saved: 'M6 4c0-1 .7-1.5 1.5-1.5h9c.8 0 1.5.5 1.5 1.5v17l-6-4-6 4Z',
  library: 'M3 4v16M8 4v16M13 4v16M17 5l4 14',
  help: 'M22 12A10 10 0 1 1 2 12a10 10 0 0 1 20 0M9.2 9a2.9 2.9 0 1 1 4.4 2.6c-1.2.7-1.6 1.1-1.6 2.4m0 3h.01',
  globe: 'M22 12A10 10 0 1 1 2 12a10 10 0 0 1 20 0M2 12h20M12 2a16 16 0 0 1 0 20 16 16 0 0 1 0-20',
  plus: 'M5 12h14M12 5v14', minus: 'M5 12h14', close: 'm6 6 12 12M6 18 18 6', check: 'm5 12 4.5 4.5L19 7',
  edit: 'm15 5 4 4M4 16 16.6 3.4a2.8 2.8 0 0 1 4 4L8 20l-5 1Z',
  table: 'M3 5a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1ZM3 9h18M3 14.5h18M9 9v11M15 9v11',
  fit: 'M8 4H4v4m12-4h4v4M4 16v4h4m8 0h4v-4M8 9h8v6H8z',
  full: 'M9 4H4v5M15 4h5v5M4 15v5h5m6 0h5v-5',
  shrink: 'M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5',
  download: 'M12 3v12m-5-5 5 5 5-5M4 15v4q0 2 2 2h12q2 0 2-2v-4',
  reset: 'M3 10a9 9 0 1 1 1.5 7M3 4v6h6',
  pulse: 'M2 12h5l3.5-9 4.2 18 3.2-9H22',
  copy: 'M10 8h9q2 0 2 2v9q0 2-2 2h-9q-2 0-2-2v-9q0-2 2-2ZM4 15q-1.5 0-1.5-2V5q0-2 2-2H13q2 0 2 1.5',
  warning: 'M10.2 4a2.1 2.1 0 0 1 3.6 0l8 14a2 2 0 0 1-1.8 3H4a2 2 0 0 1-1.8-3ZM12 9v5m0 3h.01',
  search: 'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0ZM16 16l5 5',
  arrow: 'M4 12h16m-6-6 6 6-6 6', back: 'M20 12H4m6-6-6 6 6 6',
  down: 'm6 9 6 6 6-6',
  info: 'M22 12A10 10 0 1 1 2 12a10 10 0 0 1 20 0M12 11v5m0-9h.01',
  target: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 1v6m0 10v6M1 12h6m10 0h6M12 12h.01',
  valid: 'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 0 1 19 0M8 12l3 3 5-6',
  invalid: 'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 0 1 19 0M9 9l6 6m-6 0 6-6',
  trash: 'M3 6h18M9 6V3h6v3m4 0-1 14q0 1-1 1H7q-1 0-1-1L5 6m5 4v7m4-7v7',
  move: 'M12 2v20M2 12h20M9 5l3-3 3 3m-6 14 3 3 3-3M5 9l-3 3 3 3m14-6 3 3-3 3',
  code: 'M8 6 2 12l6 6m8-12 6 6-6 6M14 4l-4 16',
  spark: 'M12 2c1 7 3 9 10 10-7 1-9 3-10 10-1-7-3-9-10-10 7-1 9-3 10-10Z',
  text: 'M4 6h16M4 12h16M4 18h10',
  keyboard: 'M3 5h18a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1ZM6 9h.1M10 9h.1M14 9h.1M18 9h.1M6 12h.1M10 12h.1M14 12h.1M18 12h.1M8 15h8',
  layers: 'm2 7 10-5 10 5-10 5ZM2 12l10 5 10-5M2 17l10 5 10-5'
}
export type IconName = keyof typeof paths
export function Icon({ name, size = 18, fill = false }: { name: IconName, size?: number, fill?: boolean }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill={fill ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>
}
export function Logo() {
  return <svg aria-hidden="true" width="36" height="36" viewBox="0 0 40 40" fill="none">
    <path fill="#D7C9FF" d="M.4 29.4 16.6 1.6h7.6l-16 27.8z" />
    <path fill="#A288FA" d="m.4 29.4 3.9 6.8h32.1l-4-6.8z" />
    <path fill="#C4B1FF" d="m24.2 1.6 15.6 27.1-3.4 7.5L20.2 8.4z" />
    <path fill="#8568DF" d="m9.7 27.8 10.5-18 3.1 5.4-7.2 12.6z" />
    <path fill="#D3C4FF" d="M16.1 27.8 19 22.7h8.5l3 5.1z" />
  </svg>
}
export function MathText({ value, highlight }: { value: string, highlight?: string }) {
  return <span className="math">{value.split(/([A-Z][A-Z_0-9]*)/g).map((s, i) => i % 2 ? <i key={i} className={s === highlight ? 'occurrence' : undefined}>{s}</i> : s)}</span>
}
