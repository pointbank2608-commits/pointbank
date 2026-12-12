import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createServer} from 'vite';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../../',import.meta.url));
const server=await createServer({root,configFile:false,logLevel:'error',appType:'custom',server:{middlewareMode:true,hmr:false,watch:null,ws:false},plugins:[{name:'no-network',enforce:'pre',load(id){if(id.replaceAll('\\','/').endsWith('/src/lib/supabase.ts'))return 'export const supabase={};';}}]});
try{
 const bank=JSON.parse(await fs.readFile(process.env.VOCA_BANK_FIXTURE,'utf8')).rows;
 const {buildSchoolWordBooks}=await server.ssrLoadModule('/src/lib/schoolWordBooks.ts');
 const {frequentMaterials}=await server.ssrLoadModule('/src/lib/homework/materialSources.ts');
 const books=buildSchoolWordBooks(bank),materials=frequentMaterials(bank);
 assert.deepEqual(books.map(b=>b.entries.length),[800,1200,3958]);assert.ok(books.every(b=>b.missing===0));
 const collection=new Set(books.flatMap(b=>b.entries.map(e=>e.id)));
 const source=JSON.parse(await fs.readFile(new URL('../../public/voca/ttukttak-v1.json',import.meta.url),'utf8'));
 assert.ok(source.items.every(c=>collection.has(c.id)));
 for(const b of books){assert.equal(new Set(b.entries.map(e=>e.id)).size,b.entries.length);assert.ok(materials.findIndex(m=>m.id===b.id)<3);}
 assert.equal(books[2].coreCount,1000);assert.equal(books[2].extensionCount,2958);
 assert.ok(materials.slice(3).every(m=>!m.essential));
 const about=source.items.find(c=>c.word==='about');assert.ok(about.senses.every(s=>s.pos==='전치사'));
 assert.ok(source.items.every(c=>c.senses.length&&c.example&&c.pos));
 console.log(JSON.stringify({school_books:books.map(b=>({title:b.title,count:b.entries.length,missing:b.missing})),covers_all_4110:true,duplicate_ids:0,sense_pos_verified:true}));
}finally{await server.close();}
