// Exercise the actual browser deck builder and the shared teacher record converter without logging in.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),vm=require('node:vm')
const library=require('../../app/scripts/coast-live/library.js')
const {createReader}=require('../../app/scripts/coast-live/shelf.js')
const files=(...names)=>names.map(n=>fs.readFileSync(path.join(__dirname,n),'utf8')).join('\n')
const ui=new Map()
const document={body:{dataset:{}},addEventListener(){},querySelectorAll:()=>[],getElementById(id){
 if(!ui.has(id))ui.set(id,{style:{},classList:{toggle(){},add(){}},addEventListener(){},setAttribute(){},getContext(){},querySelectorAll:()=>[]})
 return ui.get(id)
}}
const fixture={
 word_lists:[['apple','사과','red','빨강'],['apple','사과','green','초록','orange','주황']].map((r,i)=>({
   id:'book'+i,name:'Book '+i,kind:'word',items:r.flatMap((word,j)=>j%2?[]:[{word,meaning:r[j+1]}])
 })),
 teacher_grammar_blocks:[1,2].map(i=>({id:'g'+i,name:'G'+i,block:{content:{name:'G'+i,examples:['I am '+i,'You are '+i],translations:['나'+i,'너'+i]}}}))
}
const api={from(table){let id;return {
 select(){return this},eq(k,v){if(k==='id')id=v;return this},order(){return this},
 range(){return {data:fixture[table]}},maybeSingle(){return {data:fixture[table].find(r=>r.id===id)}}
}}}
const teacher=createReader(api,{academy_id:'test',id:'teacher'},library)
const run=vm.runInNewContext(files('party-bank.js','party-materials.js','party-voices.js','party-feedback.js','party.js','party-lesson.js')+`
;(async()=>{
 const greetings=castList.map(hero=>partyGreetings[hero.name])
 assert.ok(greetings.every(g=>g.text.trim()&&g.src.startsWith('data:audio/mpeg;base64,')&&g.src.length>1000))
 assert.equal(new Set(greetings.map(g=>g.src)).size,castList.length)
 console.log('Passed: distinct embedded greetings for all characters')
 for(let n=1;n<=4;n++){
   for(let first=0;first<castList.length;first++){
     const picks=fillHeroes([first],n)
     assert.equal(picks[0],first)
     assignHeroes(picks)
     assert.equal(new Set(people.map(p=>p.hero)).size,4)
     people.forEach((p,i)=>{
       if(i<n)assert.equal(p.hero,picks[i])
       assert.equal(p.name,castList[p.hero].name)
       assert.equal(p.id,i)
       assert.equal(p.pos,6*i)
     })
   }
 }
 humans=4;sfx=false
 $('board').getBoundingClientRect=()=>({x:0,y:0,width:1280,height:720})
 world.portraits=castList.map(({name})=>({icon:'test-'+name}))
 assignHeroes([7,4,6,5])
 people[3].points=20
 finish()
 assert.ok(panel.innerHTML.includes('아기용 팀 우승!'))
 assert.ok(panel.innerHTML.includes('src="test-아기용"'))
 assert.ok(panel.innerHTML.includes('아기용 <span class="dim">4P</span><b>20코인'))
 reset()
 console.log('Passed: unique human and computer characters, winner and player identity')
 let previous
 for(let game=0;game<500;game++){
   initRound();dealBoard()
   assert.equal(traps.size,6)
   assert.equal(specials.size,18)
   const occupied=[...traps.keys(),...specials.keys()]
   assert.equal(new Set(occupied).size,24)
   assert.ok(occupied.every(i=>i>=0&&i<75&&![0,6,12,18,...lootSpots].includes(i)))
   for(const kind of ['lucky','shop','gift'])assert.equal([...specials.values()].filter(v=>v===kind).length,6)
   for(const path of branches)assert.equal(path.slice(1,-1).filter(n=>occupied.includes(n)).length,4)
   assert.notEqual(lastLayout,previous);previous=lastLayout
   assert.ok(people.every(p=>!p.guard&&!p.dash&&!p.bag.size))
 }
 active=0;people[0].points=6;phase='shop'
 buyItem('splash');buyItem('dash')
 assert.equal(people[0].points,3)
 assert.ok(people[0].bag.has('splash')&&!people[0].dash)
 assert.equal(canBuy(people[0],'splash'),false)
 console.log('Passed: 500 layouts, no starter items, single purchase, coin balance')
 people[1].pos=people[0].pos
 assert.equal(meeting(people[0]),null)
 duels=true
 for(const first of [false,true])for(const second of [false,true]){
   duel=meeting(people[0]);won=[first,second,false,false];prize=[0,0,0,0]
   people[0].points=2;people[1].points=8
   replyOrder=[2,1]
   judgeDuel()
   if(first&&second){
     assert.equal(duel.winner,1);assert.equal(duel.loser,0)
     assert.equal(people[0].points,0);assert.equal(people[1].points,13)
   }else if(first===second){
     assert.equal(duel.loser,undefined);assert.equal(people[0].points,2);assert.equal(people[1].points,8)
   }else{
     assert.equal(people[0].points,first?7:0)
     assert.equal(people[1].points,second?13:5)
     assert.ok(Number.isInteger(duel.to)&&![...specials.keys(),...traps.keys(),...loot,...people.map(p=>p.pos)].includes(duel.to))
   }
 }
 duel=null;duels=false;reset()
 console.log('Passed: optional duel, ties, bonus, loss floor and safe landing')
 world.roll=()=>{}
 panel.querySelector=()=>null
 $('meter').parentElement={}
 const [owner,rival]=people
 const inv=p=>Object.keys(gear).filter(id=>hasItem(p,id))
 humans=4;rounds=2;start()
 assert.ok(turnGift&&available(turnGift));assert.equal(inv(owner).length,1)
 assert.ok(people.slice(1).every(p=>!inv(p).length))
 const firstGift=turnGift
 rollPrompt();assert.equal(inv(owner).length,1)
 turn=cycle();rollPrompt()
 assert.ok(turnGift&&firstGift!==turnGift);assert.equal(inv(owner).length,2)
 for(const id of Object.keys(gear))giveItem(owner,id)
 turn+=cycle();rollPrompt();assert.equal(inv(owner).length,12);assert.equal(turnGift,'')
 start();traps.clear();specials=new Map([[1,'gift'],[2,'gift']])
 runLeg([1,2,3]);next()
 assert.ok(defenses.includes(passGift));assert.equal(inv(owner).length,2)
 assert.ok(hasItem(owner,passGift))
 giveItem(owner,'guard');giveItem(owner,'mirror');assert.equal(passReward(owner),'')
 start();traps.clear();specials=new Map([[1,'gift'],[2,'gift']])
 runLeg([1,2]);next()
 assert.equal(inv(owner).length,2);assert.equal(passGift,'')
 rewards.supplies=false
 start();traps.clear();specials=new Map([[1,'gift']]);runLeg([1,2]);next()
 assert.equal(inv(owner).length,0)
 reset()
 console.log('Passed: usable turn gift, no duplicate on cancel, full inventory, passing and landing, opt out')
 const prepare=()=>{byCoins=false;humans=4;rounds=2;rewards.supplies=false;start();owner.points=25;rival.points=25}
 assert.equal(Object.keys(prices).length,12)
 for(const id of Object.keys(gear)){
   prepare()
   openStore()
   buyItem(id)
   assert.ok(hasItem(owner,id),id)
   assert.equal(owner.points,25-prices[id])
   assert.equal(canBuy(owner,id),false)
 }
 for(const defense of ['none','guard','mirror']){
   for(const id of ['magnet','swap','warp','thief','splash','fog']){
     prepare()
     if(defense!=='none')giveItem(rival,defense)
     if(id==='thief'){giveItem(rival,'dash');giveItem(owner,'gold')}
     giveItem(owner,id)
     const before=new Set(traps.keys())
     pickTarget(id);launch(id,1)
     assert.equal(phase,'cast')
     next()
     if(defense!=='none'){
       assert.equal(phase,'defend')
       resolveHit(defense==='mirror'?'mirror':true)
       assert.ok(!hasItem(rival,defense))
       if(defense==='mirror'&&id!=='swap'){assert.equal(phase,'parry');next()}
     }
     assert.equal(phase,'impact')
     next()
     assert.equal(phase,'dice')
     assert.equal(owner.points+rival.points,50)
     const target=defense==='mirror'?owner:rival
     if(defense==='guard'){
       assert.equal(rival.pos,6);assert.equal(owner.pos,0);assert.equal(rival.points,25)
       assert.ok(!rival.fog&&!action);continue
     }
     if(id==='magnet')assert.ok(target.points>=13&&target.points<=20)
     if(id==='warp')assert.ok(before.has(target.pos)&&!traps.has(target.pos))
     if(id==='swap')assert.deepEqual([owner.pos,rival.pos],defense==='mirror'?[0,6]:[6,0])
     if(id==='thief')assert.ok(defense==='mirror'?hasItem(rival,'gold')&&!hasItem(owner,'gold'):owner.dash&&!rival.dash)
     if(id==='splash')assert.equal(target.pos,defense==='mirror'?22:4)
     if(id==='fog')assert.ok(defense==='mirror'?slowed&&dice<=3:rival.fog)
   }
 }
 prepare();giveItem(owner,'magnet');byCoins=true;coinGoal=30;owner.points=29;rival.points=2
 launch('magnet',1);next();next()
 assert.equal(phase,'end');assert.equal(owner.points,31);assert.equal(rival.points,0)
 prepare();giveItem(owner,'double');owner.fog=true;assert.ok(!available('double'))
 owner.fog=false;pickTarget('double')
 assert.equal(facesRolled.length,2);assert.equal(dice,facesRolled[0]+facesRolled[1])
 assert.ok(choices.every(c=>c.path.length===dice&&c.path.every(i=>i>=0&&i<75)))
 prepare();giveItem(owner,'gold');pickTarget('gold')
 assert.ok(owner.gold&&!hasItem(owner,'gold'))
 for(const [correct,balance] of [[false,25],[true,35],[true,40]]){
   area=0;surprise='모두 도전';q={text:'t',options:['a','b'],answer:'a',hint:'a',title:'t'}
   submitted=[correct?0:1,1,1,1];settle()
   assert.equal(owner.points,balance)
   assert.equal(owner.gold,!correct)
 }
 prepare();traps.clear();specials.clear();loot=new Set([1]);traps.set(2,-1)
 $('meter').parentElement.classList={toggle(){}}
 runLeg([1,2,3]);advance(285);assert.ok(collected.has(1))
 advance(285);assert.equal(phase,'danger')
 assert.equal(feedback.mobile(0).kind,'danger')
 next();assert.equal(phase,'impact');assert.equal(feedback.mobile(0).kind,'hit')
 next();assert.equal(phase,'land');assert.equal(owner.pos,2)
 assert.ok(!pickups.length&&!collected.size&&loot.has(1))
 assert.equal(owner.points,25)
 prepare();giveItem(owner,'mirror');action={type:'trap',from:1,id:0,cell:0};remaining=[1]
 defend();resolveHit('mirror');assert.equal(phase,'parry');next();next()
 assert.equal(rival.pos,0);assert.equal(phase,'walk')
 reset()
 console.log('Passed: 12 shop items, directed attacks, shields, single reflection, capped transfer and win, double roll, deferred double reward')
 // Rewards are paid per character, not per connected handset.
 prepare()
 const earned=people[1]
 for(const [level,mine,other] of [['기초',3,1],['기본',5,2],['심화',8,3]]){
   assert.equal(correctCoins({level},0),mine);assert.equal(correctCoins({level},1),other)
   rewards.differential=false;assert.equal(correctCoins({level},1),mine);rewards.differential=true
 }
 let streakCoins=0
 for(let i=1;i<=10;i++){
   streakCoins+=awardProgress(earned,true)
   if(i===3)assert.equal(earned.luck,4)
 }
 assert.equal(streakCoins,3);assert.deepEqual(earned.tickets,[false,false,true])
 awardProgress(earned,false);assert.equal(earned.streak,0);assert.equal(earned.luck,1)
 const odds=p=>drawNames.map((_,k)=>Array.from({length:100},(_,i)=>drawIndex(p,false,(i+.5)/100)).filter(i=>i===k).length)
 assert.deepEqual(odds(earned),[30,20,15,15,10,7,3])
 earned.points=0;people[2].points=20;assert.deepEqual(odds(earned),[22,20,15,15,10,12,6])
 rewards.comeback=false;assert.deepEqual(odds(earned),[30,20,15,15,10,7,3])
 assert.equal(drawIndex(earned,true,.25),5);assert.equal(drawIndex(earned,true,.75),6)
 giveItem(earned,'guard');giveItem(earned,'mirror');giveDraw(earned,2);assert.equal(earned.points,3)
 turn=1;rollPrompt()
 for(let i=0;i<3;i++){assert.equal(phase,'spin');next();assert.equal(phase,'drawResult');next()}
 assert.equal(phase,'roll');assert.equal(earned.tickets.length,0)
 rewards.draw=false;rewards.streak=false
 for(let i=0;i<10;i++)assert.equal(awardProgress(earned,true),0)
 assert.equal(earned.luck,1);assert.equal(earned.tickets.length,0)
 rewards={...rewardDefaults}
 for(const threshold of [3,5,7]){
   prepare();rewards.threshold=threshold;rewards.streak=false
   for(let j=0;j<threshold;j++)awardProgress(earned,true)
   assert.equal(earned.tickets.length,1);assert.equal(earned.luck,0)
   turn=gamePlan.count-1;after();assert.equal(phase,'end');assert.equal(earned.points,28)
 }
 rewards={...rewardDefaults}
 reset()
 console.log('Passed: tiered/equal payouts, luck, streaks, exact odds, comeback, duplicates, draw queue, ticket cashout')
 // Verify board music without a sound device, including switching questions and muting.
 const MockAudio=class {
   constructor(url){this.src=url;this.paused=true;this.plays=0}
   play(){this.paused=false;this.plays++;return Promise.resolve()}
   pause(){this.paused=true}
 }
 sfx=true;window.Audio=globalThis.Audio=MockAudio
 stage('ready');assert.equal(musicTrack,null)
 stage('roll');assert.ok(musicTrack.loop);assert.match(musicTrack.src,/village-breeze/)
 const boardVolume=musicTrack.volume
 stage('quiz');assert.ok(musicTrack.volume<boardVolume);assert.equal(musicTrack.plays,1)
 toggleSound();assert.ok(musicTrack.paused)
 toggleSound();assert.equal(musicTrack.plays,2)
 paused=true;syncMusic();assert.ok(musicTrack.paused)
 paused=false;rewards.music=false;syncMusic();assert.ok(musicTrack.paused)
 rewards.music=true;syncMusic();assert.equal(musicTrack.plays,3)
 byCoins=true;coinGoal=50;people[0].points=40
 stage('roll');assert.match(musicTrack.src,/village-sprint/)
 byCoins=false
 stage('end');assert.ok(musicTrack.paused);assert.equal(musicTrack.currentTime,0);assert.equal(fanfare.plays,1);assert.match(fanfare.src,/village-victory/)
 reset()
 console.log('Passed: music loop, question volume, mute, pause, preference and game end')
 const seenStages=new Set()
 for(let game=0;game<120;game++){
   rounds=1+game%3;humans=1+game%4;mode=Math.floor(game/3)%3;duels=true
   start()
   for(let step=0;phase!=='end';step++){
     assert.ok(step<350,'Game stalled in '+phase)
     seenStages.add(phase)
     if(phase==='roll'&&!bot(active))roll()
     else if(phase==='choose')walk(Math.floor(Math.random()*choices.length))
     else if(phase==='quiz'){
       for(let i=0;i<humans;i++)answer(i,(q.options.indexOf(q.answer)+i%2)%q.options.length)
     }else if(phase==='shop'&&!bot(active))buyItem('skip')
     else next()
     assert.ok(people.every(p=>p.points>=0&&p.pos>=0&&p.pos<75))
   }
   assert.equal(historyLog.length,rounds*5)
   reset()
 }
 assert.ok(seenStages.has('flight')&&seenStages.has('shop'))
 console.log('Passed: 120 full games, 1-4 seats, 5/10/15 questions, shop and flight')
 for(const goalMode of [false,true])for(const kind of [0,1,2])for(const count of [1,4]){
   byCoins=goalMode;coinGoal=200;rounds=goalMode?1:10;humans=count;mode=kind;duels=true
   start()
   for(let step=0;phase!=='end';step++){
     assert.ok(step<3000,'Game stalled in '+phase)
     if(phase==='quiz'){
       for(let i=0;i<humans;i++)answer(i,q.options.indexOf(q.answer))
     }else next()
   }
   assert.ok(historyLog.every(item=>item.submitted.length===humans&&item.submitted.every(v=>v!==null)))
   if(goalMode){
     assert.ok(historyLog.length>5&&reachedGoal())
   }else assert.equal(historyLog.length,50)
   reset()
 }
 byCoins=true;coinGoal=20
 assert.deepEqual(['기초','기본','실전','심화'].map(level=>baseReward({level})),[3,5,8,8])
 visit='shop';people[0].points=20;people[1].points=20
 endLanding()
 assert.equal(phase,'end')
 assert.ok(panel.innerHTML.includes('공동 우승'))
 reset()
 byCoins=false;humans=4;rounds=2;duels=false
 console.log('Passed: individual question count, goal beyond one round, tied finish before shop, difficulty rewards')
 const topics=await bankTopics()
 assert.equal(topics.length,580)
 for(const topic of topics){
   for(const q of topic.rows){
     assert.ok(q.options.includes(q.answer))
     assert.ok(q.options.length>=2&&q.options.length<=4)
     assert.equal(new Set(q.options).size,q.options.length)
   }
 }
 for(const kind of ['word','grammar']){
   const list=await teacher.list(kind)
   for(const r of list)picked[kind].push(personalPack(await teacher.read(r.id)))
   assert.equal(picked[kind].length,2)
 }
 const times=[]
 mode=2;rounds=3
 for(humans=1;humans<=4;humans++)times.push(estimate())
 assert.equal(new Set(times).size,4)
 for(const current of [0,1,2]){
   mode=current;humans=1;repeatMode=1
   bank={decks:newDeck()};area=0
   assert.equal(bank.decks.word?.pool.length,current===1?undefined:4)
   const seen=new Set()
   for(turn=0;turn<15;turn++){
     const v=drawQuestion()
     assert.equal(v.kind,current===0||current===2&&turn%2===0?'word':'grammar')
     assert.ok(v.options.includes(v.answer)&&v.options.length>=2)
     assert.equal(new Set(v.options).size,v.options.length)
     if(v.kind==='word')assert.ok(['apple','green','red','orange'].includes(v.text))
     else assert.ok(/^I am [12]|^You are [12]/.test(v.text.split('\\n').at(-1)))
     seen.add(v.text)
   }
   assert.equal(seen.size,current===2?8:4)
 }
 picked.word.pop();picked.grammar.pop()
 mode=2
 const nextDeck=newDeck()
 assert.equal(nextDeck.word.pool.length,2);assert.equal(nextDeck.grammar.pool.length,2)
 assert.ok(!nextDeck.word.pool.some(r=>r[0]==='green'))
 console.log('Passed: 580 topics, multiple personal packs, duplicate removal, mixing, removal and duration estimates',times)

 for(const first of [0,1]){
   humans=2;duels=true;start()
   people[0].pos=people[1].pos=4;duel=meeting(people[0]);area=0
   ask()
   assert.match(panel.innerHTML,/data-player="1"/)
   const index=q.options.indexOf(q.answer)
   answer(first,index);answer(first,index);answer(1-first,index)
   assert.equal(duel.winner,first);assert.equal(duel.loser,1-first)
   assert.equal(replyOrder[first],1);assert.equal(replyOrder[1-first],2)
   const dest=duel.to
   next();assert.equal(phase,'flight');next();assert.equal(people[1-first].pos,dest)
   reset()
 }
 duels=false
 console.log('Passed: first correct wins both directions on local pads and loser flies')
 const board=window.villageBoard
 const list=n=>packFrom('word','pack','book',Array.from({length:n},(_,i)=>['w'+i,'뜻'+i]))
 byCoins=false;mode=0;wordLimit=null;repeatMode=0
 picked.word=[list(53),list(6)]
 assert.equal(questionPlan().count,53)
 const fullTime=estimate()
 gamePlan=questionPlan()
 setWordLimit(17)
 assert.equal(questionPlan().count,17)
 assert.notEqual(estimate(),fullTime)
 mode=2;assert.equal(questionPlan().count,34)
 mode=0;wordLimit=null;picked.word=[list(17)]
 let savedPlan
 board.bind({qr:false,game:'village',save:plan=>{savedPlan=plan},disconnect(){}})
 rewards={...rewardDefaults,threshold:3,streak:false,music:false,supplies:false}
 lesson.prepare()
 rewards={...rewardDefaults}
 board.bind({qr:true,game:'villageQr',plan:savedPlan,sound:false,disconnect(){}})
 assert.equal(rewards.supplies,false);assert.equal(rewards.threshold,3);assert.equal(rewards.streak,false);assert.equal(rewards.music,false)
 assert.equal(sfx,false);toggleSound()
 rewards={...rewardDefaults}
 chooseHeroes=()=>{}
 for(const map of [[0,1],[0,1,0,1,0,1]]){
   board.bind({qr:true,disconnect(){}})
   humans=map.length;setup();board.cast(map);duels=true;start()
   assert.equal(inv(people[0]).length,1)
   assert.ok(available(turnGift))
   for(const slot of map.keys())if(map[slot]===0)assert.ok(board.state(slot).prompt.includes(gear[turnGift][0]))
   assert.equal(inv(people[0]).length,1)
   people.forEach(p=>p.points=20)
   giveItem(people[0],'magnet')
   pickTarget('magnet');launch('magnet',1)
   assert.equal(board.state(1).effect.kind,'danger')
   next()
   assert.equal(board.state(1).effect.kind,'hit')
   assert.equal(board.state(1).effect.coins,-action.amount)
   assert.equal(board.state(0).effect.coins,action.amount)
   next()
   people[0].pos=people[1].pos=4;duel=meeting(people[0]);area=0
   ask()
   const index=q.options.indexOf(q.answer)
   if(lesson.teams)board.press(0,stepId,(index+1)%q.options.length)
   for(const slot of (lesson.teams?[1,2,4,3,5]:[1,0]))board.press(slot,stepId,index)
   assert.ok(won[0]&&won[1]);assert.equal(duel.winner,1)
   assert.equal(board.state(0).effect.kind,'hit')
   assert.equal(board.state(1).effect.kind,'good')
   next();assert.equal(phase,'flight')
   assert.equal(board.state(0).effect.kind,'move')
   reset();duels=false
 }
 console.log('Passed: QR attack warnings, coin transfer, first correct solo and majority team duels')
 for(const map of [Array.from({length:32},(_,i)=>i%8),[0,1,2,3,4,5,6,7],[0,1],[0,1,2],[0,1,2,3,4],[0,1,2,3,4,5],[0,1,0,1,0,1],[0,0,1,1,2,2],[0,1,1]]){
   const n=new Set(map).size
   board.bind({qr:true,disconnect(){}})
   humans=map.length;setup()
   assert.equal(board.state(map.length-1).seat,map.length)
   assert.ok(!board.cast(map.map(()=>1)))
   assert.ok(board.cast(map))
   assert.equal(people.length,n)
   assert.equal(new Set(people.map(p=>p.pos)).size,n)
   start()
   for(let step=0;phase!=='end';step++){
     assert.ok(step<500,'stalled '+phase)
     if(phase==='quiz'){
       const key=q.options.indexOf(q.answer),wrong=(key+1)%q.options.length
       for(let i=0;i<map.length;i++){
         const view=board.state(i)
         assert.equal(view.buttons.length,q.options.length)
         board.press(i,view.step-1,key)
         assert.ok(board.state(i).buttons.length)
         board.press(i,view.step,i===0?wrong:key)
         board.press(i,view.step,key)
         assert.equal(board.state(i).buttons.length,0)
       }
       assert.equal(phase,'reward')
       if(lesson.teams){
         assert.equal(phoneAnswers[0],wrong)
         assert.equal(submitted[0],membersOf(0).length>=3||controllerOf(0)!==0?key:wrong)
       }
     }else next()
   }
   assert.equal(historyLog.length,17)
   assert.equal(new Set(historyLog.map(item=>item.hint)).size,17)
   assert.ok(historyLog.every(item=>item.submitted.length===n))
   assert.equal(reviewQueue.size,17)
   reset();assert.equal(people.length,4);assert.equal(humans,map.length)
 }
 console.log('Passed: 53/17/34 counts, play each once, QR up to 8 solo / 32 in teams, manual groups, tied votes, rotation, stale and duplicate replies')
})()`,{window:{},atob,Blob,DecompressionStream,Response,assert,teacher,console,document,makeWorld:()=>({}),requestAnimationFrame(){}})
run.catch(e=>{console.error(e);process.exitCode=1})
