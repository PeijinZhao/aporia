import { type Argument, type Row, type Analysis, format, sequent, check } from './logic'
import { patternName, explain, verdict, worldLabel } from './analysis'
import { describe, examples } from './language'
export type RecordEntry = { arg: Argument, row: number, source: number, id: string }
const store = 'aporia:cases:v1'
export function readCases(): RecordEntry[] {
  const raw = JSON.parse(localStorage.getItem(store) ?? '[]')
  if (!Array.isArray(raw)) throw Error('Invalid storage')
  return raw.map(item => {
    const { arg, id, row, source } = item
    if (typeof id !== 'string' || !Number.isInteger(row) || !Number.isInteger(source) || source < -1 || source >= examples.length ||
      typeof arg?.title !== 'string' || !Array.isArray(arg.premises) ||
      ![...arg.premises, arg.conclusion].every(s => typeof s.formula === 'string' && typeof s.text === 'string') ||
      !Object.values(arg.labels).every(v => typeof v === 'string') || !check(arg).rows[row]) throw Error('Invalid case')
    return { id, arg, row, source }
  })
}
export function writeCases(cases: RecordEntry[]) { localStorage.setItem(store, JSON.stringify(cases)) }
const escape = (s: string) => s.replace(/[\\`*_{}[\]()<>#!|]/g, '\\$&').replace(/[\r\n]+/g, ' ')
export function report(arg: Argument, a: Analysis, row: Row, zh: boolean) {
  const t = (en: string, cn: string) => zh ? cn : en
  const lines = [
    '# ' + escape(arg.title), '', '**APORIA** · ' + verdict(a, zh) + ' · ' + patternName(a, zh), '',
    '`' + sequent(a) + '`', '', explain(a, zh), '',
    '## ' + t('Propositions', '命题'), '',
    ...a.names.map(v => '- `' + v + '` — ' + escape(arg.labels[v] || v)),
    '', '## ' + t('Argument', '论证'), '',
    ...[...arg.premises, arg.conclusion].map((s, i) => {
      const x = a.p[i] || a.c
      const role = i === a.p.length ? t('Conclusion', '结论') : s.assumption ? t('Assumption', '假设') : t('Premise', '前提')
      return '- ' + role + ' `' + format(x) + '` — ' + escape(s.text || describe(x, arg.labels, zh))
    }),
    '', '## ' + t('Verification', '验证结果'), '',
    '- ' + t('Assignments checked', '赋值总数') + ' — ' + a.rows.length,
    '- ' + t('All premises true', '前提全真') + ' — ' + a.models.length,
    '- ' + t('Counterexamples', '反例数') + ' — ' + a.counters.length,
    '- ' + t('Selected world', '当前赋值') + ' — `' + worldLabel(row, a, zh) + '`',
    a.valid ? '- ' + (a.inconsistent ? t('Minimal conflict', '最小冲突') : t('Sufficient premises', '充分前提集合')) + ' — `' + (a.core.map(i => format(a.p[i])).join(', ') || '∅') + '`' :
      '- ' + t('One counterexample', '一组反例') + ' — `' + worldLabel(a.counters[0], a, zh) + '`',
    '', '## ' + t('Truth table', '真值表'), '',
    '| ' + [...a.names, ...a.p.map((p, i) => (i + 1) + '. ' + format(p)), '∴ ' + format(a.c), t('Counterexample', '反例')].join(' | ') + ' |',
    '|' + ' --- |'.repeat(a.names.length + a.p.length + 2),
    ...a.rows.map(r => '| ' + [...a.names.map(v => r.world[v]), ...r.truth, r.result, r.counter].map(v => v ? 'T' : 'F').join(' | ') + ' |'),
    '', t('Validity is relative to the formulas. The premises and translations have not been fact-checked.', '有效性仅针对这里的公式。前提的真实性和翻译的准确性仍需核实。'), ''
  ]
  return lines.join('\n')
}
export function download(text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/markdown;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url; a.download = 'APORIA-analysis.md'; a.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
