const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { JSDOM, VirtualConsole } = require('jsdom')
const bundle = readFileSync('index.html', 'utf8')

// An isolated DOM fixture. No styles are measured and no network is used.
// Real layout, browser permissions and downloads require separate manual QA.
function mount(t, width = 780) {
  const errors = []
  const console = new VirtualConsole()
  console.on('jsdomError', e => errors.push(e)).on('error', e => errors.push(e))
  const testDOM = new JSDOM(bundle, {
    url: 'https://fixture.invalid', runScripts: 'dangerously', virtualConsole: console,
    beforeParse(window) {
      window.HTMLCanvasElement.prototype.getContext = () => null
      window.HTMLDialogElement.prototype.showModal = function () { this.open = true }
      window.HTMLDialogElement.prototype.close = function () { this.open = false }
      window.ResizeObserver = class { observe() { } disconnect() { } }
      window.requestAnimationFrame = fn => window.setTimeout(fn, 0)
      window.Element.prototype.setPointerCapture = () => { }
      Object.defineProperties(window.HTMLElement.prototype, {
        clientWidth: { get() { return width } },
        clientHeight: { get() { return 460 } }
      })
    }
  })
  const win = testDOM.window, d = win.document
  const el = s => { const item = d.querySelector(s); assert.ok(item, 'No ' + s); return item }
  const text = s => el(s).textContent
  const click = s => el(s).click()
  const press = word => {
    const elem = [...d.querySelectorAll('button')].find(b => b.textContent.trim() === word)
    assert.ok(elem, 'No button named ' + word); elem.click()
  }
  const type = (selector, value) => {
    const item = el(selector)
    const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(item), 'value').set
    setter.call(item, value)
    item.dispatchEvent(new win.Event('input', { bubbles: true }))
  }
  const pointer = (s, event, x, y) => {
    const e = new win.MouseEvent('pointer' + event, { bubbles: true, clientX: x, clientY: y })
    Object.defineProperties(e, { pointerId: { value: 77 }, isPrimary: { value: true } })
    el(s).dispatchEvent(e)
  }
  t.after(() => { win.close(); assert.deepEqual(errors, []) })
  assert.deepEqual(errors, [])
  return { d, win, el, text, click, press, type, pointer }
}

