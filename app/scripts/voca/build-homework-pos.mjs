// Rebuild with WORDNET_DIR pointing at the same WordNet 3.0 files as build-ttukttak.py.
// Only spelling + POS are indexed. No academy data or example sentences are included.
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const source=process.env.WORDNET_DIR;
if (!source) throw Error('Provide WORDNET_DIR with the Princeton WordNet 3.0 index files');
const app=fileURLToPath(new URL('../../',import.meta.url));
const dir=join(app,'src/data/homeworkPos');
const license=readFileSync(join(app,'public/voca/LICENSES.txt'),'utf8').replaceAll('\r','').split('\nIPA Dictionary')[0].trim();
if (!license.includes('WordNet 3.0 Copyright')) throw Error('Missing WordNet license');
const bits=new Map();
for (const [ext,pos] of [['noun','n'],['verb','v'],['adj','a'],['adv','r']]) {
  for (const line of readFileSync(join(source,'index.'+ext),'utf8').split('\n')) {
    const word=line.split(' ',1)[0];
    if (/^[a-z]+(?:-[a-z]+)*$/.test(word)) bits.set(word,(bits.get(word)??'')+pos);
  }
}
if (bits.size<80000) throw Error('Incomplete WordNet indexes');
mkdirSync(dir,{recursive:true});
const shards={};
for (const word of [...bits.keys()].sort()) {
  const key=Math.floor((word.charCodeAt(0)-97)/4);
  const groups=shards[key]??={};
  (groups[bits.get(word)]??=[]).push(word);
}
for (const [key,groups] of Object.entries(shards)) {
  const entries=Object.fromEntries(Object.entries(groups).map(([pos,words])=>[pos,words.join(' ')]));
  writeFileSync(join(dir,key+'.json'),JSON.stringify({license,entries},null,2)+'\n');
}
console.log(bits.size+' single words, '+Object.keys(shards).length+' sections');
