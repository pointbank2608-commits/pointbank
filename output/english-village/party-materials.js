'use strict'
const esc=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]))
const picked={word:[],grammar:[]}
const normalize=v=>v.trim().normalize('NFKC').toLowerCase().replace(/\s+/g,' ')
function distinctSets(kind,packs){
 const used=new Set(),meanings=new Set()
 return packs.map(p=>p.rows.filter(r=>{
   const key=kind==='word'?normalize(r[0]):normalize(r.title+' '+r.text)
   if(used.has(key)||kind==='word'&&meanings.has(normalize(r[1])))return false
   used.add(key)
   if(kind==='word')meanings.add(normalize(r[1]))
   return true
 }))
}
function selectionLabel(k){
 const list=picked[k]
 return list.length?list[0].label+(list.length>1?' 외 '+(list.length-1)+'개':''):defaultName[k]
}
const defaultName={word:'마을 기본 단어',grammar:'기초 문법 종합'}
const kindAt=i=>mode===2?(i%2?'grammar':'word'):mode===1?'grammar':'word'
// Count distinct playable pairs using the same filter as the actual deck.
// Replacing a selection starts with all its words, even in the picker preview.
let wordLimit=null
const actorCount=(n=humans)=>lesson?.qr&&n>1?Math.min(n,8):4
function questionPlan(sources=picked,limit=wordLimit,n=actorCount()){
 const capacity=mode===1||!sources.word.length?0:distinctSets('word',sources.word).flat().length
 let count=rounds*5
 if(byCoins){
   // Estimate the leader's net pace including other players' turns.
   const pace=(rewards.differential?2+3/n:4)+(rewards.draw?2/rewards.threshold:0)+(rewards.streak ? .18 : 0)
   const paid=Math.ceil(coinGoal/pace)
   count=paid+Math.floor((paid-1)/n)
 }else if(capacity){
   count=Math.min(capacity,limit??capacity)*(mode===2?2:1)
 }
 const word=mode===0?count:mode===2?Math.ceil(count/2):0
 return {capacity,count,word,grammar:count-word,scaled:!!capacity&&!byCoins}
}
const needed=kind=>questionPlan()[kind]
const planText=plan=>mode===2?'단어 '+plan.word+' + 문법 '+plan.grammar+' · 총 '+plan.count+'문제':'1인당 '+plan.count+'문제'
const quizSeconds=()=>area===4?18:14
const diceSpinMs=1160,diceHoldMs=1200
function estimate(sources=picked,plan=questionPlan(sources),n=actorCount(),devices=lesson?.seats?.length??humans){
 // Wall-clock model in seconds. Retries replace regular questions within the chosen count.
 let seconds=0
 const {count}=plan
 const itemRate=rewards.supplies ? .8 : .62
 const loads={}
 for(const k of ['word','grammar']){
   const pack=sources[k]
   loads[k]=pack.length?pack.reduce((a,p)=>a+p.load,0)/pack.length:(k==='grammar'?31:8)
 }
 for(let i=0;i<count;i++){
   const team=i%(n+1),coop=team===n,kind=kindAt(i)
   const reading=loads[kind]
   const response=Math.min(coop?18:14,(kind==='grammar'?6:4)+Math.min(4,reading/30)+(devices-1)*1.15)
   const movement=coop?1.85:(team<humans?5.2+3.4:1.1)+(diceSpinMs+diceHoldMs)/1000+4.1*.285+1.72+(itemRate*(1.57+1.18+(humans*.46+.6)))
   // Six shops on 75 squares. Estimate occasional meetings, not extra quiz turns.
   const events=coop?0:6/75*(team<humans?6:1.5)+(duels?.16*(.68+.5*2.1):0)
   seconds+=movement+response+events+(coop?3.6:3)+.34
 }
 // A draw takes 2.95s. Assume 70% correct on other teams' turns.
 if(rewards.draw){
   const perPlayer=Math.max(0,(count-Math.floor(count/(n+1)))*(n-1)/n-1)
   seconds+=2.95*n*Math.floor(perPlayer*(rewards.streak ? .8 : .7)/rewards.threshold)
 }
 // About one quarter of turns may be familiar on a second attempt.
 if(!repeatMode)seconds-=Math.floor((plan.scaled?plan.grammar:count)/4)*1.6
 const total=Math.round(seconds/5)*5
 return total<60?total+'초':Math.floor(total/60)+'분'+(total%60?' '+total%60+'초':'')
}
function packFrom(kind,id,label,rows){
 const load=rows.reduce((n,r)=>n+(kind==='word'?(r[0].length+r[1].length)/2:r.text.length+r.options.join('').length*.4),0)/rows.length
 return {kind,id,label,rows,load}
}
function personalPack(raw){
 const kind=raw.category
 const rows=kind==='word'?raw.rows:raw.rows.map(v=>({title:'내 문법 · 알맞은 답을 고르세요',text:v.q,answer:v.a,options:[v.a,v.b,v.c].filter(Boolean),hint:v.why||v.a}))
 return packFrom(kind,raw.id,raw.label,rows)
}
function durationBar(plan){return '<div class="estimate" aria-live="polite">'+ico('timer')+' 예상 게임 시간 <strong>약 '+estimate(picked,plan)+'</strong></div>'}
function sourceControls(plan=questionPlan()){
 const rows=['word','grammar'].filter(k=>plan[k])
 const many=rows.some(k=>picked[k].length>plan[k])
 const short=rows.some(k=>picked[k].length&&distinctSets(k,picked[k]).flat().length<plan[k])
 return '<div class="materials">'+rows.map(k=>{
   const p=picked[k]
   return '<button class="sourcePick" data-source="'+k+'"><span>'+(k==='word'?'내 단어장':'문법 선택')+(p.length?' '+p.length:'')+'</span><strong>'+esc(selectionLabel(k))+'</strong><b>›</b></button>'
 }).join('')+
 '<div class="timing">'+(many?'문제 수보다 자료가 많아 일부만 나와요.':short?'자료가 적어 한 바퀴 뒤 다시 출제해요.':plan.scaled?'단어는 한 번씩 출제 · 종료 후 복습 시간 제외':byCoins?'정답률과 코인 사용량에 따라 달라요.':'응답 속도에 따라 달라요. 종료 후 복습 제외')+'</div></div>'
}
function newDeck(){
 const result={}
 for(const k of ['word','grammar'])if(needed(k)&&picked[k].length){
   const sets=distinctSets(k,picked[k]).filter(a=>a.length)
   result[k]={sets,pool:sets.flat(),queue:[],last:null}
 }
 return result
}
function fromDeck(deck,kind){
 if(!deck.queue.length){
   const piles=deck.sets.map(shuffle)
   // Deal one per selected source before drawing a second from any source.
   while(piles.some(a=>a.length))for(const pile of shuffle(piles))if(pile.length)deck.queue.push(pile.pop())
   if(deck.queue[0]===deck.last)deck.queue.push(deck.queue.shift())
 }
 const row=deck.last=deck.queue.shift()
 if(kind==='grammar')return {...row,options:shuffle(row.options)}
 const reverse=area===3||area===4,correct=row[+!reverse]
 const distractors=shuffle(deck.pool.filter(other=>other!==row)).slice(0,3).map(other=>other[+!reverse])
 return {title:reverse?'뜻에 맞는 영어 고르기':'단어의 뜻 찾기',text:row[+reverse],answer:correct,options:shuffle([correct,...distractors]),hint:row.join(' = '),level:reverse?'기본':'기초'}
}

