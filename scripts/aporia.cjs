#!/usr/bin/env node
// Run npm run build first. Every verdict uses exactly the browser engine.
const { existsSync } = require('node:fs')
const { resolve } = require('node:path')
const usage = 'Usage: node scripts/aporia.cjs [--json] "P -> Q, Q |- P"'
if (!existsSync(resolve(__dirname, '../.cache/logic.js'))) {
  console.error('Run npm run build in the project root before using this command.')
  process.exit(2)
}
const { analyze, sequent } = require('../.cache/logic')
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
  const summary = {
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
    if (!a.valid) console.log('Witness', summary.firstCounterexample)
    else if (a.inconsistent) console.log('Conflicting premise numbers', summary.conflictingPremises)
    else console.log('Sufficient premise numbers', summary.supportingPremises)
  }
} catch (e) {
  console.error(e.message)
  process.exitCode = 2
}