test('offline bundle is self-contained and starts at the unique counterexample', t => {
  const { text, d, el } = mount(t)
  assert.equal(d.querySelectorAll('script[src],link[rel="stylesheet"]').length, 0)
  assert.match(text('.notice'), /Counterexample found/)
  assert.equal(text('.diagnosis h3'), 'Affirming the consequent')
  assert.equal(text('.status'), 'Invalid')
  assert.equal(text('.goal .bool'), 'False')
  assert.equal(el('[aria-label="P False"]').getAttribute('aria-pressed'), 'true')
  assert.equal(d.querySelectorAll('.node').length, 3)
})
test('changing the selected world leaves validity invariant and search restores a witness', t => {
  const { text, click, press, el, d } = mount(t)
  click('[aria-label="P True"]')
  assert.equal(text('.status'), 'Invalid')
  assert.match(text('.notice'), /Conclusion holds here/)
  click('[aria-label="Q False"]')
  assert.match(text('.notice'), /Premise check failed/)
  press('Find counterexample')
  assert.equal(text('.world-text'), 'P = False, Q = True')
  press('View truth table')
  assert.equal(d.querySelectorAll('tbody tr').length, 4)
  assert.ok(el('tr.selected').classList.contains('witness'))
  click('tbody tr:first-child td')
  assert.equal(text('tr.selected td'), '1')
  click('.table-tools input')
  assert.equal(d.querySelectorAll('tbody tr').length, 2)
  press('Argument map')
  assert.equal(text('.goal .bool'), 'True')
})
test('editing the inference changes both the analysis and the labels', t => {
  const { click, press, type, text, el } = mount(t)
  click('.goal')
  assert.equal(el('#formula2').value, 'P')
  type('#formula1', 'P')
  type('#formula2', 'Q')
  assert.equal(text('.preview'), 'Valid argument')
  press('Apply changes')
  assert.equal(text('.status'), 'Valid')
  assert.equal(text('.diagnosis h3'), 'Modus ponens')
  assert.equal(text('.goal .claim'), 'Socrates questions authority')
  press('Inspect proof')
  assert.match(text('.core'), /P → Q, P/)
})
test('invalid input is left editable before submission, including missing parentheses', t => {
  const { click, press, type, text, el, d } = mount(t)
  press('New argument')
  type('#formula0', '(A -> B')
  type('#formula1', 'A')
  type('#formula2', 'B')
  press('Analyze argument')
  assert.match(text('.error'), /closing parenthesis/)
  type('#formula0', 'A -> B')
  type('.arg-name', '<img src=x onerror=alert(1)>')
  click('.subcheck input')
  press('Analyze argument')
  assert.equal(d.querySelectorAll('img').length, 0)
  assert.equal(text('.case-name'), '<img src=x onerror=alert(1)>')
  assert.equal(text('.status'), 'Valid')
  assert.match(text('.node'), /Assumption/)
  assert.equal(el('.notation>.math').textContent, 'A → B,  A  ∴  B')
})
test('text drafts require review, including the Socrates grounding', t => {
  const { press, text, el } = mount(t)
  press('New argument'); press('From text'); press('Use the Socrates example'); press('Review formulas')
  assert.match(text('.note'), /someone/)
  assert.equal(el('#formula0').value, 'P → Q')
  press('Analyze argument')
  assert.equal(text('.status'), 'Invalid')
})
test('local bookmarks preserve the selected world and can be removed', t => {
  const { press, click, text, d } = mount(t)
  click('[aria-label="P True"]')
  click('[title="Save argument"]')
  press('Examples'); click('.case:nth-child(7)>button')
  assert.equal(text('.status'), 'Inconsistent')
  press('Inspect conflict')
  assert.match(text('.core'), /P, ¬P/)
  click('.modal-head button'); press('Saved'); click('.case>button')
  assert.equal(text('.goal .bool'), 'True')
  press('Saved'); click('[title="Delete saved copy"]'); press('Delete')
  assert.equal(d.querySelectorAll('.case').length, 0)
})
test('Chinese mode and narrow graph keep the same truth assignment', t => {
  const { press, text, el } = mount(t, 350)
  press('中文')
  assert.equal(text('.diagnosis h3'), '肯定后件')
  assert.equal(text('.goal .claim'), '苏格拉底很聪明。')
  assert.equal(el('[aria-label="P 假"]').getAttribute('aria-pressed'), 'true')
  assert.ok(parseInt(el('.node').style.width) < 175)
  press('真值表')
  assert.match(text('.witness'), /反例/)
})
test('positions move, zoom and reset without changing the argument', t => {
  const { el, pointer, click, d, text } = mount(t)
  const before = el('.node').style.left
  pointer('.node', 'down', 100, 100); pointer('.node', 'move', 170, 130); pointer('.node', 'up', 170, 130)
  assert.notEqual(el('.node').style.left, before)
  assert.equal(d.querySelector('dialog'), null)
  click('[title="Zoom in"]')
  assert.equal(text('.percentage'), '110%')
  click('[title="Fit and reset layout"]')
  assert.equal(el('.node').style.left, before)
  assert.equal(text('.percentage'), '100%')
  assert.equal(text('.status'), 'Invalid')
})
test('testing the converse proposes a new assumption without changing the original', t => {
  const { press, click, text, el } = mount(t)
  press('Find counterexample'); click('.assumption button')
  assert.equal(el('#formula2').value, 'Q → P')
  assert.equal(text('.preview'), 'Valid argument')
  press('Cancel')
  assert.equal(text('.status'), 'Invalid')
  press('Find counterexample'); click('.assumption button')
  press('Apply changes')
  assert.equal(text('.status'), 'Valid')
  assert.match(text('.paper'), /Assumption 03/)
})
test('a new sequent can include up to six premises and an adjustable assumption', t => {
  const { press, text, type, d } = mount(t)
  press('New argument'); press('From text')
  type('textarea', 'P, P -> Q, R, S, T, U |- Q')
  press('Review formulas'); press('Analyze argument')
  assert.equal(text('.status'), 'Valid')
  assert.equal(d.querySelectorAll('.node').length, 7)
  assert.equal(d.querySelectorAll('.assign').length, 6)
})
test('the exported report contains all rows, the verdict and escaped text', async t => {
  const { press, click, type, win } = mount(t)
  let blob
  win.URL.createObjectURL = value => { blob = value; return 'blob:fixture' }
  win.HTMLAnchorElement.prototype.click = function () { assert.equal(this.download, 'APORIA-analysis.md') }
  click('.goal'); type('.arg-name', '<img>'); press('Apply changes'); press('Export analysis')
  const data = await new Promise((resolve, reject) => {
    const reader = new win.FileReader()
    reader.onload = () => resolve(reader.result); reader.onerror = reject; reader.readAsText(blob)
  })
  assert.match(data, /\\<img\\>/)
  assert.match(data, /Invalid · Affirming the consequent/)
  assert.equal(data.split('\n').filter(line => line.startsWith('|')).length, 6)
  assert.match(data, /P = False, Q = True/)
})
test('switching to a table preserves the manually adjusted map view', t => {
  const { press, click, el, text } = mount(t)
  click('[title="Zoom out"]')
  press('Truth table')
  assert.equal(el('.map').hidden, true)
  press('Argument map')
  assert.equal(el('.map').hidden, false)
  assert.equal(text('.percentage'), '90%')
})
test('storage failure keeps the interactive model available', t => {
  const { win, click, text } = mount(t)
  Object.defineProperty(win, 'localStorage', { get() { throw Error('blocked in fixture') } })
  click('[title="Save argument"]')
  assert.match(text('.toast'), /storage unavailable/)
  click('[aria-label="P True"]')
  assert.match(text('.notice'), /Conclusion holds here/)
})
test('corrupt saved data is reported separately and can be exported or cleared', async t => {
  const { win, press, click, text } = mount(t)
  win.localStorage.setItem('aporia:cases:v1', '{not json')
  press('Saved')
  assert.match(text('.storage-issue'), /could not be read/)
  assert.equal(win.document.querySelectorAll('.case').length, 0)

  const readBlob = interceptFiles(win)
  press('Download stored data')
  assert.equal(await readBlob(), '{not json')
  press('Clear saved arguments')
  assert.match(text('.delete-case'), /cannot be undone/)
  press('Clear')
  assert.equal(win.localStorage.getItem('aporia:cases:v1'), null)
  assert.match(text('.empty'), /No saved arguments yet/)
  assert.equal(win.document.querySelector('.storage-issue'), null)

  click('.modal-head button')
  press('Saved')
  assert.match(text('.empty'), /No saved arguments yet/)
})

