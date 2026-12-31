// Loaded only in the same-origin lesson frame. The board owns all game state.
// Phones get only their own legal moves, never the deck or the answer key.
window.villageBoard={
 bind(options){
   if(options.sound===false&&sfx)toggleSound()
   const {plan,game,save,connect,disconnect}=options
   lesson={...options,label:save?(plan?'변경 적용':'수업에 추가'):options.qr?'QR 입장 열기':'캐릭터 고르기',
    leave(){
      if(lesson.seats){
        humans=lesson.seats.length
        lesson.seats=null
        lesson.teams=false
        selections=[]
        resizeParty(4)
      }
      disconnect()
    },
    prepare(){
     if(save){
       const names=['word','grammar'].filter(needed).map(selectionLabel)
       const packs=k=>needed(k)?picked[k].map(({id,label,rows})=>({id,label,rows})):[]
       save({version:1,game,name:names.join(' · '),humans,rounds,questionCount:gamePlan.scaled?gamePlan.count:undefined,estimatedTime:estimate(picked,gamePlan),coinGoal:byCoins?coinGoal:undefined,mode,repeatMode,duels,rewards:{...rewards},word:packs('word'),grammar:packs('grammar')})
     }else{
       selections=[]
       connect(humans)
     }
    }
   }
   if(options.qr)$('full').onclick=options.fullscreen
   if(plan){
     ;({humans,rounds,mode,repeatMode}=plan)
     if(!options.qr)humans=Math.min(4,humans)
     duels=plan.duels===true
     rewards={...rewardDefaults,...plan.rewards}
     if(![3,5,7].includes(rewards.threshold))rewards.threshold=5
     byCoins=plan.coinGoal!=null
     coinGoal=plan.coinGoal??40
     wordLimit=plan.questionCount?Math.ceil(plan.questionCount/(mode===2?2:1)):null
     for(const k of ['word','grammar'])picked[k]=plan[k].map(p=>packFrom(k,p.id,p.label,p.rows))
   }else if(options.qr)humans=2
   dialog.addEventListener('close',()=>{
     if(phase==='ready'&&lesson.seats&&!dialog.open){lesson.leave();setup()}
   })
   setup()
 },
 duration(n){return estimate(picked,questionPlan(picked,wordLimit,actorCount(n)),actorCount(n),humans)},
 cast(seats,asTeams=false){
   if(phase!=='ready'||!lesson?.qr||lesson.seats||seats.length!==humans||dialog.open)return false
   const n=new Set(seats).size
   if(!n||n>8||seats.length>32||(n===1&&seats.length>1)||seats.some(id=>!Number.isInteger(id)||id<0||id>=n))return false
   lesson.seats=[...seats]
   lesson.teams=asTeams||n<humans
   humans=n
   resizeParty(actorCount())
   chooseHeroes()
   return true
 },
 state(slot){
   if(!lesson?.qr||!Number.isInteger(slot)||slot<0||slot>=(lesson.seats?.length??humans))return
   if(!lesson.seats)return {phase:'lobby',step:stepId,seat:slot+1,turn:0,total:gamePlan.count,points:0,prompt:'입장 완료! 선생님이 게임을 준비하고 있어요.',buttons:[]}
   const i=lesson.seats[slot],controller=controllerOf(i),watch=slot!==controller
   const actor=phase==='defend'?action.id:active
   const p=people[i]
   const state={step:stepId,seat:slot+1,team:lesson.teams?i+1:undefined,controller:lesson.teams?controller+1:undefined,hero:phase==='ready'?selections[i]:p.hero,points:p.points,
     turn:phase==='end'?historyLog.length:turn+1,total:byCoins?0:gamePlan.count,coinGoal:byCoins?coinGoal:undefined,phase,prompt:'게임판을 봐 주세요.',buttons:[]}
   if(phase==='ready'){
     if(!dialog.open||!dialog.querySelector('.lineup'))return
     if(watch)return {...state,prompt:(controller+1)+'P가 우리 팀 캐릭터를 골라요.'}
     state.prompt='내 캐릭터 선택'
     state.buttons=castList.map((c,id)=>selections.includes(id)?'':c.name)
     return state
   }
   if(paused||overview)return {...state,prompt:'잠시 쉬어 가요.'}
   state.effect=feedback.mobile(i)
   if(phase==='parry')state.prompt=people[action.id].name+' 팀 · 반사 방패로 되돌리기!'
   if(phase==='land'&&i===active&&passGift)state.prompt='선물 칸 통과! '+gear[passGift][0]+' 획득!'
   if(phase==='planted')state.prompt=people[action.id].name+' 팀 길목에 젤리 함정 설치!'
   if(phase==='danger'||phase==='impact'||phase==='cast')state.prompt=people[action.id].name+' 팀 · '+gear[action.type][0]+(phase==='impact'?(action.block?' 방어!':' 적중!'):'')
   if(phase==='spin'||phase==='drawResult')return {...state,prompt:drawMessage}
   if(phase==='quiz'){
     if((lesson.teams?phoneAnswers[slot]:submitted[i])!=null)return {...state,prompt:'답을 보냈어요!'}
     return {...state,prompt:(duel?'먼저 맞히면 승리! '+duelTitle()+'\n':'')+(area!==4?'정답 +'+correctCoins(q,i)+'코인 · '+luckText(p)+'\n':'')+q.title+'\n'+q.text,buttons:q.options}
   }
   if(phase==='reward')return {...state,prompt:(lesson.teams?'내 답 · '+(q.options[phoneAnswers[slot]]??'미응답')+' / 팀 답 · '+(q.options[submitted[i]]??'미응답')+'\n':'')+(duel?duel.result+'\n':'')+(area!==4&&won[i]?'+'+prize[i]+'코인 · '+(p.notice||luckText(p))+'\n':'')+(won[i]?'정답! ':submitted[i]==null?'시간 종료 · ':'다시 기억해요 · ')+q.answer+'\n'+q.hint}
   if(phase==='flight')return {...state,prompt:duel.result+'\n'+people[duel.loser].name+' 팀 이동!'}
   if(phase==='end')return {...state,prompt:'최종 '+(1+people.filter(other=>other.points>p.points).length)+'위 · '+p.points+'코인'}
   if(['roll','target','defend','choose','shop'].includes(phase)){
     if(actor!==i)return {...state,prompt:people[actor].name+' 팀 차례'}
     const gift=phase==='roll'&&turnGift?'차례 선물 · '+gear[turnGift][0]+' 획득!\n':''
     if(watch)return {...state,prompt:gift+(controller+1)+'P가 조작할 차례예요.'}
     state.prompt=gift+(panel.querySelector('.who')?.textContent||'어느 길로 갈까요?')
     if(phase==='defend'||phase==='target')state.prompt+='\n'+panel.querySelector('.itemLead').textContent
     state.buttons=remoteButtons().map(b=>b.innerText.trim())
   }
   return state
 },
 press(i,step,index){
   const view=this.state(i)
   if(!view||step!==view.step||!Number.isInteger(index)||!view.buttons[index])return
   if(phase==='ready'){
     dialog.querySelector('[data-seat="'+lesson.seats[i]+'"]').click()
     dialog.querySelector('[data-hero="'+index+'"]').click()
   }else if(phase==='quiz')answerPhone(i,index)
   else remoteButtons()[index]?.click()
 }
}
function remoteButtons(){
 return [...panel.querySelectorAll('#roll,[data-power],[data-victim],#cancelAim,#blockHit,#reflectHit,#saveShield,[data-path],[data-buy]')].filter(b=>!b.disabled)
}
