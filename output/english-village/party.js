'use strict'
const $=id=>document.getElementById(id)
const homeLink=$('gameHome')
homeLink.hidden=window.self!==window.top
homeLink.onclick=e=>{
 if(!['ready','end'].includes(phase)&&!window.confirm('게임을 끝내고 수업뚝딱 홈으로 이동할까요?'))e.preventDefault()
}
const icons={
 timer:'<circle cx="12" cy="14" r="8"/><path d="M12 6V2M9 2h6m3 5 2-2m-8 5v4l3 1"/>',
 trophy:'<path fill="#ffcc27" stroke="#eda017" d="M6 3h12v6q0 6-6 7-6-1-6-7zM6 5H2q0 7 6 7M18 5h4q0 7-6 7M12 16v4m-5 1h10"/>',
 volume:'<path d="M3 9v6h4l5 4V5L7 9Zm13-1q4 4 0 8m3-11q7 7 0 14"/>',
 mute:'<path d="M3 9v6h4l5 4V5L7 9Zm13 0 5 6m-5 0 5-6"/>',
 full:'<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>',
 pause:'<path stroke-width="5" d="M8 5v14M16 5v14"/>',
 play:'<path fill="currentColor" d="M6 4v16l13-8Z"/>',
 game:'<path fill="currentColor" d="M4 7q2-4 8-2 6-2 8 2l2 10q-1 5-6 0l-1-2H9l-2 3q-6 4-5-2Z"/><path d="M5 10h5M7.5 7.5v5M15 11h.2M18 8h.2" stroke="white" stroke-width="2"/>',
 star:'<path fill="currentColor" d="m12 2 3 6.5 7 1-5 5 1 7-6-3.3-6 3.3 1-7-5-5 7-1Z"/>',
 house:'<path d="m2 11 10-8 10 8M5 9v12h14V9m-9 12v-7h4v7"/>'
}
const ico=name=>'<svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.25" fill="none" stroke-linecap="round" stroke-linejoin="round">'+icons[name]+'</svg>'
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=ico(el.dataset.icon))
const castList=[
 {name:'토끼',tone:0xff4167,tint:'#ffccd9'},
 {name:'곰돌이',tone:0x1685ff,tint:'#b5e4ff'},
 {name:'냥이',tone:0xff9706,tint:'#ffdfa2'},
 {name:'판다',tone:0x06b798,tint:'#b6f5df'},
 {name:'멍이',tone:0x7354df,tint:'#d5c8ff'},
 {name:'아기용',tone:0x0085a4,tint:'#8fe9ee'},
 {name:'삐약이',tone:0xff6727,tint:'#ffeca0'},
 {name:'유니콘',tone:0xe448b5,tint:'#ffc7f7'}
]
// Player slots own the turn order, controls and scores. Heroes own their looks.
const startCell=(id,n)=>n===2?id*12:[0,6,12,18,24,26,27,39][id]
function playersFor(n){
 return castList.slice(0,n).map(({name,tone},id)=>({name,tone,id,hero:id,points:0,pos:startCell(id,n)}))
}
const people=playersFor(4)
function resizeParty(n){
 active=turn=0
 people.splice(0,people.length,...playersFor(n))
 initRound()
 world.syncParty?.()
}
function portrait(hero){
 const photo=world.portraits?.[hero]
 return photo?'<img class="avatar" alt="" src="'+photo.icon+'" style="background:'+castList[hero].tint+'">':''
}
const avatar=i=>portrait(people[i].hero)
function shuffle(list){
 let a=[...list]
 for(let i=a.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}
 return a
}
function sound(freq=520,stop=.09,to=freq){
 if(!sfx||!window.AudioContext)return
 ctx??=new AudioContext()
 if(ctx.state==='suspended')ctx.resume()
 const o=ctx.createOscillator(),g=ctx.createGain(),t=ctx.currentTime
 o.type='sine';o.frequency.setValueAtTime(freq,t);o.frequency.exponentialRampToValueAtTime(to,t+stop)
 g.gain.setValueAtTime(.069,t);g.gain.exponentialRampToValueAtTime(.0001,t+stop)
 o.connect(g);g.connect(ctx.destination);o.start(t);o.stop(t+stop)
}

