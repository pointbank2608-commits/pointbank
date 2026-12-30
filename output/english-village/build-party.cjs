// Build the portable sample. Only the loopback companion uses public app connection settings.
const fs=require('node:fs'),path=require('node:path'),{gzipSync}=require('node:zlib')
const root=__dirname,app=path.resolve(root,'../../app')
const read=name=>fs.readFileSync(path.resolve(root,name),'utf8')
const write=(name,data)=>fs.writeFileSync(path.join(root,name),data)
const jiti=require(path.join(app,'node_modules/jiti')).createJiti(__filename,{fsCache:false})
const {library,getBank,topicName}=jiti(path.join(app,'src/components/grammar/practice/bank.ts'))
const groups=new Map(library.map(u=>[u.id,{id:u.id,area:u.area,name:topicName(u.id),rows:[]}]))
for(const q of getBank().bank){
 const rows=groups.get(q.topic)?.rows
 if(!rows||q.mode!=='pick'||q.art||!q.stem||!q.choices?.includes(q.answer))continue
 if(q.choices.length<2||q.choices.length>4||new Set(q.choices.map(x=>x.trim().toLowerCase())).size!==q.choices.length)continue
 if(rows.some(r=>r.text===q.stem&&r.title===q.title))continue
 rows.push({title:q.title,text:q.stem,level:q.level,answer:q.answer,options:q.choices,hint:q.why||q.answer})
}
const topics=[...groups.values()]
if(topics.some(t=>!t.rows.length))throw Error('Missing playable grammar topic')
const compressed=gzipSync(JSON.stringify(topics)).toString('base64')
write('party-bank.js',"const partyBankData='"+compressed+"'\n")
const envFile=process.env.COAST_APP_ENV||path.join(app,'.env.local')
const cfg=fs.existsSync(envFile)?require('node:util').parseEnv(read(envFile)):{}
const url=process.env.VITE_SUPABASE_URL||cfg.VITE_SUPABASE_URL
const key=process.env.VITE_SUPABASE_ANON_KEY||cfg.VITE_SUPABASE_ANON_KEY
let connection=null
if(url?.startsWith('https://')&&key){
 if(!(key.startsWith('sb_publishable_')||JSON.parse(Buffer.from(key.split('.')[1],'base64url')).role==='anon'))throw Error('Only public client settings are allowed')
 connection={url,key}
}
const coast=path.join(app,'scripts/coast-live')
if(connection){
 const files=[path.join(app,'node_modules/@supabase/supabase-js/dist/umd/supabase.js'),path.join(coast,'library.js'),path.join(coast,'shelf.js')]
 write('party-local.js',files.map(read).join('\n;\n')+'\n;window.partyConnection='+JSON.stringify(connection)+';\n')
}else write('party-local.js','window.partyConnection=null;')
let x=read('party.html')
x=x.replace('<link href="party-settings.css" rel="stylesheet">',()=>'<style>'+read('party-settings.css')+'</style>')
const css=read('party.css').replace('jua.woff2','data:font/woff2;base64,'+fs.readFileSync(path.join(root,'jua.woff2')).toString('base64'))
x=x.replace('<link href="party.css" rel="stylesheet">',()=>'<style>'+css+'</style>')
x=x.replace(/<script src="(.+?\.js)"><\/script>/g,(_,n)=>'<script>'+read(n).replace(/<\/script/ig,'<\\/script')+'</script>')
x+='\n<!--\n'+['LICENSE-three','LICENSE-jua'].map(n=>read(n).replaceAll('--','- -')).join('\n')+'\n-->'
write('village-party.html',x)
// The lesson frame uses the teacher's existing session through its parent, never party-local.js.
const bridge=read(path.join(coast,'library.js'))+'\n;'+read('party-lesson.js')
const lessonPage=x.replace('</body>',()=>'<script>'+bridge.replace(/<\/script/ig,'<\\/script')+'</script></body>')
fs.writeFileSync(path.join(app,'public/village-party.html'),lessonPage)
console.log({topics:topics.length,questions:topics.reduce((s,t)=>s+t.rows.length,0),personalConnection:!!connection})
