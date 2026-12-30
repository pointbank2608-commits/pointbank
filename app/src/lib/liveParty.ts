import type {LiveQuestion,ContestRoundSetting} from './types'
import type {LiveAnswer, LivePlayer, LiveStudentState} from './liveQuiz'
import type {convert} from './partyMaterials'

export const gameNames = {quiz:'보카 대회', race:'3D 레이싱'}
export type Game = keyof typeof gameNames
export type Plan = {villageRewards?:import('./lessonArcade').VillageRewards; rounds?:ContestRoundSetting[]; bonus?:boolean; edits?:LiveQuestion[]; village?:boolean; villageCount?:number; villageReview?:boolean; villageDuels?:boolean; game: Game; source: string; count: number; seconds: number}
export const initialPlan: Plan[] = [
  {game:'quiz', source:'current', count:4, seconds:0},
  {game:'race', source:'current', count:4, seconds:12}
]

export function gameOf(q?: Pick<LiveQuestion,'round'> | null): Game | undefined {
  if(q?.round?.startsWith('3D 레이싱 · ')) return 'race'
  if(q?.round?.startsWith('보카 대회 · ')) return 'quiz'
}

function shuffled<T>(items:T[]) {
  const copy = [...items]
  for(let i=copy.length-1;i>0;i--){
    const j = Math.floor(Math.random()*(i+1))
    ;[copy[i],copy[j]] = [copy[j],copy[i]]
  }
  return copy
}

export function materialQuestions(pack: ReturnType<typeof convert>): LiveQuestion[] {
  function choice(prompt:string, right:string, others:string[], i:number):LiveQuestion {
    const choices=shuffled([right,...shuffled(others).slice(0,2)])
    return {kind:'choice', id:pack.id+'-'+i, prompt, choices, correctIndex:choices.indexOf(right),seconds:15}
  }
  if(pack.category==='grammar') return pack.rows.map(({q,a,b,c},i)=>choice(q,a,c?[b,c]:[b],i))
  const pool=pack.rows.map(row=>row[1])
  return pool.length<2?[]:pack.rows.map(([w,m],i)=>choice(w,m,pool.filter(x=>x!==m),i))
}

// One immutable question array, one live session. Keep the existing RPC's safe
// round label available on phones without sending answers or teacher metadata.
export function prepareSeries(plan:Plan[], sources:Map<string,LiveQuestion[]>, quizBank?:LiveQuestion[]):LiveQuestion[] {
  const used = new Set<string>()
  return plan.flatMap(({game,source,count,seconds})=>{
    let pool=game==='quiz'&&quizBank?quizBank:sources.get(source)??[]
    if(game==='race'){
      pool=pool.filter(q=>(q.kind==='ox'&&q.correctIndex!=null)||(q.kind==='choice'&&(!q.style||q.style==='blank') && !!q.prompt && q.correctIndex!=null && !!q.choices?.[q.correctIndex]))
    }
    if(game==='race'||(!quizBank&&source!=='current')) pool=shuffled(pool)
    if(used.size&&!(game==='quiz'&&quizBank)) pool=[...pool].sort((a,b)=>Number(used.has(a.id))-Number(used.has(b.id)))
    const picked=pool.slice(0,count||pool.length)
    // Keep round point ratios while normalizing a combined party to 1,000 per game.
    const weighted=game==='quiz'&&quizBank
    const sum=weighted?picked.reduce((n,q)=>n+(q.points??1000),0):0
    let cumulative=0
    return picked.map((q,i)=>{
      used.add(q.id)
      // Each game has the same maximum score even with different lengths.
      let points=Math.floor(1000/picked.length)+(i<1000%picked.length?1:0)
      if(plan.length===1&&game==='quiz'&&(source==='current'||weighted))points=q.points??1000
      else if(weighted){
        const before=cumulative
        cumulative+=q.points??1000
        points=sum?Math.round(1000*cumulative/sum)-Math.round(1000*before/sum):0
      }
      const round=gameNames[game]+' · '+(i+1)+'/'+picked.length+(game==='quiz'&&q.round?' · '+q.round:'')
      const base={...q, id:game+'-'+q.id, round, seconds:seconds||q.seconds||20, points}
      if(game==='quiz') return base
      const options=q.kind==='ox'?['O','X']:q.choices!
      const answer=options[q.correctIndex!]
      const choices=options.length<=3?options:shuffled([answer,...shuffled(options.filter(x=>x!==answer)).slice(0,2)])
      return {...base,kind:'choice' as const,choices,correctIndex:choices.indexOf(answer)}
    })
  })
}

export function nextPartyStep(qs:LiveQuestion[],index:number,phase:string) {
  if(phase==='question' && gameOf(qs[index])!=='race') return {phase:'reveal',index} as const
  if(index+1>=qs.length) return {phase:'final',index} as const
  if((phase==='question'||phase==='reveal') && gameOf(qs[index])!==gameOf(qs[index+1])) return {phase:'leaderboard',index} as const
  return {phase:'question',index:index+1} as const
}

// The host advances the whole field together. No input is needed from the teacher.
export function gateComplete(players:LivePlayer[],answers:LiveAnswer[],remaining:number|null) {
  return remaining===0 || (players.length>0 && players.every(p=>answers.some(a=>a.player_id===p.id)))
}

export function boostMs(ms:number,streak:number) {
  if(!streak) return 0
  return (ms<=2000?4000:ms<=4000?3000:ms<=6000?2000:1000)+(streak>=5?2000:streak>=3?1000:0)
}

/** Keep the same kart number as the board. In oversized rooms reserve a
 * local slot for the driver even when they are outside the top ten. */
export function driverGrid(state:LiveStudentState) {
  const race=state.race
  const grid=race?.grid?.some(r=>r.me)?race.grid:[{slot:0,me:true,rank:1,score:0}]
  const streak=state.my_answer?.correct ? race?.streak ?? 0 : 0
  const boost=race?.pickedMs!=null?boostMs(race.pickedMs,streak):0
  const players=grid.map(({slot,me,rank,score},index)=>({
    i:state.players>10?index:slot, rank, name:String(slot+1), total:score*4,
    ready:me && !!state.my_answer, boost:me?boost:0, streak:me?streak:0,
    pickedAt:me?race?.pickedMs??0:0, lane:null
  }))
  const own=players[grid.findIndex(r=>r.me)]
  const [number,size]=state.question?.round?.match(/(\d+)\/(\d+)/)?.slice(1).map(Number)??[]
  return {players,me:own.i,place:race?own.rank:null,boost,q:(number||1)-1,size:size||1}
}

export function raceRows(players:LivePlayer[],answers:LiveAnswer[],first:number,index:number,started:number){
  const byPlayer=new Map(answers.map(a=>[a.player_id+':'+a.q_index,a]))
  return players.map((p,i)=>{
    let streak=0, score=0
    for(let j=first;j<=index;j++){
      const a=byPlayer.get(p.id+':'+j)
      score+=a?.points??0
      streak=a?.correct?streak+1:0
    }
    const answer=byPlayer.get(p.id+':'+index)
    const pickedAt=answer?Math.max(0, Date.parse(answer.answered_at)-started):0
    const boost=boostMs(pickedAt,streak)
    // The board never shows which lane another student chose.
    return {i,name:p.nickname,score,ready:!!answer,pickedAt,boost,streak,total:score*4,rank:0,lane:null}
  }).sort((a,b)=>b.score-a.score).map((row,_,all)=>({...row,rank:all.findIndex(r=>r.score===row.score)+1}))
}
