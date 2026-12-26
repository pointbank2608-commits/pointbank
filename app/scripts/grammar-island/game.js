'use strict'
const $=id=>document.getElementById(id)
const modal=$('popup')
const icon=id=>'<svg class="icon" aria-hidden="true"><use href="#'+id+'"/></svg>'
const pic=id=>'<i aria-hidden="true" class="pic p'+id+'" style="--col:'+id%4+';--row:'+Math.floor(id/4)+'"></i>'
const teams=[
 {name:'여우',face:0,color:'#ff7613',dark:'#a83c07',light:'#ffe9c9'},
 {name:'토끼',face:1,color:'#ed4d89',dark:'#b22162',light:'#ffe3f2'},
 {name:'거북이',face:8,color:'#13ad64',dark:'#087950',light:'#d6ffdf'},
 {name:'치타',face:9,color:'#366efe',dark:'#174bb5',light:'#d9edff'}]
const colors=t=>'--color:'+t.color+';--light:'+t.light+';--dark:'+t.dark
const {DICE_FACES,DICE_ROLL_MS,nextDiceRotation,drawRoundedDie}=islandDie
const bank = window.bankGame
const questionAt = i => bank ? bank.cards[i-1] : question(state.topic,plan[i])
const subject = () => bank ? bank.title : subjects[state.topic]
function escapeText(value){
 const span=document.createElement('span')
 span.textContent=value
 return span.innerHTML
}
function observe(action){
 if(bank&&!preview&&state.phase==='task')bank.observe(action,state.positions[state.turn]-1)
}
function bankPrompt(q){
 const choices=q.choices.map((item,i)=>'<span>'+(q.mode==='pick'?'<b>'+(i+1)+'</b> ':'')+escapeText(item)+'</span>').join('')
 return '<div class="bank-prompt"><div class="task">'+escapeText(q.title)+'</div>'+
  (q.illustration?'<img src="'+q.illustration+'" alt="문제 그림">':'')+
  '<div class="prompt">'+escapeText(q.stem)+'</div>'+
  '<div class="bank-options '+(q.mode==='pick'?'pick':'order')+'">'+choices+'</div></div>'
}
const shown=()=>modal.open
const past=[],future=[]
let state, preview=0, busy=false, audio, sound=true,notice,plan
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))
function beep(pitch=450,duration=.08){
 if(!sound||!window.AudioContext)return
 audio??=new AudioContext()
 if(audio.state==='suspended')audio.resume()
 const node=audio.createOscillator(),vol=audio.createGain(),now=audio.currentTime
 node.frequency.value=pitch;node.frequency.exponentialRampToValueAtTime(pitch*1.5,now+duration)
 vol.gain.value=.065;vol.gain.exponentialRampToValueAtTime(.0001,now+duration)
 node.connect(vol);vol.connect(audio.destination);node.start();node.stop(now+duration)
}
function start(topic=0,count=2,last=17){
 state={topic,count,last,turn:0,positions:Array(count).fill(0),right:Array(count).fill(0),phase:'ready',roll:5,from:0,hint:0,revealed:false,retried:false}
 plan=last===17?Array.from({length:18},(_,i)=>i):[0,1,2,3,4,6,7,8,9,11,15,17]
 past.length=future.length=0;busy=false;preview=0
 $('message').hidden=true;modal.close();board();render()
}
function save(){past.push(structuredClone(state));future.length=0}
function restore(src,dst){
 if(busy||!src.length)return
 dst.push(structuredClone(state));state=src.pop()
 preview=0;modal.close();$('message').hidden=true;render()
}
function tool(id,label,action,off=false,extra=''){
 return '<button title="'+label+'" aria-label="'+label+'" class="round" onclick="'+action+'" '+(off?'disabled':'')+' '+extra+'>'+icon(id)+'</button>'
}
function toolbar(){
 $('tools').innerHTML=tool('undo','되돌리기','restore(past,future)',busy||!past.length)+
 tool('undo','다시 실행','restore(future,past)',busy||!future.length,'style="transform:scaleX(-1)"')+
 tool('info','게임 방법','rules()',busy)+tool(sound?'sound':'mute',sound?'소리 끄기':'소리 켜기','sound=!sound;beep();toolbar()')+
 tool('gear','게임 설정','options()',busy)+tool('screen',document.fullscreenElement?'전체 화면 종료':'전체 화면','full()')
}
async function full(){try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{message('브라우저의 전체 화면 키를 사용해 주세요.')}}
document.addEventListener('fullscreenchange',toolbar)
function message(str,ms=1680){
 clearTimeout(notice);$('message').innerText=str;$('message').hidden=false
 notice=setTimeout(()=>$('message').hidden=true,ms)
}
function xy(i){
 const col=i%6,row=Math.floor(i/6),n=row%2?5-col:col
 return [9.7+11.15*n,(state.last===17?41.4:37)-row*(state.last===17?12.86:17.9)+[.16,-.35,.1,-.18,.26,-.1][n]]
}
const bonus=i=>plan[i]===8?2:[3,13].includes(plan[i])?1:0
function board(){
 const {last}=state
 $('subject').innerText=subject()
 if(bank)$('subject').parentNode.title=subject()
 const pts=plan.map((_,i)=>xy(i).map(x=>x*10).join(',')).join(' ')
 let path='<svg class="road" viewBox="0 0 1000 562.5" aria-hidden="true">'+[['#d19042',39],['#fff3b4',35],['#ffd87b',30],['#e9ac4c',3]].map(([c,w])=>'<polyline points="'+pts+'" fill="none" stroke="'+c+'" stroke-width="'+w+'" stroke-linejoin="round" '+(w===3?'stroke-dasharray="5 6"':'')+'/>').join('')
 let tiles=''
 plan.forEach((id,i)=>{
  const [x,y]=xy(i)
  if(i){
   const [a,b]=xy(i-1),angle=y-b<-3?-90:x>a?0:180
   path+='<path d="M-4 -7 L3 0 -4 7" transform="translate('+((x+a)*5)+' '+((y+b)*5)+') rotate('+angle+')" fill="none" stroke="#b27230" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>'
  }
  const q=i?questionAt(i):null,step=bonus(i)
  const type=i===0?'start':i===last?'finish':step===2?'rocket':step?'chest':''
  const label=!i?'출발':i===last?'도착':step?'+'+step+'칸':q.label
  const image=i===last?15:step===2?3:step?2:q?.art[0]
 const caption=i?i+'번 칸 · '+escapeText(label).replaceAll('"','&quot;')+' · 문제 미리보기':'출발 · 게임 방법'
  tiles+='<button class="tile '+type+'" title="'+caption+'" aria-label="'+caption+'" onclick="'+(i?'peek('+i+')':'rules()')+'" style="left:'+x+'rem;top:'+y+'rem">'+
  (i&&i!==last?'<b>'+i+'</b>':'')+(i?pic(image):'')+'<span class="'+(label.length>=8?'long':'')+'">'+escapeText(label)+'</span></button>'
 })
 $('route').innerHTML=path+'</svg>'+tiles
 $('pieces').innerHTML=state.positions.map((v,i)=>'<div class="pawn" id="team'+i+'" style="'+colors(teams[i])+'">'+pic(teams[i].face)+'</div>').join('')
 $('guide').innerHTML=icon('info')+' 칸을 누르면 문제를 미리 볼 수 있어요'
}
function pawns(){
 const {positions,turn}=state
 positions.forEach((p,i)=>{
  const here=positions.map((pos,k)=>pos===p?k:-1).filter(k=>k>=0),n=here.length,j=here.indexOf(i)
  const el=$('team'+i),[x,y]=xy(p)
  const dx=n===1?0:n===2?(j-.5)*3.8:((j%2)-.5)*3.55
  const dy=n>2?(Math.floor(j/2)-.5)*2.88:0
  el.style.left=(x+dx)+'rem';el.style.top=(y+dy-(p?1.58:n>2?1.39:1.04))+'rem';el.style.scale=n<=1?'1':n===2?'.81':'.58'
  el.className='pawn'+(i===turn?(busy?' moving':' current'):'')
 })
}
const dieContext=$('face').getContext('2d')
function drawDie(rotation){
 // Keep the numbered face readable while showing a little of the top and side.
 const view=new DOMMatrix().rotate(0,0,-5).rotate(-13,-15,0)
 drawRoundedDie(dieContext,view.multiply(rotation),'white')
}
function die(num){
 const {rx,ry}=DICE_FACES[num]
 drawDie(new DOMMatrix().rotateAxisAngle(1,0,0,rx).rotateAxisAngle(0,1,0,ry))
 $('cube').setAttribute('aria-label','주사위 눈 '+num)
}
async function toss(from,value){
 const scene=$('die'),driver=$('spin'),dir=state.turn%2?-1:1
 const start=DICE_FACES[from],end=nextDiceRotation(start,value,dir)
 scene.style.cssText='--td-duration:'+DICE_ROLL_MS+'ms;--td-drift:'+(-7*dir)+'px;--td-tilt:'+(14*dir)+'deg;'+
  '--td-from-rx:'+start.rx+'deg;--td-from-ry:'+start.ry+'deg;--td-rx:'+end.rx+'deg;--td-ry:'+end.ry+'deg'
 $('cube').setAttribute('aria-label','주사위 굴리는 중')
 scene.classList.add('is-rolling')
 const spin=driver.getAnimations()[0]
 if(spin){
  let frame,beat=0
  const taps=[0,.13,.28,.47,.64,.93]
  function draw(){
   drawDie(new DOMMatrixReadOnly(getComputedStyle(driver).transform))
   const progress=spin.currentTime/DICE_ROLL_MS
   if(progress>=taps[beat]){
    beep(185+beat*18,.05)
    while(progress>=taps[beat])beat++
   }
   frame=requestAnimationFrame(draw)
  }
  draw()
  // Reduced motion may cancel the animation during a throw.
  try{await spin.finished}catch(error){if(error.name!=='AbortError')throw error}
  finally{cancelAnimationFrame(frame)}
 }
 scene.classList.remove('is-rolling')
 die(value)
 beep(365,.10)
}
function scoreboard(){
 const {turn,last,count,positions}=state
 document.querySelector('aside').className=count===4?'four':''
 $('score').innerHTML='<div class="between">탐험 현황 <small>결승점 '+last+'칸</small></div>'+positions.map((p,i)=>{
  const t=teams[i]
  return '<div style="'+colors(t)+'" class="team '+(i===turn?'active':'')+'">'+pic(t.face)+'<div><div class="between">'+t.name+' 팀<small>'+(p===last?'도착':p+' / '+last+'칸')+'</small></div><div class="track"><div style="width:'+p/last*100+'%"></div></div></div></div>'
 }).join('')
}
function render(){
 toolbar();pawns();scoreboard();die(state.roll)
 const t=teams[state.turn],won=state.phase==='won'
 $('now').innerHTML='<span>'+t.name+' 팀</span> '+(won?'우승!':'차례')
 $('roll').innerHTML=won?'결과 보기':busy?'탐험 중…':icon('dice')+' 주사위 굴리기'
 $('roll').disabled=$('cube').disabled=$('subject').parentNode.disabled=busy
 if(state.phase==='task'&&!busy)challenge()
 if(won)win()
}
async function walk(target){
 let i=state.positions[state.turn],dir=Math.sign(target-i)
 while(i!==target){i+=dir;state.positions[state.turn]=i;beep(315+i*24);pawns();scoreboard();await sleep(238)}
}
async function roll(){
 if(busy||shown())return
 if(state.phase==='won')return win()
 if(state.phase==='task')return challenge()
 save();busy=true;$('message').hidden=true
 state.from=state.positions[state.turn];state.hint=0;state.revealed=false;state.retried=false
 render()
 const previous=state.roll
 state.roll=Math.floor(Math.random()*6)+1
 await toss(previous,state.roll)
 $('now').innerHTML='<span>'+teams[state.turn].name+' 팀</span> '+state.roll+' 나왔어요!'
 await sleep(430);await walk(Math.min(state.last,state.from+state.roll));await sleep(260)
 state.phase='task';busy=false;render();observe('shown')
}
function openPanel(content,short=false){
 modal.className=short?'short':''
 modal.innerHTML=content
 if(!shown())modal.showModal()
}
function closeBtn(){return tool('cross','닫기','dismiss()')}
function dismiss(){preview=0;modal.close();if(state.phase==='task')$('roll').innerText='문제 다시 열기'}
modal.addEventListener('cancel',e=>{e.preventDefault();dismiss()})
let sample
function peek(i){
 if(busy||shown())return
 preview=i;sample={hint:0,revealed:false,retried:false};challenge()
}
function challenge(){
 const i=preview||state.positions[state.turn],t=teams[state.turn],q=questionAt(i)
 const n=bonus(i),s=preview?sample:state
 const title=preview?'문제 미리보기':t.name+' 팀'
 const key=state.topic===0
 openPanel('<div class="between"><div class="row">'+(preview?'':pic(t.face))+'<h2 id="title">'+title+'</h2><span class="tag">'+i+'번 칸 · '+escapeText(bank?q.level+' · '+q.label:subject())+'</span>'+
 (n?'<span class="tag bonus">성공하면 +'+n+'칸</span>':i===state.last?'<span class="tag bonus">마지막 도전</span>':'')+'</div>'+closeBtn()+'</div>'+
 (bank?bankPrompt(q):'<div class="task">'+q.task+'</div><div class="art '+(key?'':'single')+'">'+
 (key?'<article>'+pic(q.art[0])+q.words[0]+'</article><strong>'+q.label+'</strong><article>'+pic(q.art[1])+q.words[1]+'</article>':pic(q.art[0])+'<strong>'+q.words[0]+'</strong>')+
 '</div><div class="prompt">'+q.prompt+'</div>')+'<div class="extra" id="aid" aria-live="polite"></div>'+
 '<div class="btns"><button id="hint" class="action" onclick="hint()"></button><button id="example" class="action" onclick="example()"></button>'+
 (preview?'<button class="action ok" onclick="dismiss()">지도 보기</button>':
 '<button class="action no" id="retry" onclick="retry()">'+(s.retried?'원래 위치로':'다시 도전')+'</button><button class="action ok" onclick="grade(true)">'+icon('tick')+' 성공</button>')+'</div>'+
 (preview?'<small>미리보기에서는 팀 위치와 차례가 바뀌지 않아요.</small>':'<button id="skip" '+(s.retried?'hidden':'')+' style="font-size:1.27rem;color:#475e81;padding:.4rem" onclick="grade(false)">이번 문제 넘기기 · 이전 위치로 돌아가요</button>'))
 aid()
}
function aid(){
 const s=preview?sample:state,q=questionAt(preview||state.positions[state.turn])
 $('aid').classList.toggle('reveal',s.revealed)
 $('aid').innerHTML=s.revealed?'<strong>'+escapeText(q.answer)+'</strong><small>'+escapeText(q.note)+'</small>':s.hint?'<small>'+(s.retried?'다시 도전 · ':'')+'힌트 '+s.hint+' / '+q.hints.length+'</small><strong>'+escapeText(q.hints[s.hint-1])+'</strong>':'<small>먼저 소리 내어 말해 보세요. 어려우면 힌트를 눌러요.</small>'
 $('hint').innerText='힌트 '+s.hint+' / '+q.hints.length;$('hint').disabled=s.hint===q.hints.length||s.revealed
 $('example').innerText=bank&&q.mode!=='write'?(s.revealed?'정답 닫기':'정답·해설'):(s.revealed?'예시 닫기':'예시 답안')
}
function hint(){const s=preview?sample:state;const q=questionAt(preview||state.positions[state.turn]);if(s.hint<q.hints.length){s.hint++;observe('hint')}aid()}
function example(){const s=preview?sample:state;s.revealed=!s.revealed;if(s.revealed)observe('revealed');aid()}
function retry(){
 if(state.retried)return grade(false)
 observe('submitted');$('skip').hidden=true;state.retried=true;state.revealed=false;hint();$('retry').innerText='원래 위치로'
}
async function grade(ok){
 if(busy||preview||state.phase!=='task')return
 if(ok)observe('submitted')
 save();modal.close();busy=true
 const i=state.positions[state.turn],n=bonus(i),who=teams[state.turn].name+' 팀'
 state.phase='ready';render()
 if(ok){
  state.right[state.turn]++;beep(690,.2)
  if(n){message(who+' 성공! '+(n===1?'보물 상자':'로켓')+' +'+n+'칸');await sleep(440);await walk(Math.min(state.last-1,i+n))}
  else message(who+' 성공! '+i+'번 칸에 도착했어요.')
 }else{
  message('다음에 다시 도전해요!');await walk(state.from)
 }
 if(ok&&i===state.last){state.phase='won';$('message').hidden=true}
 else state.turn=(state.turn+1)%state.count
 busy=false;render()
}
function options(){
 if(busy||shown())return
 const choice=(title,name,values,value)=>'<fieldset><legend>'+title+'</legend>'+values.map(([k,v])=>'<label><input type="radio" name="'+name+'" value="'+k+'" '+(value===k?'checked':'')+'><span>'+v+'</span></label>').join('')+'</fieldset>'
 openPanel('<div class="between"><h2 id="title">게임 설정</h2>'+closeBtn()+'</div><form id="opts">'+
 (bank?'<div>'+escapeText(subject())+' · '+bank.cards.length+'문제</div>':choice('연습할 문법','topic',subjects.map((name,i)=>[i,name]),state.topic))+
 choice('참가 팀','count',[[2,'2팀'],[3,'3팀'],[4,'4팀']],state.count)+
 (bank?'':choice('게임판 크기 · 출발과 도착 포함','last',[[11,'짧게 · 12칸'],[17,'기본 · 18칸']],state.last))+
 '<small>새로 시작하면 현재 팀 위치와 기록이 초기화돼요.</small><button class="gold">새 게임 시작</button></form>',true)
 $('opts').onsubmit=e=>{e.preventDefault();const o=new FormData(e.currentTarget);start(+o.get('topic'),+o.get('count'),bank?bank.cards.length:+o.get('last'))}
}
function rules(){
 if(busy||shown())return
 openPanel('<div class="between"><h2 id="title">보물섬 탐험 방법</h2>'+closeBtn()+'</div>'+
 '<ol class="notes"><li>팀별로 돌아가며 주사위를 굴려요. 말은 자동으로 이동해요.</li><li>도착한 칸의 문제를 보고 영어로 말해요. 막히면 힌트를 하나씩 열어요.</li><li>선생님이 예시를 확인하고 <b>성공</b> 또는 <b>다시 도전</b>을 눌러요. 넘기면 이동 전 위치로 돌아가요.</li><li>보물 상자에서 성공하면 한 칸, 로켓에서는 두 칸 더 이동해요.</li><li>결승점에 도착해 마지막 문제를 먼저 맞힌 팀이 이겨요.</li></ol><p>차례가 시작되기 전에 칸을 누르면 문제를 미리 볼 수 있어요. 위쪽 화살표로 이동과 판정을 되돌릴 수 있어요.</p><button class="gold" onclick="dismiss()">알겠어요</button>',true)
}
function win(){
 openPanel('<div class="between"><span class="tag">'+escapeText(subject())+'</span>'+closeBtn()+'</div>'+pic(15).replace('class="pic','class="pic prize')+'<h2 id="title">'+teams[state.turn].name+' 팀이 보물을 찾았어요!</h2><p>'+state.positions.map((p,i)=>teams[i].name+' 팀 · '+p+'칸 이동 · '+state.right[i]+'문제 성공').join('<br>')+'</p><div class="btns"><button class="action" onclick="dismiss()">지도 보기</button><button class="gold" onclick="start(state.topic,state.count,state.last)">한 판 더</button></div>',true)
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
 for(let k=0;k<55;k++){
  const bit=document.createElement('i');bit.className='confetti';bit.style.cssText='left:'+Math.random()*96+'vw;animation-delay:'+Math.random()+'s;background:'+['#ffb300','#ec4a74','#00d9b4','#8b60ff'][k%4];modal.append(bit);bit.onanimationend=()=>bit.remove()
 }}
}
if(bank)start(0,bank.teams,bank.cards.length)
else start()