function enterCase(ui, formula) {
  ui.press('New argument')
  ui.press('From text')
  ui.type('textarea', formula)
  ui.press('Review formulas')
  ui.press('Analyze argument')
}
function key(win, key, options = {}, target = win) {
  target.dispatchEvent(new win.KeyboardEvent('keydown', { key, bubbles: true, ...options }))
}
function interceptFiles(win) {
  const blobs = []
  win.URL.createObjectURL = blob => { blobs.push(blob); return 'blob:fixture' }
  win.HTMLAnchorElement.prototype.click = function () { }
  return () => new Promise((resolve, reject) => {
    const reader = new win.FileReader()
    reader.addEventListener('load', () => resolve(reader.result))
    reader.addEventListener('error', reject)
    reader.readAsText(blobs.shift())
  })
}
async function importText(ui, text) {
  const input = ui.el('input[type=file]')
  Object.defineProperty(input, 'files', { configurable: true, value: [{ size: Buffer.byteLength(text), text: async () => text }] })
  input.dispatchEvent(new ui.win.Event('change', { bubbles: true }))
  await new Promise(done => setImmediate(done))
}

test('Gray grid moves to the nearest opposite world and responds to arrow keys', t => {
  const { win, press, d, el, click, text } = mount(t, 380)
  press('Worlds')
  assert.equal(d.querySelectorAll('.world-grid button').length, 4)
  assert.match(text('.world-line'), /FT/)
  assert.equal(text('.world-comparison p b'), 'P')
  assert.ok(el('.world-grid .contrast').classList.contains('support'))
  click('.jump-world')
  assert.match(text('.world-line'), /TT/)
  key(win, 'ArrowDown', {}, el('.world-grid [aria-pressed=true]'))
  assert.match(text('.world-line'), /FT/)
  key(win, 'ArrowRight', {}, el('.world-grid [aria-pressed=true]'))
  assert.match(text('.world-line'), /FF/)
  click('.jump-world')
  assert.equal(text('.status'), 'Invalid')
  assert.match(text('.notice'), /Counterexample found/)
})
test('calculation follows the selected valuation without changing verdict', t => {
  const { click, text, press } = mount(t)
  click('.map-trace')
  assert.match(text('.trace-rows'), /False → TrueTrue/)
  press('Conclusion')
  assert.match(text('.trace-rows'), /Socrates is intelligentFalse/)
  click('.modal-head button')
  click('[aria-label="P True"]')
  click('.junction')
  assert.match(text('.trace-rows'), /True → TrueTrue/)
  assert.equal(text('.status'), 'Invalid')
})
test('isolating a proof group opens an unsaved variant and undo restores the original world', t => {
  const ui = mount(t), { press, text, d, click, win } = ui
  enterCase(ui, 'P, P -> Q, Q |- Q')
  click('[aria-label="P False"]')
  press('Premise lab')
  assert.equal(d.querySelectorAll('.subsets button').length, 2)
  click('.subsets button:first-child')
  assert.match(text('.lab-summary'), /1 \/ 3/)
  press('Open as variant')
  assert.equal(text('.notation .math'), 'Q  ∴  Q')
  key(win, 'z', { metaKey: true })
  assert.equal(text('.notation .math'), 'P,  P → Q,  Q  ∴  Q')
  assert.equal(ui.el('[aria-label="P False"]').getAttribute('aria-pressed'), 'true')
  key(win, 'Z', { metaKey: true, shiftKey: true })
  assert.equal(text('.notation .math'), 'Q  ∴  Q')
})
test('inconsistent argument exposes two conflicts, four repairs and an all-off preview', t => {
  const ui = mount(t), { press, text, d, click, el } = ui
  enterCase(ui, 'P, !P, Q, !Q |- R')
  press('Premise lab')
  assert.equal(d.querySelectorAll('.subsets button').length, 6)
  press('Remove 01 + 03')
  assert.match(text('.lab-result'), /Either outcome/)
  click('.premise-choice:nth-child(2)')
  click('.premise-choice:nth-child(4)')
  assert.equal(el('.modal-foot .primary').disabled, true)
  assert.match(text('.lab-summary'), /0 \/ 4/)
  press('Reset')
  assert.match(text('.lab-result'), /Premises conflict/)
  press('Close')
  assert.equal(text('.status'), 'Inconsistent')
})
test('abductive suggestions retain premise models and require explicit review', t => {
  const ui = mount(t), { press, text, d, click } = ui
  enterCase(ui, 'A -> Q, B -> Q |- Q')
  press('Premise lab')
  assert.equal(d.querySelectorAll('.hypothesis').length, 2)
  click('.hypothesis')
  assert.equal(text('.preview'), 'Valid argument')
  press('Apply changes')
  assert.equal(text('.status'), 'Valid')
  assert.match(text('.node:nth-last-child(2)'), /Assumption 03/)
  click('[title=Undo]')
  assert.equal(text('.status'), 'Invalid')
})
test('paginated truth tables render at most 48 rows and always export every world', async t => {
  const ui = mount(t), { press, d, click, text, win } = ui
  const read = interceptFiles(win)
  enterCase(ui, 'A|B, C|D, E|F, G|H, I|J, A->J |- D&I')
  press('Truth table')
  assert.equal(d.querySelectorAll('tbody tr').length, 48)
  assert.equal(d.querySelectorAll('tbody td').length, 912)
  click('[title="Next page"]')
  assert.match(text('.table-bottom'), /Show selected/)
  click('tbody tr:first-child td')
  assert.equal(text('.selected td'), '49')
  click('.table-filters button')
  assert.equal(d.querySelectorAll('tbody tr:not(.witness)').length, 0)
  press('CSV')
  const table = (await read()).trim().split('\r\n')
  assert.equal(table.length, 1025)
  assert.match(table[0], /all premises true,counterexample/)
  assert.ok(table.at(-1).startsWith('1024,'))
})
test('JSON resumes the case without accepting a supplied verdict, identity or bookmark', async t => {
  const ui = mount(t), { press, text, win, click, d, el } = ui
  const read = interceptFiles(win)
  click('[aria-label="P True"]'); press('Save JSON')
  const file = JSON.parse(await read())
  file.id = 'foreign'; file.source = 4; file.valid = true
  enterCase(ui, 'A |- A')
  assert.equal(text('.status'), 'Valid')
  await importText(ui, JSON.stringify(file))
  assert.equal(text('.status'), 'Invalid')
  assert.equal(text('.goal .bool'), 'True')
  assert.equal(el('[title="Save argument"]').classList.contains('filled'), false)
  press('Saved')
  assert.equal(d.querySelectorAll('.case').length, 0)
  click('.modal-head button')
})
test('malformed imports leave the active argument unchanged', async t => {
  const ui = mount(t)
  for (const payload of ['oops', '{}', JSON.stringify({ format: 'aporia.case/1', argument: { title: 'Test', premises: [{ formula: 'P', text: '' }], conclusion: { formula: 'P', text: '' }, labels: {} }, world: { P: 'true' } }),
    JSON.stringify({ format: 'aporia.case/1', argument: { title: 'Test', premises: [{ formula: 'invalid(', text: '' }], conclusion: { formula: 'P', text: '' }, labels: {} }, world: { P: true } }),
    'z'.repeat(99000)]) {
    await importText(ui, payload)
    assert.match(ui.text('.toast'), /Cannot open/)
    assert.equal(ui.text('.notation .math'), 'P → Q,  Q  ∴  P')
  }
})
test('structural shortcuts ignore active editors and language choice survives edits', t => {
  const { win, text, d, click, press } = mount(t)
  key(win, '2')
  assert.equal(d.querySelectorAll('.world-grid button').length, 4)
  key(win, 'e')
  key(win, 'l')
  assert.equal(text('#dialog-title'), 'Edit argument')
  press('Cancel')
  press('中文')
  assert.equal(win.localStorage.getItem('aporia:language'), 'zh')
  key(win, 'l')
  assert.equal(text('#dialog-title'), '前提实验室')
  click('.modal-head button')
  press('论证图')
  assert.equal(text('.goal .claim'), '苏格拉底很聪明。')
})

