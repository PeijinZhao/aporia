import { type Argument, type Row, type Analysis, format, sequent, check, contrast, worldIndex, MAX_LENGTH, MAX_PREMISES } from './logic'
import { patternName, explain, verdict, worldLabel } from './analysis'
import { describe, examples } from './language'
export type RecordEntry = { arg: Argument, row: number, source: number, id: string }
export const CASES_KEY = 'aporia:cases:v1'
export class CorruptCasesError extends Error {
  constructor() { super('Saved arguments could not be read') }
}
export function readCases(): RecordEntry[] {
  // Access errors from localStorage propagate: the caller can then say that
  // storage is unavailable instead of blaming the saved data.
  const stored = localStorage.getItem(CASES_KEY)
  let raw: unknown
  try { raw = JSON.parse(stored ?? '[]') } catch { throw new CorruptCasesError() }
  try {
    if (!Array.isArray(raw)) throw Error()
    return raw.map(item => {
      const { arg, id, row, source } = item
      if (typeof id !== 'string' || !Number.isInteger(row) || !Number.isInteger(source) || source < -1 || source >= examples.length ||
        typeof arg?.title !== 'string' || !Array.isArray(arg.premises) ||
        ![...arg.premises, arg.conclusion].every(s => typeof s.formula === 'string' && typeof s.text === 'string') ||
        !Object.values(arg.labels).every(v => typeof v === 'string') || !check(arg).rows[row]) throw Error()
      return { id, arg, row, source }
    })
  } catch { throw new CorruptCasesError() }
}
export function rawCases() { return localStorage.getItem(CASES_KEY) ?? '' }
export function clearCases() { localStorage.removeItem(CASES_KEY) }
export function writeCases(cases: RecordEntry[]) { localStorage.setItem(CASES_KEY, JSON.stringify(cases)) }
const escape = (s: string) => s.replace(/[\\`*_{}[\]()<>#!|]/g, '\\$&').replace(/[\r\n]+/g, ' ')
export function report(arg: Argument, a: Analysis, row: Row, zh: boolean) {
  const t = (en: string, cn: string) => zh ? cn : en
  const { other, changed } = contrast(a, row)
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
    ...a.cores.map(set => '- ' + (a.inconsistent ? t('Minimal conflict', '最小冲突') : t('Minimal support', '充分前提组')) + ' — `' + (set.map(i => '#' + (i + 1) + ' ' + format(a.p[i])).join(', ') || '∅') + '`'),
    ...a.repairs.map(set => '- ' + t('Restore consistency by removing ', '恢复一致性可移除 ') + set.map(i => '#' + (i + 1)).join(', ')),
    ...(a.counters.length ? ['- ' + t('One counterexample', '一组反例') + ' — `' + worldLabel(row.counter ? row : a.counters[0], a, zh) + '`'] : []),
    ...(other ? ['- ' + (row.holds ? t('Nearest opposite conclusion', '最近的相反结论') : t('Nearest satisfying assignment', '最近的前提全真赋值')) + ' — `' + worldLabel(other, a, zh) + '` (' + changed.join(', ') + ')'] : []),
    '', '## ' + t('Truth table', '真值表'), '',
    '| ' + [...a.names, ...a.p.map((p, i) => (i + 1) + '. ' + format(p)), '∴ ' + format(a.c), t('Counterexample', '反例')].join(' | ') + ' |',
    '|' + ' --- |'.repeat(a.names.length + a.p.length + 2),
    ...a.rows.map(r => '| ' + [...a.names.map(v => r.world[v]), ...r.truth, r.result, r.counter].map(v => v ? 'T' : 'F').join(' | ') + ' |'),
    '', t('Validity is relative to the formulas. The premises and translations have not been fact-checked.', '有效性仅针对这里的公式。前提的真实性和翻译的准确性仍需核实。'), ''
  ]
  return lines.join('\n')
}
export function download(text: string, file = 'APORIA-analysis.md', mime = 'text/markdown') {
  const url = URL.createObjectURL(new Blob([text], { type: mime + ';charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url; a.download = file; a.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// Only formulas and numeric values enter CSV. Arbitrary labels stay in the
// human-readable report and JSON case file, never spreadsheet formulas.
export function csv(a: Analysis) {
  const header = ['row', ...a.names.map(k => 'atom ' + k), ...a.p.map((p, i) => 'premise ' + (i + 1) + ' ' + format(p)),
    'conclusion ' + format(a.c), 'all premises true', 'counterexample']
  return '\ufeff' + [header.join(','), ...a.rows.map(r =>
    [r.i + 1, ...a.names.map(k => Number(r.world[k])), ...r.truth.map(Number),
    Number(r.result), Number(r.holds), Number(r.counter)].join(','))].join('\r\n') + '\r\n'
}

export const MAX_CASE_BYTES = 96 * 1024
export function serializeCase(arg: Argument, row: Row) {
  return JSON.stringify({ format: 'aporia.case/1', argument: arg, world: row.world }, null, 2)
}

// Parse a case into fresh objects. Local bookmark IDs, provenance and
// precomputed verdicts are intentionally not portable.
export function parseCase(text: string): RecordEntry {
  const fail = (): never => { throw Error('Invalid APORIA case') }
  if (text.length > MAX_CASE_BYTES) fail()
  const file = JSON.parse(text)
  const candidate = file?.argument
  const object = (x: unknown) => !!x && typeof x === 'object' && !Array.isArray(x)
  const limited = (x: unknown, max: number): string =>
    typeof x === 'string' && x.length <= max ? x : fail()
  if (file?.format !== 'aporia.case/1' || !object(candidate) || !object(candidate.labels) ||
    !Array.isArray(candidate.premises) || candidate.premises.length > MAX_PREMISES ||
    !object(file.world)) fail()
  function statement(s: Argument['conclusion']) {
    if (!object(s) || (s.assumption !== undefined && typeof s.assumption !== 'boolean')) fail()
    return {
      formula: limited(s.formula, MAX_LENGTH), text: limited(s.text, 2200),
      ...(s.assumption ? { assumption: true } : {})
    }
  }
  const conclusion = statement(candidate.conclusion)
  if (conclusion.assumption) fail()
  const arg: Argument = {
    title: limited(candidate.title, 88), premises: candidate.premises.map(statement),
    conclusion, labels: {}
  }
  const { names } = check(arg)
  if (Object.keys(file.world).length !== names.length ||
    !names.every(k => Object.hasOwn(file.world, k) && typeof file.world[k] === 'boolean') ||
    !Object.keys(candidate.labels).every(k => names.includes(k))) fail()
  arg.labels = Object.fromEntries(names.filter(k => Object.hasOwn(candidate.labels, k))
    .map(k => [k, limited(candidate.labels[k], 2200)]))
  return { id: '', source: -1, arg, row: worldIndex(names, file.world) }
}