const areas=['과일 시장','바닷가 역','마을 구조대','별빛 놀이공원','다 함께 축제']
const tiles=[0,1,2,3,1,0,2,0,1,3,0,2,1,3,2,0,1,3,0,2,3,1,3,2,3,1,0]
const changes=['등대에 불이 켜졌어요!','돛단배가 출항해요!','관람차가 돌아가요!','풍차가 돌아가요!','마을에 꽃이 피었어요!','꼬마 기차가 출발해요!','풍선이 떠올라요!','분수가 솟아올라요!','다리에 깃발이 펼쳐져요!','집집마다 불이 켜져요!','다리에 불이 들어와요!','별이 마을을 수놓아요!']
const islands=['바람성 섬','딸기 케이크 섬','눈꽃 섬','용암 섬']
const islandOf=i=>i<27?'햇살 항구':islands[Math.floor((i-27)/12)]
const lootSpots=[2,5,8,11,14,17,20,23,25]
const branches=[]
for(let n=0;n<4;n++){
 const base=tiles.length
 tiles.push(...[1,3,0,2,0,1,3,2,1,0,3,2].map(k=>(k+n)%4))
 lootSpots.push(base+2,base+5,base+8,base+10)
 branches.push([6*n,...Array.from({length:12},(_,i)=>base+i),6*n+3])
}
let loot=new Set(lootSpots),overview=false,boost=0,pickups=[],prize=[],surprise='',mates=[],mapBefore=''
function toggleMap(){
 if(dialog.open)return
 overview=!overview
 document.body.classList.toggle('overview',overview)
 $('allmap').textContent=overview?'돌아가기':'전체 지도'
 if(overview){
   mapBefore=$('float').innerHTML
   banner('<b>섬 5곳 · 75칸</b>　젤리 함정 · 상점 · 행운별 · 선물')
 }else banner(mapBefore)
}
$('allmap').onclick=toggleMap
$('labels').innerHTML=[...islands,'햇살 항구'].map((name,i)=>'<span data-isle="'+i+'">'+name+'</span>').join('')
const gear={
 splash:['물풍선','밀치기 · 2칸','<path fill="#55cfff" d="M12 2C3 10 2 19 12 19S21 10 12 2ZM12 19l-2 3h4z"/><path stroke="white" d="M8 13q0 2 2 2"/>'],
 trap:['젤리 함정','길목에 설치','<path fill="#ff84bb" d="M3 17l2-9q7-7 14 0l2 9q-9 6-18 0Z"/><path d="M9 12v1m6-1v1"/><path stroke="white" d="M7 9l2-2"/>'],
 fog:['먹구름','주사위 1~3','<path fill="#ac98ff" d="M6 16a5 5 0 1 1 1-10 6 6 0 0 1 11 2 4 4 0 0 1 0 8Z"/><path fill="#ffde45" d="M12 11l-4 7h4l-1 4 6-8h-4l2-3Z"/>'],
 dash:['로켓','이번 이동 +3','<path fill="#ff8153" d="M6 12l-4 1 4-5h3M12 18l-1 4 5-4v-3"/><path fill="#fff" d="M6 13Q11 3 21 3q0 10-10 15Z"/><circle fill="#ffbd37" cx="15" cy="9" r="2"/><path d="M7 17l-4 4"/>'],
 magnet:['코인 자석','5~12코인 흡수','<path stroke="#ee4372" stroke-width="6" d="M5 4v9a7 7 0 0014 0V4"/><path stroke="white" d="M3 8h4m10 0h4"/>'],
 warp:['순간이동','상대를 함정으로','<path stroke="#813ce5" d="M12 13q-4-4 1-5c6-1 7 8 0 9C1 19 1 3 13 3c13 0 13 19-2 19"/>'],
 swap:['자리 바꾸기','상대와 위치 교환','<path stroke="#0b9cb7" stroke-width="3" d="M3 7h17l-4-4m5 14H4l4 4"/>'],
 double:['더블 주사위','주사위 2개','<rect fill="#8c6bfe" x="2" y="2" width="12" height="12" rx="3"/><rect fill="#fc795d" x="10" y="10" width="12" height="12" rx="3"/><path stroke="white" d="M6 6h.1M14 14h.1M18 18h.1"/>'],
 gold:['황금 주머니','다음 정답 보상 2배','<path fill="#ffcb18" d="M8 3h8l-2 5c12 12 4 13-2 13s-14-1-2-13z"/><path d="M8 8h8m-4 5v4m-2-2h4"/>'],
 mirror:['반사 방패','공격 되돌리기','<path fill="#87e8ff" d="M3 6l9-4 9 4q0 12-9 16Q3 18 3 6Z"/><path d="M8 10h5q4 0 3 5M11 7l-3 3 3 3"/>'],
 thief:['도둑 가방','아이템 1개 훔치기','<path fill="#9b91be" d="M3 8h18v12H3zM8 8V4h8v4"/><path d="M7 13l2 1m8-1-2 1"/>'],
 guard:['방패','한 번 막기','<path fill="#48e1ba" d="M12 2l9 4q0 12-9 16Q3 18 3 6Z"/><path stroke="white" d="M8 12l3 3 5-6"/>']
}
for(const [id,g] of Object.entries(gear))icons[id]=g[2]
const collected=new Set()
let action=null,traps=new Map(),extraCoins=0,remaining=[],slowed=false
const prop=id=>world.props?.[id]?'<img class="toy" src="'+world.props[id]+'" alt="">':ico(id)
const spotNames={shop:'아이템 상점',lucky:'행운의 별',gift:'아이템 선물',trap:'젤리 함정'}
let specials=new Map(),visit='',lastLayout='',duels=false,duel=null
function dealBoard(){
 // Spread encounters across the harbour and each island, leaving starts and coinCells clear.
 const kinds=Object.keys(spotNames)
 const coinCells=new Set([...lootSpots,...people.map((_,i)=>startCell(i,people.length))])
 const board=new Map()
 function place(ids,types){
   const cells=shuffle(ids.filter(n=>!coinCells.has(n)))
   for(const kind of shuffle(types)){
     const id=cells.find(n=>!board.has(n-1)&&!board.has(n+1)&&!board.has(n))??cells.find(n=>!board.has(n))
     board.set(id,kind)
   }
 }
 const ports=shuffle([...kinds,...kinds])
 for(let i=0;i<4;i++){
   place([1,3,4].map(j=>6*i+j),ports.slice(2*i,2*i+2))
   place(branches[i].slice(1,-1),kinds)
 }
 const signature=JSON.stringify([...board].sort(([a],[b])=>a-b))
 if(signature===lastLayout){
   const [a,b]=[...board.keys()].filter(id=>id>=27)
   const old=board.get(a);board.set(a,board.get(b));board.set(b,old)
 }
 lastLayout=JSON.stringify([...board].sort(([a],[b])=>a-b))
 traps=new Map([...board].filter(([,kind])=>kind==='trap').map(([id])=>[id,-1]))
 specials=new Map([...board].filter(([,kind])=>kind!=='trap'))
}
function initRound(){
 loot=new Set(lootSpots);prize=people.map(()=>0);action=null;extraCoins=0;remaining=[];slowed=false
 traps=new Map();specials=new Map();visit='';duel=null
 people.forEach(p=>Object.assign(p,{tickets:[],luck:0,streak:0,notice:'',cashout:0,supplyTurn:-1,lastSupply:'',dash:0,guard:false,fog:false,gold:false,bag:new Set()}))
}
function directions(at){
 const dirs=[1,-1]
 if(at===0||at===12)dirs.push(0)
 if(at<24&&at%3===0)dirs.unshift(2)
 return dirs
}
// Aim for the richest nearby exit. The victim can change course or save their route with a shield.
function ambush(at){
 const paths=directions(at).map(d=>makePath(at,4,d))
 const cells=paths.flatMap(path=>path.slice(0,2).map((id,j)=>({id,value:path.filter(n=>loot.has(n)).length+2*loot.has(id)-.1*j})))
 return cells.filter(c=>!traps.has(c.id)&&!specials.has(c.id)&&!people.some(p=>p.pos===c.id)).sort((a,b)=>b.value-a.value)[0]?.id
}
const selfTools=['dash','double','gold']
const defenses=['guard','mirror']
const stolenOptions=(thief,victim)=>Object.keys(gear).filter(id=>hasItem(victim,id)&&!hasItem(thief,id))
const warpCells=p=>[...traps.keys()].filter(id=>id!==p.pos)
function targets(type){
 const me=people[active]
 return people.filter(p=>{
   if(p.id===active)return false
   if(type==='magnet')return p.points>0
   if(type==='warp')return warpCells(p).length>0
   if(type==='swap')return p.pos!==me.pos
   if(type==='thief')return stolenOptions(me,p).length>0
   if(type==='splash')return true
   if(!hasMove(p.id))return false
   return type==='fog'?!p.fog:type==='trap'&&ambush(p.pos)!=null
 })
}
function available(id){return hasItem(people[active],id)&&playable(id)}
function playable(id){
 const p=people[active]
 if(id==='gold')return !p.gold
 if(id==='dash'||id==='double')return !p.fog
 return targets(id).length>0
}
function useSelf(type){
 if(!available(type))return
 const p=people[active]
 if(type==='dash')return roll(3)
 p.bag.delete(type)
 if(type==='double')return roll(0,true)
 p.gold=true
 roll(0,false,true)
 banner('<b>황금 주머니</b>　다음 정답 보상 2배!')
}
// A turn belongs to one board piece, even if several phones control it.
let passedGift=false,turnGift='',passGift=''
function restock(p){
 if(!rewards.supplies||p.supplyTurn===turn)return ''
 p.supplyTurn=turn
 const playableItems=Object.keys(gear).filter(id=>!defenses.includes(id)&&playable(id))
 if(playableItems.filter(id=>hasItem(p,id)).length>=2)return ''
 const fresh=playableItems.filter(id=>!hasItem(p,id))
 const options=fresh.filter(id=>id!==p.lastSupply)
 const id=shuffle(options.length?options:fresh)[0]
 if(!id)return ''
 giveItem(p,id);p.lastSupply=id
 return id
}
const passesGift=path=>path.slice(0,-1).some(n=>specials.get(n)==='gift')
function passReward(p){
 if(!rewards.supplies||!passedGift||visit==='gift')return ''
 const id=shuffle(defenses.filter(id=>!hasItem(p,id)))[0]
 if(id)giveItem(p,id)
 return id||''
}
function rollPrompt(){
 collected.clear();visit='';active=turn%cycle();area=tiles[people[active].pos];route=[];peek=[];boost=0;pickups=[];extraCoins=0;action=null;slowed=false
 const p=people[active],auto=bot(active)
 passedGift=false;turnGift='';passGift=''
 if(p.tickets.length)return spinDraw()
 turnGift=restock(p)
 stage('roll',auto?1100:18000,()=>auto?botMove():roll())
 if(turnGift){held=turnGift;feedback.itemCue('supply')}
 banner(turnGift?'<b>차례 선물</b>　'+gear[turnGift][0]+' 획득!':'<b>'+islandOf(p.pos)+'</b>　'+p.name+' 팀 차례')
 const buttons=Object.keys(gear).filter(id=>!defenses.includes(id)&&hasItem(p,id)).map(id=>'<button class="power '+id+'" data-power="'+id+'" '+(available(id)?'':'disabled')+'>'+prop(id)+'<span>'+gear[id][0]+'<small>'+(available(id)?gear[id][1]:selfTools.includes(id)?'사용 불가':'대상 없음')+'</small></span></button>').join('')
 render('<div class="itemTurn"><div class="who">'+avatar(active)+p.name+' 팀 차례!</div><div class="itemLead">'+(turnGift?'선물 · '+gear[turnGift][0]+'!　':'')+(p.fog?'먹구름! 이번 주사위는 1~3만 나와요':auto?'컴퓨터가 작전을 고르고 있어요':buttons?'아이템 하나를 쓰거나 바로 굴려요':'선물 칸이나 상점에서 아이템을 모아요')+'</div>'+bar()+(auto?'':'<div class="powers">'+buttons+'</div><button class="btn" id="roll">바로 굴리기</button>')+'</div>')
}
function botMove(){
 const order=[['splash','dash'],['trap','fog','splash'],['fog','splash','dash'],['splash','dash','trap']][(active+round()-1)%4]
 const type=[...shuffle(['magnet','gold','double','warp','thief','swap']),...order,'trap','fog','dash','splash'].find(available)
 if(!type)return roll()
 if(selfTools.includes(type))return useSelf(type)
 const team=targets(type).sort((a,b)=>b.points-a.points||a.id-b.id)[0]
 launch(type,team.id)
}
function pickTarget(type){
 if(phase!=='roll'||bot(active)||!available(type))return
 if(selfTools.includes(type))return useSelf(type)
 sound()
 stage('target',16000,()=>roll());held=type
 const tip={magnet:'무작위로 5~12코인을 가져와요. 부족하면 잔액만 가져와요.',warp:'상대를 무작위 젤리 함정으로 옮겨요. 그 함정은 사라져요.',swap:'상대와 자리를 바꾸고 그곳에서 출발해요.',thief:'내게 없는 아이템 한 개를 무작위로 가져와요.',splash:'상대를 2칸 밀어요. 성공하면 이번 퀴즈 정답에 +3코인!',fog:'다음 주사위를 1~3으로 줄이고 로켓을 잠가요.',trap:'상대 근처 길목에 설치해요. 밟으면 멈추고 이번 이동의 예정 코인을 놓쳐요.'}
 render('<div class="aimCard"><div class="who '+type+'">'+prop(type)+gear[type][0]+' · 누구에게?</div><div class="itemLead">'+tip[type]+'</div>'+bar()+'<div class="targets">'+targets(type).map(p=>'<button data-victim="'+p.id+'" data-tool="'+type+'">'+avatar(p.id)+'<span>'+p.name+' 팀 <small>'+p.points+'코인</small></span>'+(p.guard?prop('guard'):'')+(p.bag.has('mirror')?prop('mirror'):'')+'</button>').join('')+'</div><button class="secondary" id="cancelAim">다시 고르기</button></div>')
}
function launch(type,id){
 if(!['roll','target'].includes(phase)||!available(type)||!targets(type).some(p=>p.id===id))return
 people[active].bag.delete(type)
 action={type,id,from:active,cell:type==='trap'?ambush(people[id].pos):people[id].pos}
 stage('cast',1570,()=>{
   if(type!=='trap')return defend()
   traps.set(action.cell,active)
   stage('planted',1150,resumeRoll)
   banner('<b>'+people[id].name+' 팀 근처</b>에 젤리 함정 설치!')
 })
 banner(people[active].name+' 팀 → <b>'+people[id].name+' 팀'+(type==='trap'?' 길목':'')+'</b>　'+gear[type][0]+'!')
}
function resumeRoll(){action=null;roll()}
function defend(){
 const {type,id}=action,p=people[id]
 const mirror=p.bag.has('mirror')
 if(!p.guard&&!mirror)return resolveHit(false)
 const auto=bot(id)
 stage('defend',auto?930:8000,()=>resolveHit(auto&&(type==='trap'||!moreRounds()||Math.random()<.75)?mirror&&(!p.guard||type==='magnet'||type==='thief')?'mirror':true:false))
 banner('<b>'+p.name+' 팀</b>　'+gear[type][0]+' 경보!')
 const risk={magnet:'상대가 내 코인을 최대 12개 가져가요.',warp:'함정 칸으로 순간이동해요.',swap:'상대와 자리를 바꿔요.',thief:'아이템 1개를 빼앗겨요.',splash:'2칸 밀려요. 상대가 정답을 맞히면 +3코인!',trap:'여기서 멈추고 이번 이동의 예정 코인을 놓쳐요.',fog:'다음 주사위 1~3 · 로켓 사용 불가'}
 const shield=p.guard?'<button class="btn shieldBtn" id="blockHit">'+prop('guard')+'방패 쓰기</button>':''
 const reflect=mirror?'<button class="btn shieldBtn" id="reflectHit">'+prop('mirror')+'반사 방패 · '+(type==='swap'||action.from<0?'막기':'되돌리기')+'</button>':''
 render('<div class="aimCard"><div class="who">'+avatar(id)+p.name+' 팀, 막을까요?</div><div class="itemLead">'+risk[type]+'</div>'+bar()+(auto?'컴퓨터가 결정하고 있어요':shield+reflect+'<button class="secondary" id="saveShield">아껴 두기</button><div class="itemLead">시간이 지나면 방패를 아껴요</div>')+'</div>')
}
function takeItem(p,id){
 if(id==='guard')p.guard=false
 else if(id==='dash')p.dash=0
 else p.bag.delete(id)
}
function resolveHit(defense,returning=false){
 const {type,id,from}=action,defender=people[id]
 const mirror=defense==='mirror'
 if(defense&&!returning)takeItem(defender,mirror?'mirror':'guard')
 // Only one reaction. Neutral hazards and symmetric swaps can only be cancelled.
 const reflect=mirror&&from>=0&&type!=='swap'
 if(reflect&&!returning){
   stage('parry',1120,()=>resolveHit('mirror',true))
   banner('<b>'+defender.name+' 팀</b>　반사 방패로 되돌리기!')
   render('<div class="center"><h2>반사!</h2><p>'+gear[type][0]+'이 돌아가요.</p></div>')
   return
 }
 const block=!!defense&&!reflect
 const p=reflect?people[from]:defender,source=reflect?defender:people[from]
 action.id=p.id
 Object.assign(action,{block,reflected:reflect,mirror,beneficiary:source?.id??-1})
 let msg='방어 성공!'
 if(!block)switch(type){
  case 'fog':p.fog=true;msg='다음 주사위는 1~3!';break
  case 'splash':
   action.push=makePath(p.pos,2,-1)
   extraCoins=reflect?0:3
   msg='2칸 뒤로! '+(reflect?'':source.name+' 팀 정답 시 +3코인')
   break
  case 'trap':
   if(reflect)action.moves={[p.id]:action.cell}
   msg=reflect?'설치자가 함정 칸으로!':'젤리에 멈췄어요!'+(pickups.length?' 예정 +'+(pickups.length*3)+'코인 취소':'')
   break
  case 'magnet':{
   const n=Math.min(p.points,5+Math.floor(Math.random()*8))
   action.amount=n;p.points-=n;source.points+=n
   msg='−'+n+'코인 → '+source.name+' 팀 +'+n+'코인'
   break
  }
  case 'warp':{
   const dest=shuffle(warpCells(p))[0]
   if(dest!=null){
    action.moves={[p.id]:dest};traps.delete(dest)
    msg=islandOf(dest)+' 함정으로 순간이동!'
   }
   break
  }
  case 'swap':
   action.moves={[p.id]:source.pos,[source.id]:p.pos}
   msg=source.name+' 팀과 자리 교환!'
   break
  case 'thief':{
   const item=shuffle(stolenOptions(source,p))[0]
   if(item){
    action.stolen=item;takeItem(p,item);giveItem(source,item)
    msg=gear[item][0]+' → '+source.name+' 팀!'
   }else msg='가져올 아이템이 없어요!'
   break
  }
 }
 stage('impact',action.moves||action.amount||action.stolen?1800:1350,()=>{
   if(action.push)p.pos=action.push.at(-1)
   if(action.moves)for(const [i,to] of Object.entries(action.moves))people[i].pos=to
   action=null
   if(reachedGoal())return finish()
   if(type!=='trap')return roll()
   if(defense&&remaining.length)return runLeg(remaining)
   if(!defense){pickups=[];collected.clear()}
   land()
 })
 banner((reflect?'반사! ':'')+'<b>'+p.name+' 팀</b>　'+msg)
}
const order=[[4,3,9],[5,1,8],[0,7,10],[2,6,11],[8,10,11]]
const sets=['단어','문법','섞어서'],keys=['1234','QWER','ASDF','ZXCV']
const words=('lighthouse:등대|wave:파도|shell:조개껍데기|bridge:다리|beach:해변|boat:배|sea:바다|sand:모래|island:섬|tower:탑|tree:나무|bakery:빵집|bookstore:서점|village:마을|library:도서관|flower:꽃|coin:동전|market:시장|gift:선물|cloud:구름|sky:하늘|rainbow:무지개|house:집|park:공원|star:별|bread:빵|juice:주스|milk:우유|apple:사과|turtle:거북이|whale:고래|rabbit:토끼|bear:곰|cat:고양이|dolphin:돌고래|wind:바람|garden:정원|roof:지붕|river:강|ticket:표|school:학교|mountain:산|window:창문|pencil:연필|street:거리|chair:의자|clock:시계|pocket:주머니|hat:모자|balloon:풍선|snow:눈|train:기차|plane:비행기|map:지도|bike:자전거|store:가게|fountain:분수|butterfly:나비|horse:말|duck:오리|orange:오렌지|milkshake:밀크셰이크|umbrella:우산|peach:복숭아|rain:비|strawberry:딸기|grape:포도|cookie:쿠키|carrot:당근|artist:화가|nurse:간호사|doctor:의사|pilot:조종사|cook:요리사|farmer:농부|camera:카메라|tent:텐트|key:열쇠').split('|').map(x=>x.split(':'))
const grammar=[
 ['She ___ to school every day.','goes','go','going','gone'],
 ['I ___ a boat yesterday.','saw','see','seen','seeing'],
 ['Can you ___ the door?','open','opens','opened','opening'],
 ['Look! The cat is ___.','sleeping','sleep','sleeps','slept'],
 ['He wants ___ a pilot.','to be','be','to is','is'],
 ['Mina is ___ than Tom.','taller','tall','tallest','more tall'],
 ['There ___ three cats here.','are','is','am','be'],
 ['My sister ___ a bike.','has','have','having','to have'],
 ['We ___ at home last night.','were','are','was','be'],
 ['I have two ___.','boxes','box','boxs','boxies'],
 ['She is ___ English teacher.','an','a','two','these'],
 ['___ he like apples?','Does','Do','Is','Are'],
 ['You must ___ a helmet.','wear','wears','wore','wearing'],
 ['I am good at ___.','swimming','swim','swims','swam'],
 ['I have already ___ lunch.','eaten','ate','eat','eats'],
 ['They will ___ here soon.','arrive','arrives','arrived','arriving'],
 ['Did you ___ the movie?','enjoy','enjoyed','enjoys','enjoying'],
 ['This bag belongs to ___.','me','I','my','we'],
 ['This is the ___ tree of all.','tallest','taller','most tall','more tall'],
 ['There are five ___ on the table.','books','book','a book','booking'],
 ['My brother and I ___ twins.','are','am','is','be'],
 ['The children ___ playing now.','are','is','am','be'],
 ['Please ___ down.','sit','sits','sat','sitting'],
]
const missions=[
 ['문을 열어 달라고 부탁해요.','Can you open the door?','Can I go out?','I can swim.','You can go.'],
 ['두 손에 짐이 있어요. 가방을 들어 달라고 부탁해요.','Can you carry my bag?','Can I sit here?','Can you find my cat?','Is this your bag?'],
 ['친구와 내가 함께 나오도록 사진을 부탁해요.','Can you take a picture of us?','Can you show us your photo?','Is that a camera?','Can I take a picture of you?']
]
const spelling=[
 ['train','기차','trane','trian','traen'],['apple','사과','aple','appel','aplpe'],['ticket','표','tiket','ticekt','tickte'],
 ['flower','꽃','flowre','flwoer','flouer'],['beach','해변','beahc','beechh','baech'],['market','시장','makret','marcet','markit'],
 ['orange','오렌지','orenge','ornage','oragne'],['garden','정원','gardan','gardne','gaden'],['boat','배','baot','boet','bote'],
 ['bridge','다리','brige','bridje','birgde'],['balloon','풍선','ballon','baloon','balloone'],['clock','시계','clok','clcok','clokc'],
 ['dolphin','돌고래','dolpin','dolfin','dophlin'],['umbrella','우산','umbrela','umberlla','umbrealla'],['cookie','쿠키','cokie','cookei','ccokie']]
