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
  press('Examples'); click('.case:last-child>button')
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
