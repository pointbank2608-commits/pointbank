// Loaded only in the same-origin lesson frame. The board owns all game state.
// Phones get only their own legal moves, never the deck or the answer key.
window.villageBoard={
 bind(options){
   const {plan,game,save,connect,disconnect}=options
   lesson={...options,label:save?(plan?'변경 적용':'수업에 추가'):options.qr?'QR 입장 열기':'캐릭터 고르기',
    prepare(){
     if(save){
       const names=['word','grammar'].filter(needed).map(selectionLabel)
       const packs=k=>needed(k)?picked[k].map(({id,label,rows})=>({id,label,rows})):[]
       save({version:1,game,name:names.join(' · '),humans,rounds,coinGoal:byCoins?coinGoal:undefined,mode,repeatMode,duels,word:packs('word'),grammar:packs('grammar')})
     }else{
       selections=[]
       connect(humans)
     }
    }
   }
   if(options.qr)$('full').onclick=options.fullscreen
   if(plan){
     ;({humans,rounds,mode,repeatMode}=plan)
     duels=plan.duels===true
     byCoins=plan.coinGoal!=null
     coinGoal=plan.coinGoal??40
     for(const k of ['word','grammar'])picked[k]=plan[k].map(p=>packFrom(k,p.id,p.label,p.rows))
   }else if(options.qr)humans=2
   dialog.addEventListener('close',()=>{
     if(phase==='ready'&&dialog.querySelector('.lineup'))disconnect()
   })
   setup()
 },
 cast(){chooseHeroes()},
 state(i){
   if(!lesson?.qr||i<0||i>=humans)return
   const actor=phase==='defend'?action.id:active
   const p=people[i]
   const state={step:stepId,seat:i+1,hero:phase==='ready'?selections[i]:p.hero,points:p.points,
     turn:phase==='end'?historyLog.length:turn+1,total:byCoins?0:rounds*5,coinGoal:byCoins?coinGoal:undefined,phase,prompt:'게임판을 봐 주세요.',buttons:[]}
   if(phase==='ready'){
     if(!dialog.open||!dialog.querySelector('.lineup'))return
     state.prompt='내 캐릭터 선택'
     state.buttons=castList.map((c,id)=>selections.includes(id)?'':c.name)
     return state
   }
   if(paused||overview)return {...state,prompt:'잠시 쉬어 가요.'}
   if(phase==='quiz'){
     if(submitted[i]!=null)return {...state,prompt:'답을 보냈어요!'}
     return {...state,prompt:(duel?'대결 · '+duelTitle()+'\n':'')+(byCoins&&area!==4?'정답 +'+baseReward(q)+'코인 · ':'')+q.title+'\n'+q.text,buttons:q.options}
   }
   if(phase==='reward')return {...state,prompt:(duel?duel.result+'\n':'')+(won[i]?'정답! ':submitted[i]==null?'시간 종료 · ':'다시 기억해요 · ')+q.answer+'\n'+q.hint}
   if(phase==='flight')return {...state,prompt:duel.result+'\n'+people[duel.loser].name+' 팀 이동!'}
   if(phase==='end')return {...state,prompt:'최종 '+(1+people.filter(other=>other.points>p.points).length)+'위 · '+p.points+(byCoins?'코인':'점')}
   if(['roll','target','defend','choose','shop'].includes(phase)){
     if(actor!==i)return {...state,prompt:people[actor].name+' 팀 차례'}
     state.prompt=panel.querySelector('.who')?.textContent||'어느 길로 갈까요?'
     if(phase==='defend'||phase==='target')state.prompt+='\n'+panel.querySelector('.itemLead').textContent
     state.buttons=remoteButtons().map(b=>b.innerText.trim())
   }
   return state
 },
 press(i,step,index){
   const view=this.state(i)
   if(!view||step!==view.step||!Number.isInteger(index)||!view.buttons[index])return
   if(phase==='ready'){
     dialog.querySelector('[data-seat="'+i+'"]').click()
     dialog.querySelector('[data-hero="'+index+'"]').click()
   }else if(phase==='quiz')answer(i,index)
   else remoteButtons()[index]?.click()
 }
}
function remoteButtons(){
 return [...panel.querySelectorAll('#roll,[data-power],[data-victim],#cancelAim,#blockHit,#reflectHit,#saveShield,[data-path],[data-buy]')].filter(b=>!b.disabled)
}
