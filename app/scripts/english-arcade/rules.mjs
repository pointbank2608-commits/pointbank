export const decks={
 '바다 동물':'crab 꽃게,whale 고래,turtle 거북이,seahorse 해마,shark 상어,dolphin 돌고래,octopus 문어,seal 물개',
 '기본 동사':'jump 뛰어오르다,swim 수영하다,sing 노래하다,dance 춤추다,walk 걷다,run 달리다,read 읽다,write 쓰다',
 '반대말':'big 큰,small 작은,hot 뜨거운,cold 차가운,slow 느린,fast 빠른,long 긴,short 짧은',
 '과거형':'go went,see saw,make made,eat ate,ride rode,drink drank,meet met,write wrote'
}
export const pairs=text=>text.split(/[\n,]/).filter(s=>s.trim()).map(s=>s.trim().split(/\s+(.+)/).slice(0,2))
export function valid(rows){
 return rows.length>=4&&rows.every(([a,b])=>a&&b&&a.length<=18&&b.length<=28)&&
 [0,1].every(k=>new Set(rows.map(r=>r[k].toLowerCase())).size===rows.length)
}
export function mix(arr){
 const a=arr.slice()
 for(let i=a.length-1;i>0;i--){
  const j=Math.floor(Math.random()*(i+1))
  ;[a[i],a[j]]=[a[j],a[i]]
 }
 return a
}
export function quiz(deck){
 return mix(deck).map(([word,answer,sourceIndex])=>({sourceIndex,stem:word,answer,title:'짝이 되는 말을 골라요',choices:mix([answer,...mix(deck.map(r=>r[1]).filter(v=>v!==answer)).slice(0,3)]),why:word+' → '+answer}))
}
export const paths={4:15,7:19,22:33,17:5,24:2,34:14}
export function xy(p){
 const row=Math.floor((p-1)/6), col=(p-1)%6
 return [50+100*(row%2?5-col:col),550-100*row]
}
export function move(p,n){
 const tile=Math.min(36,p+n)
 return {tile,to:paths[tile]||tile}
}
