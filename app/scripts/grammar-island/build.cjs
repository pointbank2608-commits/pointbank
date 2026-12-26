// Build the preview and an optional portable copy without remote scripts or fonts.
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8')

// Use the same renderer, rotation math and animation as TwoDice.
function sharedDie() {
  const src = ['diceMotion', 'roundedDie'].map(name => read('../../src/lib/' + name + '.ts')).join('\n')
  const {outputText} = ts.transpileModule(src, {
    compilerOptions: {target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS}
  })
  return 'const islandDie = (() => { const exports = {};\n' + outputText + '\nreturn exports })()'
}
function build() {
  const css = read('../../src/components/clay-dice.css') + '\n' + read('style.css').replace(/url\('([^']+)'\)/g, (_,f) =>
    'url(data:' + (f.endsWith('.webp')?'image/webp':'font/woff2') + ';base64,' + fs.readFileSync(path.join(__dirname,f)).toString('base64') + ')')
  const html = read('template.html')
    .replace('<head>', () => '<head><!--' + read('LICENSE-jua') + '-->')
    .replace('<link rel="stylesheet" href="style.css">', () => '<style>' + css + '</style>')
    .replace(/<script src="([^"]+)"><\/script>/g, (_,f) => '<script>' + (f==='die.js'?sharedDie():read(f)) + '</script>')
  fs.writeFileSync(path.join(__dirname, 'index.html'), html)
  return html
}
module.exports = build
if (require.main === module) {
  const html = build()
  if (process.argv[2]) fs.writeFileSync(process.argv[2], html)
}
