// Preview the live character rig without starting a turn, opening a room,
// consuming inventory or submitting answers. Never change the lesson clock.
function openItemTheater(first){
 if(theater||phase!=='ready'||dialog.open||!gear[first]||people.length<2)return
 if(overview)toggleMap()
 const prevFocus=document.activeElement
 const captions={
   splash:['몸을 비틀어 물풍선을 던져요','물보라와 함께 두 칸 밀려요'],
   trap:['몸을 낮춰 젤리를 깔아요','발이 붙어 버둥거려요'],
   fog:['회전하며 먹구름을 불러요','비를 피해 머리를 감싸요'],
   dash:['몸을 웅크렸다가 로켓을 점화해요','불꽃을 뿜으며 세 칸 더 달려요'],
   magnet:['두 손으로 자석을 당겨요','코인을 붙잡으려 발을 굴러요'],
   warp:['손을 돌려 차원의 문을 열어요','소용돌이에 빨려 들어가요'],
   swap:['점프하며 자리를 바꿔요','서로 반대 방향으로 돌아요'],
   double:['양손으로 주사위를 띄워요','두 주사위의 눈을 더해요'],
   gold:['주머니를 끌어안고 들어 올려요','다음 정답의 코인이 두 배가 돼요'],
   mirror:['반사 방패로 받아쳐요','공격한 쪽이 물풍선에 맞아요'],
   thief:['살금살금 가방을 내밀어요','빈 주머니를 뒤지며 놀라요'],
   guard:['방패를 들고 충격을 버텨요','물풍선이 튕겨 나가요']
 }
 const root=document.createElement('section')
 root.className='theater'
 root.setAttribute('aria-label','아이템 동작 미리보기')
 root.innerHTML='<div class="reel"><div><b id="clipPart"></b> <span id="clipLine"></span></div><div class="scrub"><button id="freeze">일시 정지</button><input type="range" aria-label="동작 재생 위치" id="timeline" min="0" max="1000" value="0"><button id="again">다시 보기</button></div></div>'+
  '<aside><div class="theaterTop"><b>아이템 동작</b><button id="clipSound" aria-pressed="false">효과음 켜기</button><button id="backBoard">게임 설정으로</button></div>'+
  '<div class="toyShelf">'+Object.keys(captions).map(id=>'<button data-clip="'+id+'">'+prop(id)+'<b>'+gear[id][0]+'</b></button>').join('')+'</div>'+
  '<div class="theaterInfo"><strong id="clipTitle"></strong><span id="clipNote"></span></div><button id="nextClip" class="btn">다음 아이템 ›</button></aside>'
 document.body.classList.add('testing')
 document.body.append(root)
 const slider=$('timeline'),pause=$('freeze')
 const features=new Set(changes.map((_,i)=>i))
 const base={active:0,opened:features,goal:-1,won:[],bonus:[],route:[],peek:[],loot:new Set(),collected:new Set(),specials:new Map(),traps:new Map(),overview:false,preview:false}
 let id,clips,total,time,freeze=false,cut=true,lastPhase='',clock=0,width,height
 const soundButton=$('clipSound')
 let audible=false
 function listen(on){
   audible=on
   soundButton.setAttribute('aria-pressed',String(on))
   soundButton.textContent=on?'효과음 끄기':'효과음 켜기'
   if(!on)feedback.quiet()
 }
 function stop(value){if(value)feedback.quiet();freeze=value;pause.textContent=value?'계속 보기':'일시 정지'}
 function choose(name){
   feedback.quiet()
   id=name;time=0;lastPhase='';cut=true;stop(false)
   const block=id==='guard',mirror=id==='mirror',self=selfTools.includes(id)
   const type=block||mirror?'splash':id
   const a={type,from:0,id:1,cell:1}
   const result={...a,block,mirror,reflected:mirror,beneficiary:mirror?1:0,id:mirror?0:1}
   if(!block&&type==='splash')result.push=mirror?[21,20]:[0,23]
   if(id==='magnet')result.amount=8
   if(id==='thief')result.stolen='dash'
   if(id==='warp')result.moves={1:4}
   if(id==='swap')result.moves={1:22,0:1}
   if(self)world.roll(3,id==='double'?4:0)
   clips=self?[{phase:'dice',held:id,ms:diceSpinMs},{phase:'hold',power:id,ms:diceHoldMs},
     ...(id==='dash'?[{phase:'walk',boost:3,route:[23,0,1,2,3,4],ms:1710}]:[])]:
    [{phase:'cast',action:a,ms:1570},
     ...(mirror?[{phase:'parry',action:a,ms:1120}]:[]),
     {phase:'impact',action:result,held:block?'guard':'',ms:result.moves||result.amount||result.stolen?1800:1350}]
   total=clips.reduce((n,c)=>n+c.ms,0)
   $('clipTitle').textContent=gear[id][0]
   $('clipNote').textContent=gear[id][1]
   for(const b of root.querySelectorAll('[data-clip]'))b.setAttribute('aria-pressed',String(b.dataset.clip===id))
 }
 function frame(dt){
   if(freeze&&!cut&&width===innerWidth&&height===innerHeight)return
   width=innerWidth;height=innerHeight
   if(!freeze){time+=dt;clock+=dt}
   if(time>total+800){time=0;cut=true}
   let pos=Math.min(total,time),part=clips[0]
   for(const c of clips){part=c;if(pos<=c.ms)break;pos-=c.ms}
   if(lastPhase!==part.phase){
     if(audible&&!freeze)feedback.itemCue(part.phase,part.action,part.held)
     const start=part.phase==='cast'||part.phase==='dice'
     $('clipPart').textContent=part.phase==='parry'?'반사':start?'사용':selfTools.includes(id)?'효과':id==='guard'?'방어':'반응'
     $('clipLine').textContent=defenses.includes(id)&&start?'상대가 물풍선을 던져요':captions[id][start||part.phase==='parry'?0:1]
     lastPhase=part.phase
   }
   slider.value=String(Math.round(1000*Math.min(1,time/total)))
   // Bring both performers to the seafront for this frame only.
   const p=people[0],q=people[1],from=p.pos,to=q.pos
   try{
     p.pos=22;q.pos=1
     world.frame(clock,{...base,...part,k:pos/part.ms,cut})
   }finally{p.pos=from;q.pos=to}
   cut=false
 }
 function move(delta){
   const names=Object.keys(captions)
   choose(names[(names.indexOf(id)+names.length+delta)%names.length])
 }
 function close(){
   feedback.quiet()
   document.removeEventListener('keydown',key)
   document.body.classList.remove('testing');root.remove()
   theater=null;lastDraw=-100;exhibit=id
   if(rewardPage==='toys')setup()
   if(prevFocus?.isConnected)prevFocus.focus()
 }
 function key(e){
   if(e.key==='Escape')return close()
   if(e.target===slider||e.altKey||e.ctrlKey||e.metaKey)return
   if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();move(e.key==='ArrowRight'?1:-1)}
 }
 document.addEventListener('keydown',key)
 root.onclick=e=>{
   const b=e.target.closest('button')
   if(!b)return
   if(b.id==='clipSound'){
     if(!audible&&!sfx)toggleSound()
     listen(!audible)
     if(audible)choose(id)
     return
   }
   if(b.dataset.clip)choose(b.dataset.clip)
   if(b.id==='freeze')stop(!freeze)
   if(b.id==='again')choose(id)
   if(b.id==='nextClip')move(1)
   if(b.id==='backBoard')close()
 }
 slider.oninput=()=>{stop(true);time=total*Number(slider.value)/1000;cut=true}
 theater={frame}
 listen(sfx&&!!navigator.userActivation?.isActive)
 choose(first)
}
if(typeof location!=='undefined'){
 const requested=new URLSearchParams(location.search).get('items')
 if(requested&&Object.hasOwn(gear,requested))window.addEventListener('load',()=>openItemTheater(requested),{once:true})
}