test('focusing an atom highlights only its exact occurrences, and the keyboard can move nodes', t => {
  const ui = mount(t)
  enterCase(ui, 'P -> P2, P2 |- P')
  const { d, el, win, click } = ui
  const toggle = el('[aria-label="P False"]')
  toggle.focus()
  for (const root of ['.map', '.notation']) {
    const hits = [...d.querySelectorAll(root + ' .occurrence')].map(el => el.textContent)
    assert.deepEqual(hits, ['P', 'P'])
  }
  toggle.blur()
  assert.equal(d.querySelectorAll('.occurrence').length, 0)
  const node = el('.node')
  const start = parseFloat(node.style.left)
  node.focus()
  key(win, 'ArrowRight', {}, node)
  key(win, 'ArrowLeft', { shiftKey: true }, node)
  assert.ok(Math.abs(parseFloat(node.style.left) - start - 7) < 0.001)
  assert.equal(d.querySelector('dialog'), null)
  click('[title="Fit and reset layout"]')
  assert.equal(parseFloat(node.style.left), start)
})

test('a nested implication in reverse premise order has the right explanation and converse', t => {
  const ui = mount(t)
  enterCase(ui, 'Q -> R, P -> (Q -> R) |- P')
  assert.match(ui.text('.diagnosis p'), /P implies \(Q → R\)/)
  ui.press('Find counterexample')
  assert.equal(ui.text('.hypothesis .math'), '(Q → R) → P')
  ui.press('Compare worlds')
  assert.ok(ui.el('.world-grid'))
  assert.equal(ui.d.querySelector('dialog'), null)
})