const hints=['주어가 She이고 매일 하는 일이에요.','yesterday는 과거의 단서예요.','Can you 뒤에는 동사원형을 써요.','is와 함께 진행 중인 동작을 나타내요.','want 뒤에는 to와 동사원형을 써요.','than 앞에서 두 사람의 키를 비교해요.','three cats는 복수예요.','My sister는 3인칭 단수예요.','주어가 We이고 어젯밤 일이에요.','두 개니까 복수형 boxes를 써요.','English는 모음 소리로 시작해요.','he가 주어인 현재시제 의문문이에요.','must 뒤에는 동사원형을 써요.','전치사 at 뒤에 동명사를 써요.','have 뒤에 과거분사를 써요.','will 뒤에는 동사원형을 써요.','Did로 시작하면 동사원형을 써요.','전치사 to 뒤에는 목적격이 와요.','전체에서 가장 큰 나무예요.','five 뒤에는 복수 명사가 와요.','My brother and I는 두 사람이에요.','children은 여러 아이들이에요.','부탁하는 명령문에는 동사원형을 써요.']
let bonus=[],litSteps=0,showTime=0,mode=2,rounds=2,humans=1,sfx=true,ctx,phase='ready',elapsed=0,lengthMs=0,next=null,turn=0,active=0,area=0,dice=0,route=[],peek=[],choices=[],q,submitted=[],won=[],goal=-1,opened=new Set(),historyLog=[],paused=false,played=new Set(),bank,particles=[],lastDraw=0,prior=0,now=0
const panel=$('panel'),dialog=$('modal'),world=makeWorld($('world'),castList,tiles,people)
const cycle=()=>people.length+1
const round=()=>Math.floor(turn/cycle())+1
const majority=()=>Math.floor(people.length/2)+1
const missionText=()=>people.length+'팀 중 '+majority()+'팀 이상'
let byCoins=false,coinGoal=40
let gamePlan
const hasMove=i=>byCoins||turn-turn%cycle()+i+(i<=active?cycle():0)<gamePlan.count
const moreRounds=()=>hasMove(active)
const reachedGoal=()=>byCoins&&people.some(p=>p.points>=coinGoal)
const progressText=()=>byCoins?'목표 '+coinGoal+'코인':gamePlan.scaled||lesson?.qr?quizText():Math.min(round(),rounds)+' / '+rounds+' 라운드'
const quizText=()=>byCoins?(turn+1)+'번째 문제':Math.min(turn+1,gamePlan.count)+' / '+gamePlan.count+'문제'
// Team games award once per board piece, after the QR vote is settled.
const rewardDefaults={supplies:true,differential:true,draw:true,threshold:5,streak:true,comeback:true,music:true}
let rewards={...rewardDefaults},rewardPage=false,drawMessage=''
function rewardSettings(){
 const toggle=(title,key,labels=['켜기','끄기'])=>choicesUI(title,key,labels,rewards[key]?0:1)
 return toggle('정답 보상','differential',['차등 지급','동일 지급'])+
  '<div class="lengthHint">'+(rewards.differential?'내 차례 3·5·8코인 / 다른 차례 1·2·3코인':'누구나 난이도에 따라 3·5·8코인')+'</div>'+
  toggle('아이템 추가 지급','supplies')+
  (rewards.supplies?'<div class="lengthHint">쓸 수 있는 아이템이 2개 미만이면 내 차례에 1개 지급 · 선물 칸을 지나면 방패 1개까지</div>':'')+
  toggle('럭키드로우','draw')+
  (rewards.draw?choicesUI('행운 게이지','threshold',['3개','5개','7개'],[3,5,7].indexOf(rewards.threshold))+
  '<div class="lengthHint">다른 팀 차례에 맞히면 +1 · 내 차례에 자동 추첨</div>':'')+
  toggle('연속 정답','streak')+
  (rewards.streak?'<div class="lengthHint">'+(rewards.draw?'3연속 행운 +1 · 5연속 +3코인 · 10연속 특별 추첨':'5연속마다 +3코인')+'</div>':'')+
  (rewards.draw?toggle('역전 보너스','comeback'):'')+toggle('배경음악','music')
}
function correctCoins(item,i){
 const value=baseReward(item)
 return !rewards.differential||i===active?value:value===3?1:value===5?2:3
}
function awardProgress(p,correct){
 p.notice=''
 if(!correct){p.streak=0;return 0}
 let gain=0,charge=p.id===active?0:1
 if(rewards.streak){
   p.streak++
   const step=p.streak%10
   if(step===3)charge++
   if(step===5||(!step&&!rewards.draw)){gain=3;p.notice='연속 +3코인'}
   if(!step&&rewards.draw){p.tickets.push(true);p.notice='특별 추첨!'}
 }
 if(rewards.draw){
   p.luck+=charge
   if(p.luck>=rewards.threshold){
     p.luck-=rewards.threshold
     p.tickets.push(false)
     p.notice||='추첨권 +1'
   }
 }
 return gain
}
function luckText(p){
 return [(rewards.draw?'행운 '+p.luck+'/'+rewards.threshold:''),
   p.tickets.length?'추첨 '+p.tickets.length:'',rewards.streak&&p.streak?p.streak+'연속':''].filter(Boolean).join(' · ')
}
const drawNames=['3코인','5코인','방어','주사위','공격','10코인','희귀']
const drawPools=[null,null,['guard','mirror'],['dash','double'],['splash','trap','fog','thief','swap'],null,['magnet','gold','warp']]
function drawIndex(p,special,sample=Math.random()){
 const trailing=rewards.comeback&&people.filter(other=>other.points>p.points).length>=Math.ceil(people.length/2)
 const limits=special?[0,0,0,0,0,50,100]:trailing?[22,42,57,72,82,94,100]:[30,50,65,80,90,97,100]
 return limits.findIndex(limit=>sample*100<limit)
}
function giveDraw(p,index){
 const pool=drawPools[index]
 const item=pool&&shuffle(pool.filter(id=>!hasItem(p,id)&&!(id==='gold'&&p.gold)))[0]
 if(item){giveItem(p,item);return gear[item][0]+' 획득!'}
 const coins=[3,5,3,3,3,10,10][index]
 p.points+=coins
 return (pool?'중복 대신 ':'')+'+'+coins+'코인!'
}
function spinDraw(){
 const p=people[active],special=p.tickets.shift(),index=drawIndex(p,special)
 received=''
 const label=special?'특별 럭키드로우':'럭키드로우'
 stage('spin',1500,()=>{
   drawMessage=p.name+' · '+giveDraw(p,index)
   stage('drawResult',1450,()=>reachedGoal()?finish():rollPrompt())
   held=received
   banner('<b>★</b> '+drawMessage)
   render('<div class="center"><div class="who">'+avatar(active)+label+'</div><h2>'+drawMessage+'</h2>'+bar()+'</div>')
   chime();burst(44)
 })
 drawMessage=p.name+' · '+label
 banner('<b>★</b> '+drawMessage)
 const labels=drawNames.map((name,i)=>'<span style="--n:'+i+'">'+name+'</span>').join('')
 render('<div class="center"><div class="who">'+avatar(active)+label+'</div><div class="luckyDial"><div style="--angle:'+(1080-index*360/7)+'deg">'+labels+'</div></div><p>어떤 선물이 나올까요?</p></div>')
 sound(365,.9,1200)
}
function baseReward(item){
 if(item.level==='기초')return 3
 if(['심화','실전','응용'].includes(item.level))return 8
 return 5
}
const bot=i=>i>=humans
const seatName=i=>(i+1)+(lesson?.teams?'팀':'P')
const humanName=i=>bot(i)?'컴퓨터':humans===1?'나':seatName(i)
const banner=(text='')=>$('float').innerHTML=text
const render=html=>{panel.innerHTML='<div>'+html+'</div>';panel.scrollTop=0}
const bar=()=>'<div class="bar"><i id="meter"></i></div>'
function refresh(){
 const live=phase!=='ready'
 $('progress').innerHTML=live?'<div class="stats"><span>'+progressText()+'</span><span>'+ico('star')+' 마을 <b>'+opened.size+' / 12</b></span></div><div class="meter">'+Array.from({length:12},(_,i)=>'<i class="'+(i<opened.size?'on':'')+'"></i>').join('')+'</div>':'<div class="flex">'+ico('star')+' <b>반짝이는 항구 축제</b></div>'
 $('pause').hidden=!live||phase==='end'
 $('scores').innerHTML=people.map((p,i)=>{
   const question=phase==='quiz',ok=phase==='reward'&&won[i],tag=question&&submitted[i]!=null?'제출 완료':phase==='reward'&&!bot(i)?(submitted[i]===null?'미응답':won[i]?'정답':'오답'):humanName(i)
   return '<div class="score '+(live&&i===active&&area!==4&&phase!=='end'?'active':'')+'">'+avatar(i)+'<div>'+p.name+'<small class="'+(question&&submitted[i]!=null?'ok':'')+'">'+tag+(live&&!question&&phase!=='end'&&phase!=='reward'?(p.guard?ico('guard'):'')+(p.bag.has('mirror')?ico('mirror'):'')+(p.gold?' ×2':'')+(p.fog?ico('fog'):''):'')+'</small>'+(live&&phase!=='end'&&luckText(p)?'<small class="luckMeter">'+(phase==='reward'&&area!==4&&p.notice?p.notice:luckText(p))+'</small>':'')+'</div><strong title="보유 코인 · 1개당 1점"><small>🪙</small>'+p.points+'</strong>'+(ok&&area===4?'<span class="add">성공'+'</span>':'')+'</div>'
 }).join('')
}
let lesson=null,stepId=0
// Music lives on the shared board only. Web Audio is unlocked on the first
// gesture in the frame, including the teacher's start tap in QR mode.
let musicTrack=null,blockedMusic=false,currentSong='',fanfare=null
function syncMusic(){
 if(!sfx||paused||document.hidden)feedback.quiet()
 if(!window.Audio)return
 const audible=rewards.music&&sfx&&!paused&&!document.hidden
 if(phase!=='end'||!audible)fanfare?.pause()
 if(phase!=='end')fanfare=null
 if(!audible||phase==='ready'||phase==='end'){
   if(musicTrack){musicTrack.pause();if(phase==='ready'||phase==='end')musicTrack.currentTime=0}
   if(phase==='end'&&audible&&!fanfare){
     fanfare=new Audio('/live-party/village-victory.mp3')
     fanfare.volume=.29
     fanfare.play().catch(()=>{})
   }
   return
 }
 const song=byCoins&&people.some(p=>p.points>=coinGoal*.8)?'sprint':'breeze'
 if(song!==currentSong){
   musicTrack?.pause();currentSong=song
   musicTrack=new Audio('/live-party/village-'+song+'.mp3')
   musicTrack.loop=true
 }
 musicTrack.volume=['cast','impact','danger','defend','flight','spin','quiz'].includes(phase) ? .10:phase==='reward' ? .14:.24
 if(musicTrack.paused&&!blockedMusic)musicTrack.play().catch(()=>{blockedMusic=true})
}
function resumeMusic(){
 if(!blockedMusic)return
 blockedMusic=false
 syncMusic()
}
document.addEventListener('pointerdown',resumeMusic)
document.addEventListener('keydown',resumeMusic)
let held='',received='',rollPower=''
let exhibit='dash',theater=null
function toyShelf(){
 return '<div class="toyCaption"><strong>'+gear[exhibit][0]+' · '+prices[exhibit]+'코인</strong>'+gear[exhibit][1]+'<button class="secondary" data-audition="1">▶ 아이템 동작 보기</button></div>'+
  '<div class="toyShelf">'+Object.entries(gear).map(([id,[name]])=>'<button data-toy="'+id+'" aria-pressed="'+(id===exhibit)+'">'+prop(id)+'<b>'+name+'</b></button>').join('')+'</div>'
}
function stage(name,ms=0,done=null){
 held=''
 stepId++
 document.body.dataset.phase=name;phase=name;syncMusic();elapsed=0;lengthMs=ms;next=done;lastDraw=-100
 $('moveText').textContent='';banner();refresh();feedback.begin(name)
 $('board').classList.toggle('focus',!['ready','end','team','choose'].includes(phase))
}
function choicesUI(title,key,labels,selected){
 return '<div class="setting"><h3>'+title+'</h3><div class="choices">'+labels.map((l,i)=>'<button data-setting="'+key+'" data-index="'+i+'" aria-pressed="'+(i===selected)+'">'+l+'</button>').join('')+'</div></div>'
}
function lengthControls(plan=questionPlan()){
 if(plan.scaled){
   const {word,capacity}=plan
   return choicesUI('게임 길이','ending',['문제 수','목표 코인'],0)+
    '<div class="setting"><h3>출제 단어</h3><div class="choices lengthChoices wordCount">'+
    '<button class="adjust" data-words="-1" aria-label="단어 1개 줄이기" '+(word<=1?'disabled':'')+'>−</button>'+
    '<input id="wordCount" type="number" aria-label="출제할 단어 수" inputmode="numeric" min="1" max="'+capacity+'" value="'+word+'">'+
    '<button class="adjust" data-words="1" aria-label="단어 1개 늘리기" '+(word>=capacity?'disabled':'')+'>＋</button>'+
    '<button data-words="all" aria-pressed="'+(word===capacity)+'">전체 '+capacity+'개</button></div></div>'+
    '<div class="lengthHint" aria-live="polite">'+planText(plan)+'</div>'
 }

 const value=byCoins?coinGoal:rounds*5,unit=byCoins?'코인':'문제'
 const presets=byCoins?[20,40,60]:[5,10,15]
 const adjust=(dir,label,disabled)=>'<button class="adjust" data-adjust="'+dir+'" aria-label="'+label+'" '+(disabled?'disabled':'')+'>'+(dir>0?'＋':'−')+'</button>'
 const buttons=presets.map(n=>'<button data-amount="'+n+'" aria-pressed="'+(value===n)+'">'+n+unit+'</button>').join('')
 const summary=byCoins?'먼저 '+value+'코인을 모으면 우승 · '+(rewards.differential?'내 차례 3·5·8 / 다른 차례 1·2·3코인':'정답당 3·5·8코인') :lesson?.qr?'1인당 '+value+'문제 · 모두 함께 풀어요':'1인당 '+value+'문제 · 주사위 '+rounds+'번 · 공동 미션 '+rounds+'문제 포함'
 return choicesUI('게임 길이','ending',['문제 수','목표 코인'],+byCoins)+
 '<div class="setting"><h3>'+(byCoins?'목표':'1인당')+'</h3><div class="choices lengthChoices">'+
 adjust(-1,byCoins?'10코인 줄이기':'5문제 줄이기',byCoins?coinGoal<=10:rounds<=1)+buttons+
 adjust(1,byCoins?'10코인 늘리기':'5문제 늘리기',byCoins?coinGoal>=200:rounds>=10)+'</div></div>'+
 '<div class="lengthHint" aria-live="polite">'+summary+'</div>'
}
function setup(){
 gamePlan=questionPlan()
 stage('ready');initRound()
 const tabs='<div class="choices rewardTabs"><button data-page="game" aria-pressed="'+!rewardPage+'">게임 설정</button><button data-page="rewards" aria-pressed="'+(rewardPage===true)+'">보상 · 음악</button><button data-page="toys" aria-pressed="'+(rewardPage==='toys')+'">아이템 도감</button></div>'
 render(durationBar(gamePlan)+'<div class="config"><div class="setupOptions">'+tabs+(rewardPage==='toys'?toyShelf():rewardPage?rewardSettings():
 choicesUI('출제 범위','mode',sets,mode)+(lesson?.qr?'<label>QR 참여 인원 <select id="qrSize" data-setting="players">'+Array.from({length:32},(_,i)=>'<option '+(humans===i+1?'selected':'')+' value="'+(i+1)+'">'+(i+1)+'명'+(i>=8?' · 팀전':'')+'</option>').join('')+'</select></label>':choicesUI('직접 참여','players',['1명','2명','3명','4명'],humans-1))+lengthControls(gamePlan)+choicesUI('오답 복습','repeat',[gamePlan.scaled&&mode===0?'종료 후':'자동','끄기'],repeatMode)+choicesUI('같은 칸 대결','duels',['켜기','끄기'],duels?0:1))+
 '</div><div class="setupSummary"><h2>다 함께 보물 찾기!</h2>'+sourceControls(gamePlan)+'<button class="btn" id="start">'+ico('game')+(lesson?.label||'캐릭터 고르기')+'</button></div></div>')
 if(lesson){
   if(lesson.qr&&$('qrSize'))$('qrSize').onchange=e=>{humans=Number(e.target.value);setup()}
   $('castView').style.display='none'
   if(lesson.linked){
     panel.querySelectorAll('[data-setting="players"],[data-setting="mode"]').forEach(b=>b.disabled=true)
     $('start').textContent='참가자와 팀 확인하기'
   }
   if(!lesson.materials)panel.querySelectorAll('[data-source]').forEach(b=>b.disabled=true)
 }
}
function start(){
 gamePlan=questionPlan()
 feedback.reset();initRound();dealBoard()
 opened.clear();bonus=[];litSteps=0;showTime=0;historyLog=[];reviewQueue.clear();lastReview=-10;played.clear();turn=0;goal=-1;won=[];particles=[]
 bank={decks:newDeck(),word:shuffle(words),spell:shuffle(spelling),grammar:shuffle(grammar),mission:shuffle(missions)}
 people.forEach((p,i)=>{p.pos=startCell(i,people.length);p.points=0})
 chime();rollPrompt()
}
function makePath(at,n,dir){
 const seq=[]
 let track=branches.find(r=>r.slice(1,-1).includes(at))
 if(dir===2){
   track=branches.find(r=>r[0]===at||r.at(-1)===at)
   dir=track[0]===at?1:-1
 }
 for(let i=0;i<n;i++){
   if(track){
     let index=track.indexOf(at)+dir
     at=track[index]
     if(index===0||index===track.length-1)track=null
   }else if(dir===0){
     if(at===0)at=24
     else if(at===12)at=26
     else {
       const up=seq[0]===24
       at=up?(at===26?12:at+1):(at===24?0:at-1)
       if(at<24)dir=1
     }
   }else if(at>=24){
     at=dir===1?(at===26?12:at+1):(at===24?0:at-1)
   }else at=(at+dir+24)%24
   seq.push(at)
 }
 return seq
}
let facesRolled=[]
function roll(extra=0,twice=false,charge=false){
 area=tiles[people[active].pos]
 slowed=people[active].fog;people[active].fog=false
 boost=extra&&!slowed&&people[active].dash?3:0
 if(boost)people[active].dash--
 facesRolled=Array.from({length:twice&&!slowed?2:1},()=>1+Math.floor(Math.random()*(slowed?3:6)))
 dice=facesRolled.reduce((a,b)=>a+b)
 world.roll(...facesRolled);sound(165,.32,883)
 const at=people[active].pos
 const dirs=directions(at)
 choices=dirs.map(d=>{
  let path=makePath(at,dice+boost,d),end=path.at(-1)
  const bonus=path.filter(k=>loot.has(k)).length
  const name=d===2?islandOf(path[0]):d===0?'낭만 다리':d===1?'앞으로':'뒤로'
  const hazard=path.findIndex(n=>traps.has(n)&&traps.get(n)!==active)
  return {name,path,bonus,dir:d,hazard,worth:hazard<0?bonus:people[active].guard?bonus-.75:-1}
 })
 rollPower=boost?'dash':twice?'double':charge?'gold':''
 stage('dice',diceSpinMs,hold);held=rollPower
 if(slowed)banner('먹구름 주사위　<b>1~3</b>')
 render('<div class="center"><div class="who">'+avatar(active)+people[active].name+' 팀</div><h2>'+(boost?'로켓 출발!':'두근두근…')+'</h2><p>어디에 도착할까요?</p></div>')
}
function hold(){
 stage('hold',diceHoldMs,choosePath);sound(630,.16,950)
 $('moveText').classList.toggle('doubleRoll',facesRolled.length===2)
 $('moveText').innerHTML=(boost?dice+' + 3 = ':facesRolled.length===2?facesRolled.join(' + ')+' = ':'')+'<b>'+(dice+boost)+'</b>칸 이동!'
}
function choosePath(){
 if(bot(active)){
   const best=Math.max(...choices.map(c=>c.worth))
   const first=choices.findIndex(c=>c.worth===best)
   return walk(Math.random()<.8?first:Math.floor(Math.random()*choices.length))
 }
 peek=choices[0].path
 stage('choose',10500,()=>walk(0))
 render('<div class="who">'+avatar(active)+(dice+boost)+'칸 · 어느 길로 갈까요?</div><div class="pathKey">노란 고리가 이동 경로예요</div><div class="answers paths">'+choices.map(({path,name,bonus,dir,hazard},i)=>{
  const tile=tiles[path.at(-1)],special=specials.get(path.at(-1))
  const shield=rewards.supplies&&hazard<0&&special!=='gift'&&passesGift(path)&&defenses.some(id=>!hasItem(people[active],id))
  return '<button class="ans" data-path="'+i+'"><i>'+({2:'↗',1:'↑','-1':'↓',0:'↔'})[dir]+'</i><div>'+name+'<div class="dim">'+(hazard<0?(spotNames[special]||areas[tile])+(shield?' · 방패 선물':''):'<strong class="danger">'+(hazard+1)+'칸째 함정!</strong>')+'</div></div><b class="extra">'+(bonus?'🪙 +'+(bonus*3):tile===1&&!special?'로켓':'')+'</b></button>'
 }).join('')+'</div>'+bar()+'<div class="hint">'+(choices.some(c=>c.hazard>=0)?'함정은 방패로 통과 · 실패하면 멈추고 예정 코인 취소':'🪙 정답 보너스　·　시간이 지나면 첫 번째 길')+'</div>')
}
function walk(i){runLeg(choices[i].path)}
function runLeg(path){
 const hit=path.findIndex(n=>traps.has(n)&&traps.get(n)!==active)
 route=hit<0?path:path.slice(0,hit+1)
 remaining=path.slice(route.length)
 area=tiles[route.at(-1)]
 passedGift||=passesGift(route)
 pickups.push(...route.filter(k=>loot.has(k)))
 stage('walk',route.length*285,()=>{
   const p=people[active];p.pos=route.at(-1)
   if(hit<0)return land()
   action={type:'trap',id:active,cell:p.pos,from:traps.get(p.pos)}
   traps.delete(p.pos)
   stage('danger',550,defend)
   banner('<b>'+p.name+' 팀</b>　젤리 함정!')
 })
 if(boost)banner('로켓 질주!　<b>+3칸</b>')
}
// Only the moving team's final landing can start a duel. A launch never
// chains into another event, even when several teams share the origin.
function meeting(p){
 const other=shuffle(people.filter(r=>r.id!==p.id&&r.pos===p.pos))[0]
 return duels&&other?{a:p.id,b:other.id}:null
}
function duelTitle(){
 return people[duel.a].name+' vs '+people[duel.b].name
}
function judgeDuel(){
 const {a,b}=duel
 // Each accepted submission gets a strictly increasing order on the board.
 // In team play retain the majority verdict and compare only votes for that answer.
 const order=i=>lesson?.teams?Math.min(...membersOf(i).filter(s=>phoneAnswers[s]===submitted[i]).map(s=>replyOrder[s]??Infinity)):replyOrder[i]??Infinity
 const both=won[a]&&won[b]
 if(!won[a]&&!won[b]||both&&order(a)===order(b)){
   duel.result='무승부! 두 팀 모두 자리를 지켜요.'
   return
 }
 const winner=both?(order(a)<order(b)?a:b):won[a]?a:b,loser=winner===a?b:a
 const loss=Math.min(3,people[loser].points)
 const empty=tiles.map((_,i)=>i).filter(i=>!traps.has(i)&&!specials.has(i)&&!loot.has(i)&&!people.some(p=>p.pos===i))
 const to=shuffle(empty)[0]
 people[winner].points+=5;prize[winner]+=5
 people[loser].points-=loss
 Object.assign(duel,{winner,loser,to,loss,result:(both?'먼저 정답! ':'')+people[winner].name+' +5코인 · '+people[loser].name+(loss?' −'+loss+'코인':' 이동')})
}
function endLanding(){
 if(reachedGoal())return finish()
 if(visit==='shop')openStore()
 else after()
}
function endQuiz(){
 if(duel?.loser==null)return endLanding()
 const {loser,to,result}=duel
 if(loser===active)visit=''
 stage('flight',2100,()=>{people[loser].pos=to;duel=null;endLanding()})
 banner('<b>'+result+'</b>')
 render('<div class="center"><h2>'+people[loser].name+' 팀 날아가요!</h2><div class="box">'+islandOf(to)+' · '+areas[tiles[to]]+' 착지</div></div>')
 sound(240,.72,1120)
}
function land(){
 const p=people[active]
 p.pos=route.at(-1)
 duel=meeting(p)
 visit=specials.get(p.pos)||''
 if(area===1&&!visit)p.dash=1
 let notice=area===1&&!visit?'바닷가 역에서 로켓 충전!':''
 if(visit==='shop')notice='퀴즈가 끝나면 보유 코인으로 쇼핑해요!'
 if(visit==='gift'){
   const item=shuffle(Object.keys(gear).filter(id=>!hasItem(p,id)&&!(id==='gold'&&p.gold)))[0]
   if(item){giveItem(p,item);notice=gear[item][0]+' 획득!'}
   else{
     p.points+=2
     if(reachedGoal())return finish()
     notice='가방이 가득 차서 2코인 획득!'
   }
 }
 passGift=passReward(p)
 if(passGift)notice=(notice?notice+' · ':'')+'선물 칸 통과! '+gear[passGift][0]+' 획득!'
 surprise=visit==='lucky'?'행운의 금화':people.length!==4||(active+round())%2?'모두 도전':'둘씩 짝꿍전'
 const other=1+(round()+active)%3
 mates=people.map((_,i)=>i^other)
 if(duel)surprise=duelTitle()+' 대결'
 stage('land',duel?2400:1720,ask)
 if(visit==='gift'&&notice.includes('획득!')&&!notice.includes('가득'))held=received
 else if(passGift)held=passGift
 else if(area===1&&!visit)held='dash'
 if(held)feedback.itemCue('supply')
 else sound(500,.16,760)
 banner('<b>'+islandOf(p.pos)+'</b>　'+(spotNames[visit]||areas[area])+' 도착!')
 render('<div class="center"><h2>'+surprise+'!</h2><div class="who">'+people.map((_,i)=>avatar(i)).join('')+'</div>'+eventText()+(notice?'<div class="box">'+notice+'</div>':'')+'</div>')
}
function eventText(){
 const pair=surprise==='둘씩 짝꿍전'
 const msg=duel?'먼저 맞히면 +5코인! 패자는 최대 −3코인과 무작위 이동'+(visit==='lucky'?' · 행운 +3':''):pair?people[0].name+' + '+people[mates[0]].name+' / '+people.filter((_,i)=>i!==0&&i!==mates[0]).map(p=>p.name).join(' + ')+'<br>짝이 함께 맞히면 각자 +2코인':surprise==='행운의 금화'?'이번엔 맞힌 팀 모두 +3코인 보너스!':rewards.draw?'다른 팀 차례에 맞히면 행운 +1':'다 함께 도전해요!'
 return '<div class="evt">'+msg+(pickups.length||extraCoins?'<div>🪙 '+people[active].name+' 팀 정답 시 +'+(pickups.length*3+extraCoins)+'코인 추가</div>':'')+'</div>'
}
// This local preview keeps first responses and retries in memory only.
let repeatMode=0,reviewQueue=new Map(),lastReview=-10
const transfers=[
 'My sister ___ to the library every Friday.','We ___ a whale yesterday.',
 'Can you ___ the window?','Look! The puppy is ___.','Leo wants ___ a doctor.',
 'This tree is ___ than our house.','There ___ two boats here.','My dad ___ a red hat.',
 'They ___ at the park yesterday.','We need three ___.','She is ___ artist.',
 '___ your dad like tea?','You must ___ a seat belt.','I am interested in ___.',
 'They have already ___ dinner.','Tom will ___ tomorrow.','Did Mia ___ the concert?',
 'This pencil belongs to ___.','She is the ___ player on our team.','I have seven ___.',
 'My friend and I ___ classmates.','My friends ___ playing now.','Please ___ here.'
]
function retryOf(item){
 const options=shuffle(item.options)
 if(options.indexOf(item.answer)===item.options.indexOf(item.answer))options.push(options.shift())
 const changed=item.alternate&&item.alternate!==item.text
 return {...item,options,text:changed?item.alternate:item.text,alternate:changed?(item.original||item.text):null,original:changed?item.alternate:null,
   title:changed?'다른 문장의 빈칸 채우기':item.title,attempt:item.attempt+1}
}
function drawQuestion(){
 // Reserve space for new material and for the whole-class mission.
 // Never replace a selected word with an earlier miss. It stays in the final review.
 if(!repeatMode&&!(gamePlan.scaled&&kindAt(turn)==='word')&&turn-lastReview>=2){
   const due=[...reviewQueue.values()].filter(v=>v.item.kind===kindAt(turn)&&turn-v.at>=3&&v.item.attempt<3)
   due.sort((a,b)=>a.at-b.at||b.missed.length-a.missed.length)
   if(due.length){lastReview=turn;return retryOf(due[0].item)}
 }
 const kind=kindAt(turn),deck=bank.decks[kind]
 return {...(deck?fromDeck(deck,kind):question()),kind,origin:turn,attempt:1}
}
function trackPractice(){
 const missed=lesson?.teams?phoneAnswers.flatMap((a,i)=>a===q.options.indexOf(q.answer)?[]:[i]):people.slice(0,humans).filter(p=>!won[p.id]).map(p=>p.id)
 if(missed.length)reviewQueue.set(q.origin,{item:q,missed,at:turn})
 else reviewQueue.delete(q.origin)
}
function practice(){
 const list=[...reviewQueue.values()].map(entry=>retryOf(entry.item))
 let current=0,correct=0
 const show=()=>{
   const item=list[current]
   if(!item){
     dialog.innerHTML='<h2>복습을 마쳤어요!</h2><p class="center">함께 맞힌 문제 '+correct+' / '+list.length+'개 · 순위는 그대로예요.</p><button class="btn" id="back">순위로 돌아가기</button>'
     $('back').onclick=()=>dialog.close()
     return
   }
   dialog.innerHTML='<div class="eyebrow">다 같이 복습 · '+(current+1)+' / '+list.length+'　점수 제외</div><p>'+esc(item.title)+'</p><h2>'+esc(item.text)+'</h2><div class="answers">'+item.options.map((a,j)=>'<button class="ans" data-retry="'+j+'"><i>'+(j+1)+'</i>'+esc(a)+'</button>').join('')+'</div><p id="why">의논해서 답을 하나 골라요.</p><button id="more" class="btn" hidden>'+(current+1===list.length?'결과 보기':'다음 문제')+'</button><button id="back" class="secondary">복습 닫기</button>'
   const buttons=dialog.querySelectorAll('[data-retry]')
   buttons.forEach((b,j)=>b.onclick=()=>{
     const ok=item.options[j]===item.answer
     if(ok){correct++;chime()}else sound(360,.2,230)
     buttons.forEach((el,i)=>{el.disabled=true;if(item.options[i]===item.answer)el.classList.add('good');else if(i===j)el.classList.add('bad')})
     $('why').textContent=(ok?'정답! ':'정답은 '+item.answer+' · ')+item.hint
     $('more').hidden=false
   })
   $('more').onclick=()=>{current++;show()}
   $('back').onclick=()=>dialog.close()
 }
 paused=true;show();dialog.showModal()
}
function nextWord(kind){
 // A goal-based game can outlast any of the built-in question pools.
 let row=bank[kind].find(r=>!played.has(r[0]))
 if(!row){
   bank[kind]=shuffle(kind==='spell'?spelling:words)
   for(const r of bank[kind])played.delete(r[0])
   row=bank[kind][0]
 }
 played.add(row[0])
 return row
}
function question(){
 let title,text,options,hint,answer,alternate,original
 const useGrammar=kindAt(turn)==='grammar'
 if(area===4&&useGrammar){
   if(!bank.mission.length)bank.mission=shuffle(missions)
   const [prompt,...set]=bank.mission.pop()
   title='상황에 맞는 부탁 고르기';text=prompt;options=set;hint='Can you 뒤에서 부탁하는 행동을 찾아요.'
 }else if(useGrammar){
   if(!bank.grammar.length)bank.grammar=shuffle(grammar)
   const row=bank.grammar.pop(),[prompt,key,...others]=row
   title=['알맞은 표현 고르기','빈칸을 채워 기차 연결하기','틀린 부분 고치기','문장 완성하기'][area]
   options=[key,...others];text=prompt;hint=hints[grammar.indexOf(row)]
   alternate=transfers[grammar.indexOf(row)];original=prompt
   if(area===2){
     text=prompt.replace('___','【'+others[0]+'】');title='【 】 안의 말을 바르게 고쳐요'
   }
 }else if(area===1||area===2){
   const [key,kr,...others]=nextWord('spell')
   text=area===1?kr+'　'+key.slice(0,1)+'___'+key.slice(-1):kr+'　【'+others[0]+'】'
   options=[key,...others]
   title=area===1?'완성된 단어 고르기':'틀린 철자 바로잡기'
   hint=key+' = '+kr
 }else{
   const w=nextWord('word')
   const reverse=area===3||area===4
   title=reverse?'뜻에 맞는 영어 고르기':'단어의 뜻 찾기';text=w[+reverse]
   options=[w,...shuffle(words.filter(a=>a!==w)).slice(0,3)].map(a=>a[+!reverse]);hint=w[0]+' = '+w[1]
 }
 answer=options[0]
 const level=area===2?'심화':!useGrammar&&area===0?'기초':'기본'
 return {title,text,options:shuffle(options),answer,hint,alternate,original,level}
}
let replyOrder=[],submissionNo=0
function duelPads(){
 return '<div class="duelPads">'+people.slice(0,humans).map((p,i)=>
   '<div id="key'+i+'"><b>'+p.name+'</b>'+q.options.map((_,j)=>'<button data-player="'+i+'" data-choice="'+j+'" aria-label="'+p.name+' '+(j+1)+'번">'+(j+1)+(i?'<small>['+keys[i][j]+']</small>':'')+'</button>').join('')+'</div>').join('')+'</div>'
}
function ask(){
 replyOrder=[];submissionNo=0
 q=drawQuestion();submitted=people.map(()=>null);phoneAnswers=lesson?.teams?lesson.seats.map(()=>null):[];won=[];goal=-1
 stage('quiz',quizSeconds()*1000,settle)
 lesson?.cue?.('shown',turn)
 banner(duel?'<b>같은 칸 대결</b>　'+duelTitle():area===4?'<b>공동 미션</b>　'+missionText()+' 성공!':'<b>'+areas[area]+'</b>　모두 함께 풀어요!')
 const pads=duel&&humans>1&&!lesson?.qr
 const controls=pads?duelPads():humans>1&&!lesson?.qr?'<div class="keys">'+people.slice(0,humans).map((p,i)=>'<div id="key'+i+'">'+p.name+' '+keys[i].slice(0,q.options.length).split('').join(' ')+'</div>').join('')+'</div>':''
 render('<div class="nav"><span class="tag">'+quizText()+'　·　'+(area===4?'공동 미션':surprise)+'</span><strong id="clock">'+lengthMs/1000+'초</strong></div>'+bar()+'<div class="eyebrow">'+(area===4?'':rewards.differential?'내 차례 +'+baseReward(q)+' / 다른 팀 +'+correctCoins(q,(active+1)%people.length)+'코인 · ':'정답 +'+baseReward(q)+'코인 · ')+(q.attempt>1?'다시 도전 · ':'')+esc(q.title)+'</div><h2 class="prompt">'+esc(q.text)+'</h2><div class="answers">'+q.options.map((a,i)=>'<button class="ans" '+(pads?'disabled ':'')+'data-a="'+i+'"><i>'+(i+1)+'</i>'+esc(a)+'</button>').join('')+'</div>'+controls+(area===4?'':eventText())+'<div class="hint" id="reply">'+(lesson?.qr?'휴대폰에서 답을 선택하세요.':pads?'자기 팀 번호를 누르세요. 먼저 맞히면 승리!':humans===1?'보기를 누르거나 숫자 1~'+q.options.length+'로 답해요':'팀별 키를 누르거나 '+people[0].name+'부터 차례로 터치')+'</div>')
}
let phoneAnswers=[]
const membersOf=team=>lesson.seats.flatMap((t,i)=>t===team?[i]:[])
const controllerOf=team=>{
 const members=membersOf(team)
 return members[(round()-1)%members.length]
}
// Count one vote per phone. Ties prefer the controller, then seat order.
function vote(team){
 const members=membersOf(team),scores=q.options.map(()=>0)
 for(const i of members)if(phoneAnswers[i]!=null)scores[phoneAnswers[i]]++
 const best=Math.max(...scores)
 if(!best)return null
 return phoneAnswers[[controllerOf(team),...members].find(i=>scores[phoneAnswers[i]]===best)]
}
function answerPhone(i,index){
 if(!lesson.teams)return answer(i,index)
 if(phoneAnswers[i]!=null)return
 if(phoneAnswers.every(a=>a==null))lesson.cue?.('submitted',turn)
 replyOrder[i]=++submissionNo
 phoneAnswers[i]=index
 const team=lesson.seats[i]
 if(membersOf(team).every(m=>phoneAnswers[m]!=null))submitted[team]=vote(team)
 refresh()
 if(phoneAnswers.every(a=>a!=null))return settle()
 $('reply').textContent=phoneAnswers.filter(a=>a!=null).length+' / '+phoneAnswers.length+'명 제출'
}
function answer(i,j){
 if(phase!=='quiz'||overview||paused||submitted[i]!=null||i<0||i>=humans||!Number.isInteger(j)||j<0||j>=q.options.length)return
 if(submitted.slice(0,humans).every(a=>a==null))lesson?.cue?.('submitted',turn)
 replyOrder[i]=++submissionNo
 submitted[i]=j;sound(448,.068,659);refresh()
 if(humans>1&&!lesson?.qr)$('key'+i).classList.add('locked')
 let pending=submitted.slice(0,humans).findIndex(a=>a===null)
 if(pending<0){settle();return}
 $('reply').textContent=lesson?.qr?'휴대폰에서 답을 선택하세요.':duel?'자기 팀 번호를 누르세요. 먼저 맞히면 승리!':'터치 차례 · '+people[pending].name+' 팀'
}
function aiReply(i){
 replyOrder[i]=++submissionNo
 const key=q.options.indexOf(q.answer)
 submitted[i]=Math.random()<[0,.76,.61,.72][i]?key:(key+1+Math.floor(Math.random()*(q.options.length-1)))%q.options.length
}
function settle(){
 lesson?.cue?.('revealed',turn)
 let key=q.options.indexOf(q.answer)
 if(lesson?.teams)submitted=people.map(p=>vote(p.id))
 for(let i=humans;i<people.length;i++)if(submitted[i]==null)aiReply(i)
 won=submitted.map(a=>a===key)
 trackPractice()
 const count=won.filter(Boolean).length,party=area===4,success=party?count>=majority():won.slice(0,humans).some(Boolean)
 prize=people.map((p,i)=>{
  if(party&&won[i])p.guard=true
  let gain=0
  const streakGain=party?0:awardProgress(p,won[i])
  if(!party&&won[i]){
    gain=correctCoins(q,i)+(i===active?pickups.length*3+extraCoins:0)
    if(surprise==='둘씩 짝꿍전'&&won[mates[i]])gain+=2
    if(visit==='lucky')gain+=3
    if(p.gold){gain*=2;p.gold=false}
    gain+=streakGain
    p.points+=gain
  }
  return gain
 })
 if(duel)judgeDuel()
 if(!party&&won[active])pickups.forEach(k=>loot.delete(k))
 collected.clear()
 historyLog.push({...q,personal:phoneAnswers.slice(),submitted:submitted.slice(0,humans),won:won.slice(0,humans)})
 goal=-1;bonus=[]
 const litByPlayer=won.slice(0,humans).some(Boolean)
 const light=success||litByPlayer
 if(light){
   const preferred=order[area].concat([0,2,3,5,7,4,6,1,9,8,10,11])
   goal=preferred.find(i=>!opened.has(i))??-1
   if(goal>=0){
     opened.add(goal)
     // Even in a one-round game all 12 decorations can come to life.
     litSteps++
     let target=Math.round(12*litSteps/gamePlan.count)
     for(const id of [2,0,5,3,1,7,6,4,8,9,10,11]){
       if(opened.size>=target)break
       if(!opened.has(id)){opened.add(id);bonus.push(id)}
     }
   }
 }
 stage('reward',won.slice(0,humans).includes(false)?4700:party?3600:3000,endQuiz)
 $('clock').textContent=count+'팀 정답'
 $('meter').parentElement.hidden=true
 panel.querySelectorAll('[data-a]').forEach((b,i)=>{
   b.disabled=true
   if(i===key)b.classList.add('good')
   else if(submitted.slice(0,humans).includes(i))b.classList.add('bad')
 })
 const reply=$('reply')
 reply.className='feedback '+(light?'good':'bad')
 panel.querySelector('.evt')?.remove()
 panel.querySelector('.duelPads')?.remove()
 reply.textContent=(party?(success?'공동 미션 성공! ':litByPlayer?'개인 성공! 팀 목표는 다음에 도전해요. ':'함께 다시 봐요. '):humans===1?(won[0]?'정답! +'+prize[0]+'　':submitted[0]===null?'시간 종료　':'다시 기억해요! '):'정답 '+(key+1)+'번　')+(!won.slice(0,humans).every(Boolean)&&!q.hint.includes(q.answer+' = ')?'정답 '+q.answer+' · ':'')+q.hint
 if(duel)reply.textContent=duel.result+' · '+reply.textContent
 panel.scrollTop=panel.scrollHeight
 banner(light?'<b>✦</b> '+(goal>=0?changes[goal]+(bonus.length?'　<b>+ '+bonus.length+'곳 더!</b>':''):'항구에 축제의 불꽃이 터져요!'):'정답은 <b>'+esc(q.answer)+'</b>')
 if(light){burst(party?100:54);chime()}else sound(348,.2,283)
}
function hasItem(p,id){return id==='guard'?p.guard:id==='dash'?p.dash:p.bag.has(id)}
function giveItem(p,id){
 received=id
 if(id==='guard')p.guard=true
 else if(id==='dash')p.dash=1
 else p.bag.add(id)
}
const prices={guard:2,dash:2,splash:3,fog:2,trap:2,magnet:9,warp:4,swap:4,double:4,gold:5,mirror:6,thief:5}
function storeStock(){return Object.keys(prices).filter(id=>moreRounds()||defenses.includes(id)&&active<people.length-1&&hasMove(active+1))}
function canBuy(p,id){return storeStock().includes(id)&&p.points>=prices[id]&&!hasItem(p,id)&&!(id==='gold'&&p.gold)}
function buyItem(id){
 if(phase!=='shop')return
 const p=people[active]
 if(id==='skip')return after()
 if(!canBuy(p,id))return
 p.points-=prices[id];giveItem(p,id)
 stage('bought',1500,after);held=id;sound(560,.23,1040)
 render('<div class="center"><div class="toyPrize">'+prop(id)+'</div><h2>'+gear[id][0]+' 획득!</h2><div class="box">남은 코인 '+p.points+'개</div></div>')
}
function openStore(){
 const p=people[active],auto=bot(active)
 const stock=storeStock()
 const legal=stock.filter(id=>canBuy(p,id))
 if(!stock.length||!legal.length){
   stage('bought',1500,after)
   render('<div class="center"><h2>아이템 상점</h2><p>'+(stock.length?'지금 살 수 있는 아이템이 없어요.':'마지막 이동이에요. 코인을 지켜요!')+'</p></div>')
   return
 }
 stage('shop',auto?1400:22000,()=>buyItem(auto&&moreRounds()?shuffle(legal)[0]:'skip'))
 render('<div class="itemTurn"><div class="who">'+p.name+' 팀 · 상점 · '+p.points+'코인</div><p class="itemLead">한 개만 구매할 수 있어요. 쓴 만큼 점수가 줄어요.</p>'+bar()+
 '<div class="powers storeGrid">'+stock.map(id=>'<button class="power '+id+'" data-buy="'+id+'" '+(!canBuy(p,id)||auto?'disabled':'')+'>'+prop(id)+'<span>'+gear[id][0]+' '+prices[id]+'코인<small>'+gear[id][1]+'</small></span></button>').join('')+'</div>'+
 (auto?'컴퓨터가 고르고 있어요':'<button class="btn" data-buy="skip">지나가기</button>')+'</div>')
}
function after(){
 duel=null;visit=''
 turn++
 if(!byCoins&&turn>=gamePlan.count){
   // No next roll: settle unspent tickets equally, before calculating the final standings.
   for(const p of people){
     p.cashout=p.tickets.reduce((total,special)=>total+(special?10:3),0)
     p.points+=p.cashout;p.tickets=[]
   }
   return finish()
 }
 if(turn%cycle()===people.length){
   area=4
   stage('team',1850,ask)
   banner('<b>우리 반 힘을 모아요!</b>')
   render('<div class="center"><div class="who">'+people.map((_,i)=>avatar(i)).join('')+'</div><h2>공동 미션</h2><p class="intro">'+missionText()+' 맞히면<br>마을의 새 장식이 열려요.<br>정답 팀은 방패도 충전해요!</p>'+bar()+'</div>');return
 }
 rollPrompt()
}
function finish(){
 stage('end');showTime=now;burst(145);chime()
 let sorted=[...people].sort((a,b)=>b.points-a.points)
 const victors=sorted.filter(p=>p.points===sorted[0].points)
 banner(opened.size===12?'<b>축제 완성!</b> 마을 전체가 깨어났어요!':opened.size?'마을 곳곳에 <b>'+opened.size+'개의 변화!</b>':'다시 도전해 봐요!')
 render('<div class="center"><div class="eyebrow">'+(reachedGoal()?coinGoal+'코인 달성':'항구 축제')+'　·　최종 순위</div><h2>'+(victors.length===1?victors[0].name+' 팀 우승!':'공동 우승!')+'</h2></div>'+
 sorted.map(p=>'<div class="rank '+(victors.includes(p)?'top':'')+'">'+(1+sorted.findIndex(a=>a.points===p.points))+'위 '+avatar(p.id)+p.name+' <span class="dim">'+humanName(p.id)+(p.cashout?' · 남은 추첨권 +'+p.cashout:'')+'</span><b>'+p.points+'코인'+'</b></div>').join('')+
 (reviewQueue.size&&!(gamePlan.scaled&&mode===0&&repeatMode)?'<button class="secondary drill" id="drill">남은 오답·미응답 '+reviewQueue.size+'개 함께 풀기</button>':'<p class="hint">공동 미션은 팀 점수에 포함되지 않아요.</p>')+'<button class="secondary" id="review">내 답과 정답 보기</button><button class="btn" id="again">다시 준비하기</button>')
}
function reset(){
 rewardPage=false;lesson?.leave?.()
 historyLog=[];reviewQueue.clear();opened.clear();bonus=[];particles=[];people.forEach((p,i)=>{p.pos=startCell(i,people.length);p.points=0});turn=active=0;won=[];goal=-1;setup()
}
function setWordLimit(value){
 const n=Math.max(1,Math.min(gamePlan.capacity,Math.trunc(value)))
 wordLimit=n===gamePlan.capacity?null:n
 gamePlan=questionPlan()
}
panel.addEventListener('input',e=>{
 if(e.target.id!=='wordCount'||phase!=='ready')return
 const field=e.target
 if(field.value==='')return
 setWordLimit(field.valueAsNumber)
 if(field.valueAsNumber!==gamePlan.word)field.value=gamePlan.word
 panel.querySelector('[data-words="-1"]').disabled=gamePlan.word<=1
 panel.querySelector('[data-words="1"]').disabled=gamePlan.word>=gamePlan.capacity
 panel.querySelector('[data-words="all"]').setAttribute('aria-pressed',String(wordLimit===null))
 panel.querySelector('.lengthHint').textContent=planText(gamePlan)
 panel.querySelector('.estimate').outerHTML=durationBar(gamePlan)
 panel.querySelector('.materials').outerHTML=sourceControls(gamePlan)
 if(lesson&&!lesson.materials)panel.querySelectorAll('[data-source]').forEach(b=>b.disabled=true)
})
panel.addEventListener('focusout',e=>{
 if(e.target.id==='wordCount')e.target.value=gamePlan.word
})
panel.addEventListener('click',e=>{
 const b=e.target.closest('button')
 if(!b||b.disabled||paused||overview)return
 let d=b.dataset
 if(phase==='ready'&&d.source){chooseMaterial(d.source);return}
 if(phase==='ready'&&gamePlan.scaled&&d.words){
   setWordLimit(d.words==='all'?gamePlan.capacity:gamePlan.word+Number(d.words))
   setup();sound();return
 }
 if(phase==='ready'&&(d.amount||d.adjust)){
   if(byCoins)coinGoal=Math.min(200,Math.max(10,d.amount?+d.amount:coinGoal+10*Number(d.adjust)))
   else rounds=Math.min(10,Math.max(1,d.amount?Number(d.amount)/5:rounds+Number(d.adjust)))
   setup();sound();return
 }
 if(phase==='ready'&&d.audition)return openItemTheater(exhibit)
 if(phase==='ready'&&d.toy){exhibit=d.toy;setup();sound();return}
 if(phase==='ready'&&d.page){rewardPage=d.page==='toys'?'toys':d.page==='rewards';setup();sound();return}
 if(d.setting){
   if(Object.hasOwn(rewardDefaults,d.setting))rewards[d.setting]=d.setting==='threshold'?[3,5,7][+d.index]:d.index==='0'
   if(d.setting==='duels')duels=d.index==='0'
   if(d.setting==='repeat')repeatMode=+d.index
   if(d.setting==='mode')mode=+d.index
   if(d.setting==='ending')byCoins=d.index==='1'
   if(d.setting==='players'&&d.index!=null){humans=+d.index+1;selections=selections.slice(0,humans)}
   setup();sound();return
 }
 if(d.path!=null&&phase==='choose')walk(+d.path)
 if(d.player!=null&&duel&&!lesson?.qr)return answer(+d.player,+d.choice)
 if(d.a!=null&&!lesson?.qr&&!(duel&&humans>1)){answer(submitted.findIndex(a=>a===null),+d.a);b.blur()}
 if(b.id==='start'){
   if(lesson?.save||lesson?.qr)return lesson.prepare()
   chooseHeroes()
 }
 if(b.id==='roll'&&phase==='roll')roll()
 if(d.buy)buyItem(d.buy)
 if(d.power)pickTarget(d.power)
 if(d.victim!=null)launch(d.tool,+d.victim)
 if(b.id==='cancelAim'&&phase==='target')rollPrompt()
 if(phase==='defend'&&!bot(action.id)&&['blockHit','saveShield','reflectHit'].includes(b.id))resolveHit(b.id==='reflectHit'?'mirror':b.id==='blockHit')
 if(b.id==='again')reset()
 if(b.id==='review')review()
 if(b.id==='drill'&&phase==='end')practice()
})
function previewPath(e){
 const b=e.target.closest('[data-path]');if(b&&phase==='choose')peek=choices[b.dataset.path].path
}
panel.addEventListener('pointerover',previewPath)
panel.addEventListener('focusin',previewPath)
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&overview){toggleMap();return}
 if(e.repeat||overview||paused||e.ctrlKey||e.metaKey||e.altKey)return
 if(phase==='quiz'&&!lesson?.qr)keys.slice(0,humans).forEach((s,i)=>{
   const j=s.indexOf(e.code.replace(/^Key|^Digit|^Numpad/,''));if(j>=0)answer(i,j)
 })
 if(e.code==='Space'&&phase==='roll'&&!bot(active)){e.preventDefault();roll()}
})
function showDialog(html){
 paused=true;syncMusic();dialog.innerHTML=html+'<button class="btn" id="back">'+(phase==='ready'||phase==='end'?'닫기':'계속하기')+'</button>'
 dialog.showModal();$('back').onclick=()=>dialog.close()
 if($('exit'))$('exit').onclick=()=>{dialog.close();reset()}
 if($('rankNow'))$('rankNow').onclick=()=>{dialog.close();finish()}
}
dialog.addEventListener('close',()=>{paused=false;prior=performance.now();syncMusic()})
let selections=[]
function fillHeroes(picks,count){
 const free=shuffle(castList.map((_,id)=>id).filter(id=>!picks.includes(id)))
 return Array.from({length:count},(_,i)=>picks[i]??free.pop())
}
function assignHeroes(picks){
 const team=fillHeroes(picks,people.length)
 people.forEach((player,i)=>{
   const hero=team[i],{name,tone}=castList[hero]
   Object.assign(player,{hero,name,tone})
 })
 world.syncParty?.()
}
function chooseHeroes(){
 if(phase!=='ready'||overview||dialog.open)return
 paused=true
 selections=Array.from({length:humans},(_,i)=>selections[i]??null)
 let seat=selections.indexOf(null)
 dialog.innerHTML='<div class="roster"><div class="rosterTitle"><h2 id="turnTitle" aria-live="polite"></h2><button id="castSound"></button></div>'+
   '<div class="seats">'+selections.map((_,i)=>'<button data-seat="'+i+'"></button>').join('')+'</div>'+
   '<div class="lineup">'+castList.map(({name,tint},id)=>
     '<button data-hero="'+id+'" style="--tint:'+tint+'"><img src="'+world.portraits[id].full+'" alt=""><span>'+name+'</span><b></b></button>'
   ).join('')+'</div><div class="castHint"><span id="castHint"></span><output id="greeting" lang="en"></output></div>'+
   '<div class="castActions"><button id="toSetup">‹ 설정으로</button><button id="randomCast"></button>'+
   '<button class="btn" id="playParty">'+ico('play')+'게임 시작</button></div></div>'
 const slots=dialog.querySelectorAll('[data-seat]'),cards=dialog.querySelectorAll('[data-hero]')
 // A single media element keeps rapid selections from talking over each other.
 const voice=new Audio(),caption=$('greeting'),mute=$('castSound')
 dialog.append(voice)
 let clearCaption
 function stopGreeting(){
   voice.pause()
   clearTimeout(clearCaption)
   caption.textContent=''
 }
 function sayHello(id){
   stopGreeting()
   const clip=partyGreetings[castList[id].name]
   caption.textContent=clip.text
   clearCaption=setTimeout(()=>{caption.textContent=''},1800)
   if(!sfx)return
   voice.src=clip.src
   voice.play().catch(error=>{
     if(error.name!=='AbortError')console.warn('캐릭터 음성을 재생하지 못했어요.',error.name)
   })
 }
 function updateMute(){
   mute.innerHTML=ico(sfx?'volume':'mute')
   mute.setAttribute('aria-label',sfx?'게임 소리 끄기':'게임 소리 켜기')
 }
 mute.onclick=()=>{stopGreeting();toggleSound();updateMute()}
 updateMute()
 dialog.addEventListener('close',stopGreeting,{once:true})
 function refreshCast(){
   const ready=!selections.includes(null)
   $('turnTitle').textContent=seat<0?'탐험대 준비 완료!':seatName(seat)+' 캐릭터를 골라 주세요'
   slots.forEach((button,i)=>{
     const hero=selections[i]
     button.setAttribute('aria-pressed',i===seat)
     button.innerHTML=seatName(i)+' '+(hero==null?'?':portrait(hero)+castList[hero].name)
   })
   cards.forEach((button,id)=>{
     const owner=selections.indexOf(id)
     button.disabled=owner>=0||(seat<0&&humans>1)
     button.querySelector('b').textContent=owner<0?'':seatName(owner)
   })
   $('castHint').textContent=(seat<0&&humans>1?'바꾸려면 위에서 내 번호를 누르세요.':humans===1?'원하는 캐릭터를 누르세요.':'한 명씩 원하는 캐릭터를 눌러 주세요.')+(humans<4?' 남은 자리는 컴퓨터가 맡아요.':'')
   $('randomCast').textContent=ready?'다시 섞기':'자동 선택'
   if(lesson?.qr)$('castHint').textContent=lesson.teams?'팀별 첫 번째 번호가 캐릭터를 골라요.':'각자 휴대폰에서 캐릭터를 고르면 선생님이 시작해요.'
   $('playParty').disabled=!ready
 }
 slots.forEach((button,i)=>button.onclick=()=>{seat=i;refreshCast()})
 cards.forEach((button,id)=>{
   button.onpointerenter=e=>{
     if(e.pointerType==='mouse'&&!button.disabled)world.greet(id,false)
   }
   button.onfocus=()=>{if(button.matches(':focus-visible'))world.greet(id,false)}
   button.onclick=()=>{
     selections[Math.max(0,seat)]=id
     seat=selections.indexOf(null)
     world.greet(id);sayHello(id);refreshCast()
   }
 })
 $('randomCast').onclick=()=>{
   stopGreeting()
   const previous=selections
   selections=fillHeroes(selections.includes(null)?selections:[],humans)
   selections.forEach((id,i)=>{if(id!==previous[i])world.greet(id)})
   seat=-1;sound();refreshCast()
 }
 $('toSetup').onclick=()=>dialog.close()
 $('playParty').onclick=()=>{assignHeroes(selections);dialog.close();start()}
 refreshCast();dialog.showModal()
 world.openGallery(dialog.querySelector('.lineup'))
}
$('castView').onclick=chooseHeroes
function review(){
 const report=historyLog.map((v,i)=>'<div>'+(i+1)+'. '+(v.attempt>1?'['+(v.origin+1)+'번 다시 도전] ':'')+esc(v.text)+'<b>정답 · '+esc(v.answer)+'</b>'+ (v.personal.length?v.personal.map((a,j)=>(j+1)+'P '+(a==null?'미응답':esc(v.options[a]))).join(' / ')+'<br>':'')+v.submitted.map((a,j)=>people[j].name+' '+(a==null?'미응답':esc(v.options[a])+(v.won[j]?' ✓':' ×'))).join(' / ')+'<p>'+esc(v.hint)+'</p></div>').join('')
 showDialog('<h2>한 번 더 기억해요</h2><p>'+people.slice(0,humans).map((p,i)=>{
   const first=historyLog.filter(v=>v.attempt===1),misses=first.filter(v=>!v.won[i])
   const fixed=misses.filter(v=>historyLog.some(r=>r.origin===v.origin&&r.attempt>1&&r.won[i]))
   const waiting=misses.filter(v=>!historyLog.some(r=>r.origin===v.origin&&r.attempt>1))
   return p.name+' · 첫 시도 '+(first.length-misses.length)+'/'+first.length+' · 재도전 성공 '+fixed.length+' · 재출제 안 됨 '+waiting.length
 }).join('<br>')+'</p><div class="review">'+report+'</div>')
}
$('pause').onclick=()=>showDialog('<h2>잠시 멈췄어요</h2><p class="center">지금까지 밝힌 마을 시설 '+opened.size+' / 12</p><button class="secondary" id="rankNow">현재 순위로 마치기</button><button class="secondary" id="exit">게임을 끝내고 처음으로</button>')
$('help').onclick=()=>showDialog('<h2>항구에 축제를 열어요!</h2><p>새 판마다 함정, 상점, 행운의 별, 선물 위치가 바뀌어요. 선물에 도착하면 아이템 하나를 받고 상점에서는 퀴즈 후 점수로 아이템을 사요. 1점은 1코인이에요.</p>'+(rewards.supplies?'<p>주사위를 굴리기 전에 쓸 수 있는 아이템이 2개 미만이면 1개를 받아요. 선물 칸을 지나쳐도 없는 방패를 한 번에 1개까지 받아요.</p>':'')+'<p>① 주사위 전에 아이템을 하나 쓸 수 있어요. 물풍선은 상대를 2칸 밀고 내 정답에 3점 추가, 먹구름은 다음 주사위를 1~3으로 제한하고 로켓과 더블 주사위를 잠가요. 젤리 함정을 밟으면 멈추고 이번 이동의 예정 코인을 놓쳐요. 자기 함정은 안전해요.</p><details class="gearGuide"><summary>아이템 12종 · 효과와 가격 보기</summary>'+Object.entries(prices).map(([id,cost])=>'<div>'+ico(id)+'<b>'+gear[id][0]+'</b><span>'+gear[id][1]+'</span>'+cost+'코인</div>').join('')+'<p>자석은 잔액까지만, 도둑 가방은 내게 없는 아이템만 가져와요. 순간이동하면 도착한 함정은 사라져요. 황금 주머니는 다음 일반 퀴즈 정답 보상을 두 배로 줘요. 대결 승리 보너스는 그대로예요. 반사 방패는 공격을 한 번 돌려보내요. 자리 교환과 주인 없는 함정은 취소해요.</p></details><p>방패로 한 번 막을 수 있어요. 공동 미션에서 맞히면 방패를 다시 얻어요. 숫자가 멈추면 가고 싶은 길을 고르세요. 섬으로 가는 다리와 지름길을 골라 보세요. 로켓은 한 번에 3칸 더 가요. 특별한 표시가 없는 기차 칸에 도착하면 충전돼요.</p><p>같은 칸 대결을 켜면 도착한 칸에 있는 상대 한 팀과 대결해요. 먼저 정답을 맞히면 5코인을 더 받아요. QR 팀전은 팀 답이 맞아야 하고, 팀에서 처음 맞힌 순서로 겨뤄요. 패자는 최대 3코인을 잃고 무작위 빈칸으로 이동해요. 둘 다 틀리거나 답을 못 내면 무승부예요.</p><p>② 누가 도착해도 모두 함께 풀어요. 난이도에 따라 3·5·8코인을 받아요. 차등 지급에서는 다른 팀 차례에 1·2·3코인을 받아요. 공동 미션은 코인과 연속 기록에서 제외해요. 길 위 금화는 이동 팀이 정답을 맞히면 한 개당 3코인 적립, 짝꿍전은 둘 다 맞히면 각각 2점 추가, 행운 이벤트는 정답 팀마다 3점 추가예요. 직접 참여한 팀이 한 팀이라도 맞히면 마을 시설이 하나씩 깨어나요.</p><details class="gearGuide"><summary>행운 게이지와 연속 정답</summary><p>다른 팀 차례에 맞히면 행운 +1. 게이지를 채우면 다음 내 차례에 자동으로 뽑아요. 연속 보너스를 켜면 3연속 행운 +1, 5연속 3코인, 10연속 특별 추첨 후 10개마다 반복해요. 추첨을 끄면 5연속마다 3코인이에요.</p><p>기본 확률은 3코인 30%, 5코인 20%, 방어 15%, 주사위 15%, 공격 10%, 10코인 7%, 희귀 3%예요. 역전 보너스로 하위권은 3코인이 22%, 10코인이 12%, 희귀가 6%예요. 특별 추첨은 10코인과 희귀가 반반이에요. 문제 수로 끝나면 남은 추첨권은 3코인, 특별권은 10코인이 돼요.</p></details><p>③ 모두 한 번씩 이동하면 공동 미션! 과반수가 맞히면 공동 미션 성공! 직접 참여한 팀의 정답도 마을을 밝혀요. 문제 수 모드는 모두 같은 수의 문제를 풀고 최고 점수가 우승해요. 목표 코인 모드는 현재 잔액이 목표에 도달하면 끝나요. 동시에 달성하면 잔액이 가장 많은 팀이 이겨요. 동점이면 공동 우승이에요.</p><div class="box">내 단어장으로 문제 수를 정하면 단어는 한 번씩 나오고 오답은 게임이 끝난 뒤 복습해요. 그 외에는 오답 복습을 자동으로 두면 참여 팀이 틀리거나 놓친 문제가 두 문제 이상 뒤에 다시 나올 수 있어요. 보기는 다시 섞고 기본 문법 빈칸은 다른 문장으로 바꿔요. 마지막에는 순위와 별개로 남은 문제를 함께 풀 수 있어요.</div><div class="box">QR 참여 팀은 휴대폰에서 조작해요. 기본 게임은 같은 기기에서 팀별로 화면에 나온 보기 번호를 골라요.<br>1P 1234　2P QWER<br>3P ASDF　4P ZXCV<br>터치는 아직 답하지 않은 팀 순서예요. 빈자리는 컴퓨터 팀이 맡아요.</div>')
$('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{banner('브라우저의 전체 화면을 이용해 주세요.')}}
function toggleSound(){
 sfx=!sfx;blockedMusic=false;syncMusic()
 $('sound').innerHTML=ico(sfx?'volume':'mute')
 $('sound').setAttribute('aria-label',sfx?'게임 소리 끄기':'게임 소리 켜기')
 sound()
}
$('sound').setAttribute('aria-label','게임 소리 끄기')
$('sound').onclick=toggleSound
function chime(){sound(566,.24,1090);sound(846,.27,1620)}
const fx=$('fx'),fctx=fx.getContext('2d')
function burst(n){
 const r=$('board').getBoundingClientRect()
 for(let i=0;i<n;i++){
   const a=Math.random()*6.283,v=100+Math.random()*312
   particles.push({x:r.x+r.width*(.5+(n>75?(i%2?-.21:.21):0)),y:r.y+r.height*.44,dx:Math.cos(a)*v,dy:Math.sin(a)*v-160,age:0,c:['#ffe657','#ff5985','#ffffff','#ff9f1c','#6950ff','#7affbd'][i%6]})
 }
}
function confetti(dt){
 if(fx.width!==innerWidth||fx.height!==innerHeight){fx.width=innerWidth;fx.height=innerHeight}
 fctx.clearRect(0,0,fx.width,fx.height)
 particles=particles.filter(p=>p.age<1.55)
 for(const p of particles){
   p.age+=dt;p.x+=p.dx*dt;p.y+=p.dy*dt;p.dy+=517*dt
   fctx.save();fctx.translate(p.x,p.y);fctx.rotate(p.age*7+p.x);fctx.globalAlpha=Math.min(1,Math.max(0,(1.55-p.age)*2));fctx.fillStyle=p.c;fctx.fillRect(-4,-7,9,15);fctx.restore()
 }
}
function advance(dt){
 elapsed+=dt
 if(phase==='walk'&&Math.floor(elapsed/285)>Math.floor((elapsed-dt)/285)){
   const cell=route[Math.floor(elapsed/285)-1]
   if(loot.has(cell)){collected.add(cell);feedback.pickup()}
   else sound(320+elapsed*.2,.05,680)
 }
 if(phase==='quiz'){
   $('clock').textContent=Math.ceil(Math.max(0,lengthMs-elapsed)/1000)+'초'
   for(let i=humans;i<people.length;i++)if(elapsed>1340+i*810&&submitted[i]==null){aiReply(i);refresh()}
 }
 if(lengthMs&&$('meter')){
   $('meter').style.transform='scaleX('+Math.max(0,1-elapsed/lengthMs)+')'
   $('meter').parentElement.classList.toggle('low',elapsed/lengthMs>.78)
 }
 if(next&&elapsed>=lengthMs)next()
}
document.addEventListener('visibilitychange',()=>{prior=performance.now();syncMusic()})
function frame(t){
 requestAnimationFrame(frame)
 const dt=Math.min(200,Math.max(0,t-(prior||t)));prior=t
 if(document.hidden)return
 if(paused){world.drawCast(t);return}
 now+=dt
 if(theater)return theater.frame(dt,now)
 if(!overview)advance(dt)
 if(!overview&&phase==='end'&&opened.size>0&&now-showTime>1450&&elapsed<9500){burst(84);showTime=now}
 if(t-lastDraw<(phase==='ready'?40:21))return
 const gap=(t-lastDraw)/1000
 lastDraw=t
 world.frame(now,{power:phase==='hold'?rollPower:'',exhibit:phase==='ready'&&rewardPage==='toys'?exhibit:'',held:phase==='impact'&&action?.block?action.mirror?'mirror':'guard':held,phase,specials,duel,opened,active,k:lengthMs?elapsed/lengthMs:0,route,peek,won,goal,bonus,overview,loot,collected,action,traps,boost,preview:phase==='ready'})
 confetti(Math.min(gap,dt/1000+.018))
 if(!overview)feedback.paint(fctx,fx.width,fx.height)
}
setup();requestAnimationFrame(frame)
