// Each effect is scoped to a board step. No delayed callbacks mutate game state.
const feedback=(()=>{
 const reduced=!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
 const colors={trap:'#f955bd',fog:'#9e86ff',magnet:'#ffae18',splash:'#21ceff',thief:'#ffa04b',swap:'#6affde',warp:'#ba87ff',guard:'#5ef3ff',mirror:'#b3fffa',gold:'#ffd930',dash:'#ff8245',double:'#73a4ff'}
 const labels={trap:'젤리에 붙잡혔어요!',fog:'먹구름! 다음 주사위 1~3',splash:'물풍선! 2칸 뒤로',magnet:'코인 자석',thief:'아이템 도둑',swap:'자리 교환!',warp:'함정으로 순간이동!',guard:'방어 성공!',mirror:'반사 성공!',gold:'정답 보상 2배!',dash:'로켓 +3칸!',double:'주사위 두 개!'}
 const voices={cast:['Take that!','Here we go!','Gotcha!'],danger:['Watch out!','Oh no!'],block:['Nice try!','Safe!'],mirror:['Back to you!','Surprise!'],impact:['Ouch!','Uh-oh!','Oh no!'],magnet:['My coins!','Oh no!'],flight:['Whoa!','Oops!'],drawResult:['Lucky me!','Yay!']}
 let last=[],delta=[],anchors=[],targets=[],kind='',phrase='',speaker=-1,voice=null,ticks=0,origin=null,flights=[],lastPickup=-500
 const playing=new Set()
 function quiet(){
   if(voice){window.speechSynthesis?.cancel();voice=null}
   for(const node of playing)node.stop()
   playing.clear()
 }
 function say(id,event){
   const lines=voices[event],s=window.speechSynthesis
   speaker=id;phrase=lines[Math.floor(Math.random()*lines.length)]
   if(!sfx||!s||!window.SpeechSynthesisUtterance||document.hidden||s.speaking||id<0)return
   const options=s.getVoices().filter(v=>v.localService&&/^en[-_]/i.test(v.lang))
   if(!options.length)return
   const hero=people[id].hero,u=new SpeechSynthesisUtterance(phrase)
   u.voice=options[hero%options.length];u.lang=u.voice.lang;u.pitch=.93+(hero%5)*.12
   u.rate=1.12+(hero%3)*.06;u.volume=.68
   u.onend=u.onerror=()=>{if(voice===u)voice=null}
   voice=u;s.speak(u)
 }
 // Short pitch sweeps, noise bursts and metal partials, synthesized on the board.
 function cue(type){
   if(!sfx||!window.AudioContext||document.hidden||paused)return
   ctx??=new AudioContext()
   if(ctx.state==='suspended')ctx.resume()
   function sweep(a,b,d,delay=0,wave='sine',gain=.085){
     const t=ctx.currentTime+delay,g=ctx.createGain(),noise=wave==='noise'
     const node=noise?ctx.createBufferSource():ctx.createOscillator()
     const tone=noise?ctx.createBiquadFilter():node
     if(noise){
       const buf=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*d),ctx.sampleRate),data=buf.getChannelData(0)
       for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1
       node.buffer=buf;node.connect(tone);tone.type='bandpass'
     }else node.type=wave
     tone.frequency.setValueAtTime(a,t);tone.frequency.exponentialRampToValueAtTime(b,t+d)
     g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(gain,t+.006);g.gain.exponentialRampToValueAtTime(.0001,t+d)
     tone.connect(g);g.connect(ctx.destination);playing.add(node);node.onended=()=>playing.delete(node);node.start(t);node.stop(t+d)
   }
   const ring=(f,t)=>{sweep(f,f,.29,t,'sine',.068);sweep(f*2.08,f*2.04,.15,t,'sine',.026)}
   switch(type){
    case 'gain':case 'pickup':case 'loss':{
      const up=type!=='loss'
      for(let i=0;i<(type==='pickup'?2:4);i++)ring(up?1040+i*255:1290-i*231,i*.087)
      break
    }
    // The first transient signals the wind-up. The second follows the release
    // at 31% of the 1.57 s cast. The landing waits for the actual decision.
    case 'throw-splash':
      sweep(320,730,.26,0,'triangle');sweep(840,410,.18,.19)
      sweep(960,3100,.47,.48,'noise',.26);break
    case 'throw-trap':
      sweep(510,114,.27);sweep(165,966,.28,.46,'triangle');break
    case 'throw-fog':
      sweep(170,1450,.83,0,'noise',.34);sweep(105,59,.65,.48,'triangle',.14);break
    case 'throw-magnet':
      for(let i=0;i<6;i++)sweep(148+i*53,290+i*62,.18,i*.118,'triangle',.1)
      break
    case 'throw-warp':
      sweep(145,1450,.95);sweep(160,1570,.87,.08);sweep(2230,265,.58,.5,'noise',.21);break
    case 'throw-swap':
      sweep(510,118,.29);sweep(299,1270,.32,.44);sweep(1270,299,.32,.7);break
    case 'throw-thief':
      sweep(1160,560,.084,0,'noise',.21);sweep(1120,490,.09,.2,'noise',.21)
      sweep(4550,804,.3,.47,'noise',.35);sweep(875,246,.17,.69);break
    case 'supply':
      sweep(192,514,.13,0,'triangle');ring(1710,.09);ring(2380,.156);break
    case 'dash':
      sweep(146,44,.28,0,'triangle',.18);sweep(225,3780,.9,.12,'noise',.41)
      sweep(95,610,.78,.17,'triangle',.1);break
    case 'warn':sweep(380,860,.2,0,'triangle');sweep(380,860,.19,.2,'triangle');break
    case 'trap':for(let i=0;i<4;i++)sweep(780-i*118,86,.2,i*.091,'triangle',.16);break
    case 'splash':sweep(4100,300,.58,0,'noise',.38);for(let i=0;i<6;i++)sweep(330+i*94,1470,.12,i*.045);break
    case 'fog':sweep(530,85,.96,0,'noise',.46);sweep(106,50,.53,.09,'triangle',.17);break
    case 'swap':case 'warp':case 'flight':
      sweep(240,1850,.61,0,'noise',.32);sweep(140,1320,.63,0,'triangle')
      if(type==='swap')sweep(1350,145,.63,.14);break
    case 'guard':case 'mirror':sweep(155,92,.13);ring(1360,0);ring(2010,.07);if(type==='mirror')sweep(415,2230,.38,.16);break
    case 'magnet':sweep(91,728,.65,0,'triangle');for(let i=0;i<6;i++)ring(860+i*158,.15+i*.095);break
    case 'thief':sweep(1320,280,.24);sweep(246,1200,.25,.27);break
    case 'double':sweep(156,67,.16);sweep(312,102,.18,.16);break
    case 'gold':sweep(2360,680,.28,0,'noise',.2);for(let i=0;i<6;i++)ring(1330+i%3*421,.1+i*.067);break
    case 'drawResult':for(let i=0;i<5;i++)ring(785+i*225,i*.074);break
    case 'hit':sweep(186,47,.29,0,'triangle',.22);sweep(820,144,.25,0,'noise',.2);break
    case 'tick':sweep(650+ticks*29,450,.057,0,'triangle');break
   }
 }
 function itemCue(step,a,power){
   if(step==='cast')cue('throw-'+a.type)
   else if(step==='parry')cue('mirror')
   else if(step==='impact'){
     if(!a.block)cue('hit')
     cue(a.block?(a.mirror?'mirror':'guard'):a.type)
   }else if(step==='dice'&&power)cue(power)
   else if(step==='planted')cue('trap')
   else if(step==='supply')cue('supply')
 }
 function reset(){last=[];lastPickup=-500}
 function pickup(){cue('pickup');lastPickup=now}
 function locate(pawns,project){
   if(phase==='ready')return
   anchors=pawns.map(({p})=>{const v=p.position;return project(v.x,v.y+1.22,v.z)})
 }
 function mobile(i){
   const coins=delta[i]||0,pack=(icon,label,kind)=>({icon,label,kind,coins})
   const a=action
   if(phase==='cast'||phase==='danger'||phase==='defend'){
     if(a.id===i)return pack('⚠️',gear[a.type][0]+(phase==='cast'&&a.type==='trap'?' 설치 중':' 경보!'),'danger')
     if(a.from===i)return pack('🎯',gear[a.type][0]+' 사용!','move')
   }
   if(phase==='parry')return a.id===i?pack('🪞','반사 방패!','good'):a.from===i?pack('⚠️','공격이 돌아와요!','danger'):undefined
   if(phase==='impact'){
     if(a.id===i)return a.block?pack('🛡️',labels.guard,'good'):pack('💥',(a.reflected?'반사당했어요! ':'')+(a.stolen?gear[a.stolen][0]+' 잃음':labels[a.type]),'hit')
     if(a.beneficiary===i)return pack(a.reflected?'🪞':'🎯',a.block?'상대가 막았어요':(a.reflected?'반사 성공! ':'')+(a.stolen?gear[a.stolen][0]+' 획득':labels[a.type].split('!')[0]+' 적중!'),a.block?'move':'good')
   }
   if(phase==='flight'&&duel.loser===i)return pack('💨','다른 칸으로 날아가요!','move')
   if(phase==='reward'&&duel?.loser===i)return pack('💨','대결 패배'+(duel.loss?' · −'+duel.loss+'코인':''),'hit')
   if(phase==='reward'&&duel?.winner===i)return pack('🏆','대결 승리 · 보너스 +5','good')
   if(phase==='dice'&&kind&&active===i)return pack('✨',labels[kind],'good')
   if(coins)return pack('🪙',coins>0?'코인 획득':'코인 사용',coins>0?'good':'move')
 }
 function begin(name){
   delta=people.map((p,i)=>name==='ready'?0:p.points-(last[i]??p.points))
   last=people.map(p=>p.points)
   kind='';phrase='';speaker=-1;ticks=0;flights=[];targets=[];origin=null
   itemCue(name,action,rollPower)
   if(name==='cast'||name==='danger'||name==='defend'){
     kind=action.type
     if(name!=='defend'){
       if(name==='danger')cue('warn')
       say(name==='cast'?action.from:action.id,name)
     }
   }else if(name==='impact'){
     kind=action.block?'guard':action.type
     say(action.reflected?action.beneficiary:action.id,action.reflected?'mirror':action.block?'block':kind==='magnet'?'magnet':'impact')
   }else if(name==='dice'){
     kind=rollPower
   }else if(name==='flight'||name==='drawResult'){
     cue(name);say(name==='flight'?duel.loser:active,name)
   }
   if(kind!=='magnet'){
     if(delta.some(n=>n>0))cue('gain')
     if(delta.some(n=>n<0)||name==='reward'&&duel?.loss)cue('loss')
   }
   if(!window.document)return
   const layer=$('encounter')
   layer.replaceChildren()
   function card(i,title,side,tone){
     const el=document.createElement('div')
     el.className='reaction '+side+' '+tone
     el.innerHTML=avatar(i)+'<div><small>'+esc(people[i].name)+(speaker===i?' · '+phrase:'')+'</small>'+title+'</div>'
     layer.append(el)
   }
   if(name==='impact'){
     const a=action,n=a.amount,stolen=a.stolen&&gear[a.stolen][0]
     card(a.id,a.block?labels.guard:n?'−'+n+' 코인':stolen?stolen+' 잃음':labels[kind],'right',a.block?'win':'hurt')
     if(a.beneficiary>=0){
       card(a.beneficiary,a.block?'공격 차단':(a.reflected?'반사! ':'')+(n?'+'+n+' 코인':stolen?stolen+' 획득':gear[kind][0]+' 적중'),'left',a.block?'hurt':'win')
       if(stolen)layer.insertAdjacentHTML('beforeend','<div class="itemPass">'+prop(a.stolen)+'</div>')
     }
   }else if(name==='cast'||name==='danger'){
     if(name==='cast')card(action.from,gear[kind][0],'left','win')
     card(action.id,'⚠ '+gear[kind][0],'right','hurt')
   }else if(name==='flight'||name==='drawResult'||name==='dice'&&kind){
     card(name==='flight'?duel.loser:active,name==='flight'?'날아가요!':labels[kind]||'당첨!','left',name==='flight'?'hurt':'win')
   }
   if(!delta.some(Boolean)&&!(name==='reward'&&duel?.loss))return
   const rect=el=>{const r=el.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]}
   const center=el=>[el.offsetLeft+el.offsetWidth/2,el.offsetTop+el.offsetHeight/2]
   const left=layer.querySelector('.left'),right=layer.querySelector('.right')
   if(name==='impact'&&action.amount&&left&&right)origin=[center(right),center(left)]
   targets=Array.from(document.querySelectorAll('#scores .score strong'),(el,i)=>{
     const diff=delta[i],loss=name==='reward'&&duel?.loser===i?duel.loss:0
     if(!diff&&!loss)return null
     const badge=document.createElement('span')
     badge.className='add coinDelta'+(diff<0?' debit':'')
     badge.textContent=loss&&prize[i]?'+'+prize[i]+' −'+loss:(diff>0?'+':'−')+Math.abs(diff)
     el.parentElement.append(badge)
     const target=rect(el)
     if(!reduced){
       const add=(amount,delay)=>{
         for(let j=0;j<Math.min(10,Math.abs(amount));j++)flights.push({i,loss:amount<0,delay:delay+j*42,j})
       }
       if(!origin||diff>0)add(diff+loss,0)
       if(loss)add(-loss,prize[i]?480:0)
     }
     return {target,node:el.lastChild,from:last[i]-diff,loss}
   })
 }
 const clamp=x=>Math.min(1,Math.max(0,x))
 function coin(c,x,y,r,t){
   c.save();c.translate(x,y);c.rotate(.3*Math.sin(t));c.scale(.24+.76*Math.abs(Math.cos(t)),1)
   const disk=(dy,r,color)=>{c.fillStyle=color;c.beginPath();c.arc(0,dy,r,0,2*Math.PI);c.fill()}
   disk(r*.17,r,'#b95610');disk(0,r,'#fff7a6');disk(0,r*.87,'#ffb410');disk(0,r*.68,'#e88c05');disk(1,r*.61,'#ffcf35')
   c.fillStyle='#fffbd7';c.beginPath()
   for(let i=0;i<10;i++){const a=i*Math.PI/5,s=r*(i%2 ? .22:.51);c.lineTo(Math.sin(a)*s,-Math.cos(a)*s)}
   c.fill();c.restore()
 }
 function paint(c,w,h){
   if(phase==='ready'||elapsed>2100&&phase!=='walk')return
   const size=Math.max(10,Math.min(23,h*.023)),pi=Math.PI
   if(phase==='spin'&&ticks<Math.floor(19*Math.sqrt(clamp(elapsed/1500)))){ticks++;cue('tick')}
   if(['walk','land','danger'].includes(phase)&&now-lastPickup<365&&!reduced){
     const [x,y]=anchors[active],t=(now-lastPickup)/365
     coin(c,x,y-90*t,size,8*t)
   }
   targets.forEach((b,i)=>{
     if(!b||reduced)return
     const k=clamp((elapsed-180)/520),late=b.loss&&prize[i]?clamp((elapsed-650)/480):k
     b.node.nodeValue=Math.round(b.from+(delta[i]+b.loss)*k-b.loss*late)
   })
   if(reduced)return
   for(const {i,loss,delay,j} of flights){
     const t=clamp((elapsed-delay)/635)
     if(!t||t>=1)continue
     const [tx,ty]=targets[i].target,[px,py]=anchors[i]||[]
     const visible=px>0&&px<w&&py>0&&py<h&&i===active
     const [[a,b],[x,y]]=origin|| (loss?[[tx,ty],[tx+Math.sin(j*4+1)*size*6,ty+size*3]]:[[visible?px:tx+size*Math.sin(j*4)*3,visible?py:ty-size*7],[tx,ty]])
     const arc=Math.sin(pi*t)
     c.save();c.globalAlpha=clamp((1-t)*6)
     coin(c,a+(x-a)*t+size*Math.sin(j)*arc,b+(y-b)*t-size*(loss?6:3+j%3)*arc,size*(.55+.5*arc),j+9*t);c.restore()
   }
   const impact=phase==='impact',warning=phase==='danger'||phase==='defend'
   if(!impact&&!warning&&!(phase==='dice'&&kind))return
   const point=anchors[phase==='dice'?active:action.id]
   if(!point)return
   const [x,y]=point,t=clamp(elapsed/820)
   if(t===1)return
   c.save();c.translate(x,y);c.globalAlpha=1-t*t
   c.strokeStyle=colors[kind];c.lineWidth=size*.45
   c.beginPath();c.arc(0,0,size*(3.7+(warning?1-t:t)*4),0,2*pi);c.stroke()
   for(let j=0;j<22;j++){
     c.save();c.rotate(j*pi/11+(kind==='warp'||kind==='swap'?t*3:0))
     c.translate(0,-size*(2.7+(4+j%4)*t))
     c.fillStyle=j%3?colors[kind]:'#fff'
     if(['splash','trap','fog'].includes(kind)){
       c.beginPath();c.ellipse(0,0,size*.33,size*(.58+j%3*.2),0,0,2*pi);c.fill()
     }else c.fillRect(-size*.12,0,size*.24,size*(.7+j%3*.4))
     c.restore()
   }
   c.restore()
 }
 return {begin,itemCue,reduced,locate,paint,pickup,mobile,quiet,reset}
})()
