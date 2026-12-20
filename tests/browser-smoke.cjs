// Real-browser smoke coverage for the built offline page.
// Run: npx playwright install chromium && npm run test:browser
const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const { readFile } = require('node:fs/promises')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { chromium } = require('playwright')

const APP = pathToFileURL(path.resolve(__dirname, '..', 'index.html')).href

let browser
before(async () => { browser = await chromium.launch() })
after(async () => { await browser?.close() })

async function open(t, viewport = { width: 1280, height: 900 }) {
  const context = await browser.newContext({ viewport })
  const page = await context.newPage()
  const problems = []
  page.on('pageerror', error => problems.push('page error: ' + error.message))
  page.on('console', message => { if (message.type() === 'error') problems.push('console: ' + message.text()) })
  page.on('request', request => {
    if (!/^(?:file|data|blob|about):/.test(request.url())) problems.push('network: ' + request.url())
  })
  await page.goto(APP)
  t.after(async () => {
    await context.close()
    assert.deepEqual(problems, [])
  })
  return page
}

async function download(page, button) {
  const [file] = await Promise.all([page.waitForEvent('download'), button.click()])
  const target = await file.path()
  return { name: file.suggestedFilename(), path: target, text: await readFile(target, 'utf8') }
}

test('offline page loads from file and evaluates every assignment', async t => {
  const page = await open(t)
  assert.equal(await page.title(), 'APORIA — Logic Playground')
  assert.equal(await page.locator('script[src], link[rel="stylesheet"]').count(), 0)
  assert.equal((await page.locator('.analysis .status').innerText()).trim(), 'Invalid')
  assert.equal((await page.locator('.diagnosis h3').innerText()).trim(), 'Affirming the consequent')
  assert.match(await page.locator('.notice').innerText(), /Counterexample found/)
  assert.match(await page.locator('.world-index').innerText(), /#3 \/ 4/)
  assert.equal(await page.locator('[aria-label="P False"]').getAttribute('aria-pressed'), 'true')

  await page.locator('[aria-label="P True"]').click()
  assert.match(await page.locator('.notice').innerText(), /Conclusion holds here/)
  await page.getByRole('button', { name: /Find counterexample/ }).click()
  const dialog = page.locator('dialog')
  await dialog.waitFor()
  assert.equal((await dialog.locator('.world-text').innerText()).trim(), 'P = False, Q = True')
  await dialog.getByTitle('Close / 关闭').click()
  assert.equal(await page.locator('dialog').count(), 0)

  await page.keyboard.press('?')
  await page.locator('dialog').waitFor()
  assert.match(await page.locator('dialog').innerText(), /Playground guide/)
  await page.keyboard.press('Escape')
  await page.locator('dialog').waitFor({ state: 'detached' })
})

test('editing, undo, bookmark reload and language preference persist', async t => {
  const page = await open(t)
  await page.getByRole('button', { name: 'Edit argument' }).click()
  await page.locator('#formula1').fill('P')
  await page.locator('#formula2').fill('Q')
  assert.equal((await page.locator('.preview').innerText()).trim(), 'Valid argument')
  await page.getByRole('button', { name: 'Apply changes' }).click()
  assert.equal((await page.locator('.analysis .status').innerText()).trim(), 'Valid')
  assert.equal((await page.locator('.diagnosis h3').innerText()).trim(), 'Modus ponens')

  await page.getByTitle('Undo').click()
  assert.equal((await page.locator('.diagnosis h3').innerText()).trim(), 'Affirming the consequent')
  await page.getByTitle('Redo').click()
  assert.equal((await page.locator('.diagnosis h3').innerText()).trim(), 'Modus ponens')

  await page.getByTitle('Save argument').click()
  assert.match(await page.locator('.toast').innerText(), /Saved in this browser/)
  await page.reload()
  assert.equal((await page.locator('.analysis .status').innerText()).trim(), 'Invalid')
  await page.getByRole('button', { name: 'Saved', exact: true }).click()
  assert.equal(await page.locator('.case').count(), 1)
  assert.match(await page.locator('.case').innerText(), /Modus ponens/)
  await page.locator('.case button').first().click()
  assert.equal((await page.locator('.analysis .status').innerText()).trim(), 'Valid')
  assert.equal((await page.locator('.diagnosis h3').innerText()).trim(), 'Modus ponens')

  await page.getByRole('button', { name: '中文', exact: true }).click()
  assert.equal((await page.locator('.analysis .status').innerText()).trim(), '有效')
  assert.equal((await page.locator('.diagnosis h3').innerText()).trim(), '肯定前件')
  assert.equal(await page.evaluate(() => document.documentElement.lang), 'zh-CN')
  await page.reload()
  assert.equal((await page.locator('.analysis .status').innerText()).trim(), '无效')
  assert.equal(await page.evaluate(() => document.documentElement.lang), 'zh-CN')
})

test('truth table exports stay complete and JSON reopens', async t => {
  const page = await open(t)
  await page.getByRole('button', { name: 'Truth table', exact: true }).click()
  assert.equal(await page.locator('tbody tr').count(), 4)
  await page.getByLabel('All premises true').check()
  assert.equal(await page.locator('tbody tr').count(), 2)

  const csv = await download(page, page.getByRole('button', { name: 'CSV' }))
  assert.equal(csv.name, 'APORIA-table.csv')
  const lines = csv.text.trim().split(/\r?\n/)
  assert.equal(lines.length, 5)
  assert.equal(new Set(lines.slice(1).map(line => line.split(',')[0])).size, 4)
  assert.equal(lines.slice(1).filter(line => line.endsWith(',1')).length, 1)

  const md = await download(page, page.getByRole('button', { name: 'Export analysis' }))
  assert.equal(md.name, 'APORIA-analysis.md')
  assert.match(md.text, /^# Socrates and authority/)
  assert.match(md.text, /\*\*APORIA\*\* · Invalid · Affirming the consequent/)

  const saved = await download(page, page.getByRole('button', { name: 'Save JSON' }))
  assert.equal(saved.name, 'APORIA-case.json')
  const parsed = JSON.parse(saved.text)
  assert.equal(parsed.format, 'aporia.case/1')
  assert.equal(parsed.argument.title, 'Socrates and authority')
  await page.reload()
  await page.locator('input[type=file]').setInputFiles(saved.path)
  await page.locator('.toast').waitFor()
  assert.match(await page.locator('.toast').innerText(), /Case opened/)
  assert.equal((await page.locator('.analysis .status').innerText()).trim(), 'Invalid')
})

test('pointer drag, keyboard nudge and the narrow layout work', async t => {
  const page = await open(t)
  const node = page.locator('.node').first()
  const box = await node.boundingBox()
  const style = () => node.evaluate(el => el.style.left + ' ' + el.style.top)
  const before = await style()
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 + 40, box.y + box.height / 2 + 30, { steps: 5 })
  await page.mouse.up()
  assert.notEqual(await style(), before)
  assert.equal(await page.locator('dialog').count(), 0)
  await node.focus()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Shift+ArrowDown')
  const dragged = await style()
  await page.keyboard.press('ArrowLeft')
  assert.notEqual(await style(), dragged)

  await page.getByTitle('Full screen').click()
  assert.match(await page.locator('.panel.graph').getAttribute('class'), /fullscreen/)
  await page.getByTitle('Exit full screen').click()
  await page.setViewportSize({ width: 390, height: 844 })
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  assert.equal(await page.locator('.analysis .status').isVisible(), true)
})
