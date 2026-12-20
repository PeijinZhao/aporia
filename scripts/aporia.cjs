#!/usr/bin/env node
// Run npm run build first. Every verdict uses exactly the browser engine.
const { existsSync } = require('node:fs')
const { resolve } = require('node:path')
const usage = 'Usage: node scripts/aporia.cjs [--json] "P -> Q, Q |- P"'
if (!existsSync(resolve(__dirname, '../.cache/logic.js'))) {
  console.error('Run npm run build in the project root before using this command.')
  process.exit(2)
}
const { analyze, sequent, contrast, hypotheses, withConverse } = require('../.cache/logic')
const args = process.argv.slice(2)
const json = args[0] === '--json'
if (json) args.shift()
if (args[0] === '--help') {
  console.log(usage)
  process.exit(0)
}
try {
  if (args.length !== 1) throw Error(usage)
  const parts = args[0].split(/∴|⊢|\|-/)
  if (parts.length !== 2) throw Error(usage)
  const a = analyze(parts[0].split(/[,，;；]/), parts[1])
  const anchor = a.counters[0] || a.models[0] || a.rows[0]
  const { other, changed } = contrast(a, anchor)
  const numbers = set => set.map(i => i + 1)
  const summary = {
    relation: a.relation,
    minimalSupports: a.relation === 'entailed' ? a.cores.map(numbers) : [],
    minimalConflicts: a.inconsistent ? a.cores.map(numbers) : [],
    consistencyRepairs: a.repairs.map(numbers),
    closestContrast: other ? { from: anchor.world, to: other.world, changed } : null,
    hypotheses: hypotheses(a),
    converse: withConverse(a) ?? null,
    sequent: sequent(a),
    valid: a.valid,
    consistent: !a.inconsistent,
    pattern: a.pattern,
    assignments: a.rows.length,
    models: a.models.length,
    counterexamples: a.counters.length,
    firstCounterexample: a.counters[0]?.world ?? null,
    supportingPremises: a.valid && !a.inconsistent ? a.core.map(i => i + 1) : null,
    conflictingPremises: a.inconsistent ? a.core.map(i => i + 1) : null,
  }
  if (json) console.log(JSON.stringify(summary, null, 2))
  else {
    console.log(summary.sequent)
    console.log(a.inconsistent ? 'Vacuously valid (inconsistent premises)' : a.valid ? 'Valid' : 'Invalid')
    const count = (n, label) => n + ' ' + label + (n === 1 ? '' : 's')
    console.log([count(a.rows.length, 'assignment'), count(a.models.length, 'premise model'),
    count(a.counters.length, 'counterexample')].join(', '))
    const groups = sets => sets.map(s => '[' + s.join(', ') + ']').join(' or ')
    if (!a.valid) console.log('Witness', summary.firstCounterexample)
    else if (a.inconsistent) {
      console.log('Minimal conflicts', groups(summary.minimalConflicts))
      console.log('Remove to restore consistency', groups(summary.consistencyRepairs))
    } else console.log('Minimal sufficient premise sets', groups(summary.minimalSupports))
    if (a.relation === 'refuted') console.log('The premises entail the negation of the conclusion.')
    if (other) console.log('Nearest opposite conclusion', other.world, 'by flipping', changed.join(', '))
    if (summary.converse) console.log('Converse to examine', summary.converse)
    if (summary.hypotheses.length) console.log('Hypotheses to examine', summary.hypotheses.slice(0, 4).map(x => x.formula).join(' or '))
  }
} catch (e) {
  console.error(e.message)
  process.exitCode = 2
}
