import {build} from 'vite'
import {readFile,writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import {bank,types,levels,recommended} from '../../src/components/grammar/practice/questions.mjs'

assert.equal(bank.length,40)
assert.equal(new Set(bank.map(q=>q.stem)).size,40)
for(const type of types)assert.equal(bank.filter(q=>q.type===type).length,5)
for(const l of levels)assert.equal(bank.filter(q=>q.level===l).length,10)
for(const q of bank){
  assert.ok(q.title&&q.stem&&q.why&&q.answer&&q.level&&q.type)
  if(q.choices){
    assert.equal(q.choices.length,new Set(q.choices).size)
    assert.equal(q.notes.filter(n=>!n).length,1)
    assert.equal(q.choices[q.notes.indexOf('')],q.answer)
  }
  if(q.parts)assert.equal(q.parts.join(' '),q.answer)
}
assert.deepEqual([...new Set(recommended.map(id=>bank[id-1].type))].length,5)
console.log('Verified 40 items, 8 types, 4 levels and per-choice explanations.')
const root=fileURLToPath(new URL('.',import.meta.url))
const result=await build({root,configFile:false,oxc:{jsx:{runtime:"automatic"}},publicDir:false,build:{write:false,assetsInlineLimit:200000,cssCodeSplit:false,rollupOptions:{input:root+'main.jsx'}}})
const js=result.output.find(x=>x.type==='chunk').code
const css=result.output.find(x=>x.fileName.endsWith('.css')).source
const page=(await readFile(root+'index.html','utf8')).replace('</head>',()=>'<style>'+css+'</style></head>').replace(/<script.*?<\/script>/,()=>'<script>'+js.replaceAll('</script','<\\/script')+'</script>')
assert.ok((page.match(/data:image\/svg\+xml/g)||[]).length>=4)
await writeFile(process.argv[2],page)