test('an identity proof has two independent routes and breaks when both are interrupted', t => {
  const { click, press, text, d } = mount(t, 375)
  press('中文')
  press('示例')
  click('.case:nth-child(8)>button')
  assert.equal(text('.case-name'), '人格同一性的两条路径')
  click('.small-verdict')
  press('测试前提')
  assert.deepEqual([...d.querySelectorAll('.subsets button')].map(el => el.textContent), ['01 + 02', '03 + 04'])
  click('.premise-choice:nth-child(2)')
  assert.match(text('.lab-result'), /结论必然成立/)
  click('.premise-choice:nth-child(4)')
  assert.match(text('.lab-result'), /结论可真可假/)
  assert.match(text('.lab-result'), /R = F/)
  press('关闭')
  assert.equal(text('.analysis .status'), '有效')
})

test('the ship keeps the same facts while two assumptions expose all four relations', t => {
  const { press, click, d, text } = mount(t)
  press('Examples')
  click('.case:nth-child(13)>button')
  assert.equal(text('.case-name'), 'The ship of Theseus')
  press('Premise lab')
  assert.equal(d.querySelectorAll('.assumption-label').length, 2)
  assert.match(text('.lab-result'), /Premises conflict/)
  assert.equal(text('.premise-choice:nth-child(3) .effect'), 'Off → Ruled out')
  assert.equal(text('.premise-choice:nth-child(4) .effect'), 'Off → Follows')
  click('.premise-choice:nth-child(4)')
  assert.match(text('.lab-result'), /Conclusion follows/)
  click('.premise-choice:nth-child(3)')
  assert.match(text('.lab-result'), /Either outcome is possible/)
  click('.premise-choice:nth-child(4)')
  assert.match(text('.lab-result'), /Conclusion ruled out/)
  assert.match(text('.lab-result'), /P = T\s+Q = F\s+R = F/)
  press('Open as variant')
  assert.equal(text('.diagnosis h3'), 'Conclusion ruled out')
})