let cachedTopics,client,reader,connectionLoad,pickerId=0
async function bankTopics(){
 if(!cachedTopics){
   const bytes=Uint8Array.from(atob(partyBankData),c=>c.charCodeAt(0))
   const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
   cachedTopics=await new Response(stream).json()
 }
 return cachedTopics
}
async function connect(){
 if(client)return
 if(!['127.0.0.1','localhost'].includes(location.hostname))throw Error('내 자료는 선생님용 로컬 게임 주소에서 연결해 주세요.')
 if(!connectionLoad)connectionLoad=new Promise((resolve,reject)=>{
   const script=document.createElement('script');script.src='party-local.js'
   script.onload=resolve;script.onerror=()=>{connectionLoad=null;reject(Error('교사 연결 파일을 읽지 못했어요.'))}
   document.head.append(script)
 })
 await connectionLoad
 const config=window.partyConnection
 if(!config)throw Error('앱 연결 설정이 필요해요. 기본 자료와 문법 문제은행은 그대로 사용할 수 있어요.')
 client=window.supabase.createClient(config.url,config.key,{auth:{storage:sessionStorage,storageKey:'village-teacher-v1',detectSessionInUrl:false}})
}
async function identify(){
 const {data:{session}}=await client.auth.getSession()
 if(!session){reader=null;return false}
 const {data,error}=await client.from('profiles').select('id,academy_id,role').eq('id',session.user.id).maybeSingle()
 if(error||!data?.academy_id||!['teacher','owner','admin'].includes(data.role))throw Error('학원에 연결된 선생님 계정을 확인해 주세요.')
 reader=createReader(client,data)
 return true
}
function releaseMaterials(){
 for(const k of Object.keys(picked))picked[k]=picked[k].filter(p=>!p.id.startsWith('my:'))
 reader=null
}
function chooseMaterial(kind,draft=[...picked[kind]],tab=kind==='word'?'mine':'bank'){
 const id=++pickerId,grammar=kind==='grammar'
 const valid=()=>dialog.open&&id===pickerId
 const changed=()=>!grammar&&(draft.length!==picked.word.length||draft.some((p,i)=>p!==picked.word[i]))
 const previewPlan=()=>questionPlan({...picked,[kind]:draft},changed()?null:wordLimit)
 paused=true
 dialog.innerHTML='<section class="shelf"><div class="shelfTop"><h2>'+(grammar?'문법 선택':'내 단어장')+'</h2><button id="closeShelf">취소</button></div>'+
   (grammar?'<div class="choices"><button id="bankTab" aria-pressed="'+(tab==='bank')+'">문법 문제은행</button><button id="myTab" aria-pressed="'+(tab==='mine')+'">내 문법</button></div>':'')+
   '<div id="selection"></div><div id="libraryBody">자료를 불러오는 중…</div><p role="alert" id="libraryError"></p><div id="account"></div><div class="shelfFoot"><button id="basePack">기본 자료로</button><button id="applyPacks" class="btn">선택 완료</button></div></section>'
 if(!dialog.open)dialog.showModal()
 const body=$('libraryBody'),error=$('libraryError')
 const fail=e=>{if(valid()){error.textContent=e.code?'연결 상태와 계정 권한을 확인해 주세요.':e.message||'자료를 읽지 못했어요.'}}
 const close=()=>{pickerId++;dialog.close()}
 let redraw=()=>{}
 const chosen=key=>draft.some(p=>p.id===key)
 function remove(key){const index=draft.findIndex(p=>p.id===key);if(index>=0)draft.splice(index,1);update()}
 function update(){
   if(!valid())return
   const summary=$('selection'),n=draft.length,total=distinctSets(kind,draft).flat().length
   const plan=previewPlan(),time=estimate({...picked,[kind]:draft},plan)
   summary.innerHTML='<div class="selectionInfo" aria-live="polite"><span>'+(n?'선택 '+n+'개 · 중복 제외 '+total+(grammar?'문항':'개'):'기본 · '+defaultName[kind])+'</span><strong>예상 시간 약 '+time+'</strong></div><div class="draftCount">'+(byCoins?'목표 '+coinGoal+'코인 · 예상 ':'')+planText(plan)+'</div>'
   const chips=document.createElement('div')
   chips.className='chips'
   for(const p of draft){
     const x=document.createElement('button');x.textContent=p.label+' ×';x.setAttribute('aria-label',p.label+' 빼기')
     x.onclick=()=>remove(p.id);chips.append(x)
   }
   summary.append(chips)
   $('applyPacks').textContent=n?n+'개 선택 완료':'기본 자료 사용'
   $('basePack').hidden=!n
   error.textContent=''
   redraw()
 }
 function add(pack){if(valid()&&!chosen(pack.id)){draft.push(pack);update()}}
 $('closeShelf').onclick=close
 $('applyPacks').onclick=()=>{if(changed())wordLimit=null;picked[kind]=draft;close();setup();sound()}
 $('basePack').onclick=()=>{draft.length=0;update()}
 update()
 if(grammar){
   $('bankTab').onclick=()=>chooseMaterial(kind,draft,'bank')
   $('myTab').onclick=()=>chooseMaterial(kind,draft,'mine')
 }
 function account(){
   $('account').innerHTML='<button id="disconnect">계정 연결 해제</button>'
   $('disconnect').onclick=async()=>{
     $('disconnect').disabled=true
     try{await client.auth.signOut({scope:'local'})}finally{
       sessionStorage.removeItem('village-teacher-v1')
       if(valid()){releaseMaterials();setup();close()}
     }
   }
 }
 function browse(list){
   const mine=tab==='mine'
   const areas=mine?[]:[...new Set(list.map(r=>r.area))]
   body.innerHTML='<div class="filters">'+(mine?'':'<select id="filterArea" aria-label="문법 영역"><option value="">전체 영역</option>'+areas.map(a=>'<option>'+esc(a)+'</option>').join('')+'</select>')+
    '<input type="search" id="findPack" aria-label="자료 검색" placeholder="'+(grammar?'can, 비교급, to부정사…':'단어장 이름 검색')+'"></div><div id="matchCount"></div><div id="packList"></div>'
   const filter=$('filterArea'),search=$('findPack'),box=$('packList')
   const norm=v=>v.toLowerCase().replace(/\s+/g,'')
   function draw(keep=false){
     const keys=search.value.trim().split(/\s+/).map(norm)
     const matched=list.filter(r=>(!filter?.value||filter.value===r.area)&&keys.every(key=>norm([r.area,r.group,r.name].join(' ')).includes(key)))
     $('matchCount').textContent=matched.length?'자료 '+matched.length+'개 · '+(byCoins?'예상 ':'이번 게임 ')+(grammar?'문법 ':'단어 ')+previewPlan()[kind]+'문제':list.length?'검색 결과가 없어요.':'이 계정에 저장된 자료가 없어요.'
     const top=keep===true?box.scrollTop:0;box.replaceChildren()
     for(const r of matched){
       const b=document.createElement('button')
       b.innerHTML='<span>'+esc(r.name)+'</span><small>'+esc(mine?r.group||'내 자료':r.area+' · '+r.rows.length+'문항')+'</small>'
       b.setAttribute('aria-pressed',String(chosen(r.id)))
       b.innerHTML+='<i>'+(chosen(r.id)?'−':'+')+'</i>'
       b.onclick=async()=>{
         if(chosen(r.id))return remove(r.id)
         if(!mine)return add(packFrom(kind,r.id,r.name,r.rows))
         box.inert=true;$('applyPacks').disabled=true;error.textContent='출제할 내용을 확인하고 있어요…'
         try{add(personalPack(await reader.read(r.id)))}catch(e){fail(e)}finally{box.inert=false;if(valid())$('applyPacks').disabled=false}
       }
       box.append(b)
     }
     box.scrollTop=top
   }
   redraw=()=>draw(true)
   if(filter)filter.onchange=draw
   search.oninput=draw;draw()
 }
 function login(){
   body.innerHTML='<form id="teacherForm"><h3>수업뚝딱 선생님 로그인</h3><p>이 탭에서만 내 자료를 연결해요. 다른 창에서 로그아웃될 수 있어요.</p>'+
    '<label>이메일<input type="email" autocomplete="username" required></label><label>비밀번호<input type="password" autocomplete="current-password" required></label><button class="btn">로그인하고 불러오기</button></form>'
   const form=$('teacherForm')
   form.onsubmit=async e=>{
     e.preventDefault();const [email,password,submit]=form.elements
     if(submit.disabled)return
     submit.disabled=true;error.textContent='연결하고 있어요…'
     try{
       const result=await client.auth.signInWithPassword({email:email.value.trim(),password:password.value})
       password.value=''
       if(result.error)throw Error('이메일과 비밀번호, 인터넷 연결을 확인해 주세요.')
       if(valid())chooseMaterial(kind,draft,'mine')
     }catch(e){fail(e)}finally{submit.disabled=false}
   }
 }
 async function load(){
   if(tab==='bank'){
     const topics=await bankTopics()
     if(valid())browse(topics)
     return
   }
   if(lesson?.materials){
     const records=await lesson.materials(kind)
     if(!valid())return
     reader={async read(id){
       const pack=gameLibrary.convert(records.find(r=>'my:'+kind+':'+r.id===id),grammar)
       if(pack.count<2)throw Error('서로 다른 보기로 출제할 수 있는 항목이 두 개 이상 필요해요.')
       return pack
     }}
     browse(records.map(r=>({id:'my:'+kind+':'+r.id,name:r.name||r.block?.focus?.title||r.block?.content?.name||'내 문법',group:r.group_name})))
     return
   }
   await connect()
   if(!valid())return
   if((await client.auth.getSession()).data.session&&valid())account()
   if(!await identify()){if(valid())login();return}
   if(!valid())return
   const list=await reader.list(kind)
   if(valid())browse(list)
 }
 load().catch(e=>{if(valid()){body.textContent='';fail(e)}})
}
