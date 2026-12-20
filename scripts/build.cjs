// Emit ordinary CommonJS for Node tests and a self-contained browser artifact.
// The only external modules in the browser are React and ReactDOM.
const fs = require('node:fs')
const ts = require('typescript/lib/typescript.js')
const path = require('node:path')
process.chdir(path.resolve(__dirname, '..'))
const config = ts.readConfigFile('tsconfig.json', ts.sys.readFile)
const opts = ts.parseJsonConfigFileContent(config.config, ts.sys, process.cwd())
const program = ts.createProgram(opts.fileNames, opts.options)
const out = {}
const emitted = program.emit(undefined, (filename, code) => {
  fs.mkdirSync(path.dirname(filename), { recursive: true })
  fs.writeFileSync(filename, code)
  out['./' + path.basename(filename, '.js')] = code
})
const issues = [...opts.errors, ...ts.getPreEmitDiagnostics(program), ...emitted.diagnostics]
if (issues.length) {
  console.error(ts.formatDiagnosticsWithColorAndContext(issues, {
    getCurrentDirectory: process.cwd, getCanonicalFileName: f => f, getNewLine: () => '\n'
  }))
  process.exit(1)
}
const read = file => fs.readFileSync(file, 'utf8')
const modules = Object.keys(out).sort().map(id =>
  JSON.stringify(id) + ': function(exports,require){\n' + out[id] + '\n}'
).join(',\n')
const js = [
  '/*\n' + read('THIRD-PARTY.txt') + '\n*/',
  read('node_modules/react/umd/react.production.min.js'),
  read('node_modules/react-dom/umd/react-dom.production.min.js'),
  `(function(){
    const cache = {react:window.React,'react-dom':window.ReactDOM};
    const files={${modules}};
    function load(key) {
      if (!cache[key]) { cache[key]={}; files[key](cache[key],load); }
      return cache[key];
    }
    load('./app');
  }());`
].join('\n;\n')
const html = read('src/template.html').replace('/*css*/', () => [read('src/styles.css'), read('src/explore.css'), read('src/bindings.css')].join('\n'))
  .replace('/*app*/', () => js.replace(/<\/script/gi, '<\\/script'))
fs.writeFileSync('index.html', html)
console.log('Compiled index.html (' + Math.round(Buffer.byteLength(html) / 1024) + ' KiB)')