function selectValue(ui, selector, value) {
  const target = ui.el(selector)
  target.value = value
  target.dispatchEvent(new ui.win.Event('change', { bubbles: true }))
}

test('the live masthead follows the selected world and opens it in the grid', t => {
  const { text, click, el, d } = mount(t)
  const bits = () => [...d.querySelectorAll('.world-strip>span>span:last-child')].map(el => el.textContent)
  assert.deepEqual(bits(), ['T', 'T', 'F'])
  assert.match(text('.world-index'), /#3 .*Counterexample/)
  click('[aria-label="P True"]')
  assert.deepEqual(bits(), ['T', 'T', 'T'])
  click('.world-summary')
  assert.equal(el('.world-grid [aria-pressed=true]').getAttribute('aria-label').startsWith('#1 '), true)
})

test('Chinese wording review blocks accidental acceptance, previews all choices and reopens from JSON', async t => {
  const ui = mount(t, 340), { press, click, text, el, d, win } = ui
  const read = interceptFiles(win)
  press('中文'); press('新建论证'); press('从文本转换'); press('试试一字之差'); press('核对公式')
  const path = '[data-binding=R] '
  assert.match(text(path + '.binding-head'), /助词/)
  assert.match(text('.preview'), /待核对 1/)
  assert.equal(el('.binding-foot .primary').disabled, true)
  el('form').dispatchEvent(new win.Event('submit', { bubbles: true, cancelable: true }))
  assert.ok(d.querySelector('.bindings'))
  click(path + '[data-choice=R]')
  assert.equal(text('.preview'), '结论可真可假')
  click(path + '[data-choice="¬Q"]')
  assert.equal(text('.preview'), '结论必然为假')
  click(path + '[data-choice=Q]')
  assert.equal(text('.preview'), '结论必然成立')
  press('采用公式')
  assert.equal(el('#formula2').value, 'Q')
  assert.equal(d.querySelectorAll('.definitions label').length, 2)
  press('核对命题对应关系'); click(path + '[data-choice=R]'); press('返回')
  assert.equal(el('#formula2').value, 'Q')
  press('分析论证')
  assert.equal(text('.diagnosis h3'), '肯定前件')
  assert.equal(text('.goal .claim'), '地面会湿')
  press('保存 JSON')
  const file = await read()
  click('[title="撤销"]')
  assert.equal(text('.status'), '无效')
  await importText(ui, file)
  assert.equal(text('.status'), '有效')
  click('.goal'); press('核对命题对应关系')
  assert.equal(el(path + '[data-choice=Q]').getAttribute('aria-pressed'), 'true')
  click(path + '[data-choice=R]')
  press('采用公式'); press('应用修改')
  assert.equal(text('.status'), '无效')
  assert.equal(d.querySelectorAll('.assign').length, 3)
})

test('the English voice example lets readers reject, accept and manually edit a link', t => {
  const ui = mount(t), { press, click, el, d, text, type } = ui
  press('New argument'); press('From text'); press('Try a wording change'); press('Review formulas')
  assert.match(text('.binding-head'), /actor/)
  assert.match(text('.binding-line'), /Ada opens/)
  press('Back')
  assert.match(el('textarea').value, /gate is opened/)
  press('Review formulas')
  click('[data-binding=R] [data-choice=R]')
  press('Use formulas')
  assert.equal(text('.preview'), 'Invalid argument')
  press('Review statement links')
  click('[data-binding=R] [data-choice=P]')
  press('Use formulas')
  assert.equal(text('.preview'), 'Valid argument')
  type('#formula1', 'R')
  assert.equal(d.querySelector('.review-bindings'), null)
  press('Analyze argument')
  assert.equal(text('.status'), 'Invalid')
})

test('choosing another referent invalidates the old decision', t => {
  const ui = mount(t), { press, click, text, el, type } = ui
  press('New argument'); press('From text')
  type('textarea', 'Iris reads books. Mae reads books. Therefore she reads books.')
  press('Review formulas')
  const path = '[data-binding=R] '
  click(path + '[data-choice=P]')
  assert.equal(text('.preview'), 'Conclusion follows')
  selectValue(ui, path + 'select', 'Q')
  assert.equal(el('.binding-foot .primary').disabled, true)
  click(path + '[data-choice=Q]')
  press('Use formulas')
  assert.equal(el('#formula2').value, 'Q')
  press('Analyze argument')
  assert.equal(text('.notation .math'), 'P,  Q  ∴  Q')
})

test('manual alignment is available even if there were no suggested matches', t => {
  const ui = mount(t), { press, type, click, text } = ui
  press('New argument'); press('From text')
  type('textarea', 'The ground is wet. Therefore the pavement is damp.')
  press('Review formulas'); press('Review statement links')
  click('[data-binding=Q] [data-choice=P]')
  press('Use formulas'); press('Analyze argument')
  assert.equal(text('.status'), 'Valid')
  assert.equal(text('.notation .math'), 'P  ∴  P')
})

test('a rejected quantifier leaves the source intact and offers explicit example selection', t => {
  const ui = mount(t), { press, type, el, text } = ui
  press('New argument'); press('From text')
  const s = 'Every plank has been replaced. Therefore it is a different ship.'
  type('textarea', s); press('Review formulas')
  assert.match(text('.error'), /Quantifier/)
  assert.equal(el('textarea').value, s)
  selectValue(ui, '.preset-fallback select', '12')
  press('Use example')
  assert.equal(el('.arg-name').value, 'The ship of Theseus')
  assert.equal(el('#formula3').value, 'R → Q')
  press('Cancel')
  assert.equal(text('.case-name'), 'Socrates and authority')
})

test('every bilingual case goes through the compiled editor and its review gate', t => {
  const ui = mount(t), { press, type, el, d, text, click } = ui
  const rows = require('./bilingual.json')
  let zh = false
  function normalized(formula) {
    const ids = new Map()
    return formula.replace(/\s/g, '').replace(/[P-Y]/g, k => {
      if (!ids.has(k)) ids.set(k, String(ids.size))
      return ids.get(k)
    })
  }
  for (const row of rows) {
    if ((row.lang === 'zh') !== zh) { press(zh ? 'EN' : '中文'); zh = !zh }
    press(zh ? '新建论证' : 'New argument')
    press(zh ? '从文本转换' : 'From text')
    type('textarea', row.text)
    press(zh ? '核对公式' : 'Review formulas')
    if (row.reject) {
      assert.match(text('.error'), /Quantifier|量词/)
      press(zh ? '取消' : 'Cancel')
      continue
    }
    if (row.choices) {
      assert.ok(d.querySelectorAll('.binding-line mark').length >= 2, row.text)
      for (const [key, choice] of Object.entries(row.choices)) {
        assert.equal(el('.binding-foot .primary').disabled, true)
        click('[data-binding="' + key + '"] [data-choice="' + choice + '"]')
      }
      assert.equal(el('.binding-foot .primary').disabled, false)
      press(zh ? '采用公式' : 'Use formulas')
    }
    press(zh ? '分析论证' : 'Analyze argument')
    assert.equal(normalized(text('.notation>.math')), normalized(row.expected), row.text)
  }
})
