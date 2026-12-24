import { useEffect, useRef, useState } from 'react'
import { units, sets, type FocusUnit } from './units'
import { contrasts } from './pairs'
import { reasons } from './feedback'
import { mistakes } from './mistakes'
import { practice } from './practice'
import { artwork, planLabels, sentence, tables, transfer, type FocusPlan } from './catalog'
import type { GrammarBoardProps } from '../../GrammarBoard'
import { IrregularReference } from '../practice/IrregularReference'
import { ActiveTextContext,InlineText } from '../InlineWorkshopEdit'
import type {SceneCard} from './catalog'
import { Practice } from '../practice/Practice'
import './focus.css'

type Cue = GrammarBoardProps['onCue']
const pairs = [
  ['키','height','민서가 지우보다 키가 커요.','Minseo','taller','Jiwoo','민서는','키가 더 큰','지우','누가 더 클까요?','tall'],
  ['키','height','지우가 민서보다 키가 작아요.','Jiwoo','shorter','Minseo','지우는','키가 더 작은','민서','누가 더 작을까요?','short'],
  ['길이','length','빨간 연필이 파란 연필보다 길어요.','The red pencil','longer','the blue one','빨간 연필은','더 긴','파란 연필','어느 연필이 더 길까요?','long'],
  ['길이','length','파란 연필이 빨간 연필보다 짧아요.','The blue pencil','shorter','the red one','파란 연필은','더 짧은','빨간 연필','어느 연필이 더 짧을까요?','short'],
  ['무게','weight','파란 가방이 노란 가방보다 무거워요.','The blue bag','heavier','the yellow one','파란 가방은','더 무거운','노란 가방','어느 가방이 더 무거울까요?','heavy'],
  ['무게','weight','노란 가방이 파란 가방보다 가벼워요.','The yellow bag','lighter','the blue one','노란 가방은','더 가벼운','파란 가방','어느 가방이 더 가벼울까요?','light']
]
function comparative(index:number):FocusUnit {
  const [,art,meaning,subject,adj,other,who,ko,whom,scene,base]=pairs[index]
  return {...units.A01,art,meaning,scene,
    why:base+'에 ‘더’의 뜻을 담으면 '+adj+'가 돼요. 우리말로는 ‘'+whom+'보다’라고 해요. 영어에서는 than 뒤에 비교 대상인 '+other+'가 와요.',
    chunks:[[subject,who],['is','~이다'],[adj,ko],['than','~보다'],[other+'.',whom]]}
}

function TimeLine({continuous}:{continuous:boolean}) {
  return <div className="fg-time">
    <div className="fg-time-labels"><span>4시</span><span>4시 반</span><span>5시</span></div>
    <div className={continuous?'fg-duration':'fg-arrival'} aria-hidden="true"/>
    <b>{continuous?'4시부터 5시까지 계속 기다려요.':'4시 반에 도착해도 약속을 지켰어요.'}</b>
  </div>
}

function Highlight({unit}:{unit:Pick<FocusUnit,'chunks'|'focus'>}) {
  return <span lang="en">{unit.chunks.map(([en],i)=><span key={i}>{i?' ':''}{i===unit.focus?<mark>{en}</mark>:en}</span>)}</span>
}

function Questions({ids,exam,report}:{ids:string[];exam:boolean;report:(a:'submitted'|'revealed')=>void}) {
  const [n,go]=useState(0)
  const [pick,setPick]=useState<Record<number,string>>({})
  const id=ids[n],u=units[id], selected=pick[n]
  const [question,correct,wrong]=exam ? [u.prompt,u.answer,u.distractor] : [u.translation,u.example, sentence(id)]
  const choices=(id.charCodeAt(0)+Number(id.slice(1))+Number(exam))%2?[wrong,correct]:[correct,wrong]
  return <>
    <div className="fg-row"><h2>{exam?'문장에 맞는 답을 고르세요':'우리말과 뜻이 같은 문장은?'}</h2><span>{n+1} / {ids.length}</span></div>
    <div className="fg-panel"><h3>{question}</h3>
      <div className="fg-buttons">{choices.map(c=><button type="button" key={c} aria-pressed={selected===c}
        className={selected===c?(c===correct?'good':'bad'):''} onClick={()=>{setPick({...pick,[n]:c});report('submitted')}}>{c}</button>)}</div>
      <div role="status">{selected&&<><p className={selected===correct?'good':'bad'}>{selected===correct?'✓ 맞아요!':'✕ 아니에요. 다시 골라 보세요.'}</p>
        <p>{exam?reasons[id]:selected===correct?u.example+' — '+u.translation:'지금 고른 문장의 뜻은 “'+u.meaning+'”예요. 문제에서 원하는 뜻과 비교해 보세요.'}</p></>}</div>
    </div>
    <div className="fg-row"><button type="button" disabled={!selected} onClick={()=>setPick({...pick,[n]:''})}>다시 풀기</button>
      {ids.length>1&&<div className="fg-buttons"><button type="button" disabled={!n} onClick={()=>go(n-1)}>이전 문제</button>
      <button type="button" disabled={n===ids.length-1} onClick={()=>go(n+1)}>다음 문제</button></div>}</div>
  </>
}

type BoardProps={plan:FocusPlan;onCue?:Cue;previewPage?:string;teach?:boolean;student?:boolean
  onEdit?:(plan:FocusPlan)=>void
  upload?:(file:File,apply:(url:string)=>void)=>void
}
export function FocusBoard({plan,onCue,previewPage,teach=false,student=false,onEdit,upload}:BoardProps) {
  const {topic,members,pages}=plan,group=plan.collection?{kind:'종합',ids:plan.collection,goal:plan.title}:sets[topic]
  const card=(key:string)=>plan.cards?.[key]??units[key]
  const [field,selectField]=useState<string|null>(null)
  const [active,set]=useState(pages[0])
  const [sel,choose]=useState(members[0])
  const [pair,swap]=useState(0)
  const [hidden,hide]=useState(false)
  const [shown,show]=useState<string[]>([])
  const [offset,jump]=useState(0)
  const container=useRef<HTMLDivElement>(null)
  const labels=planLabels(plan)
  const page=previewPage??(pages.includes(active)?active:pages[0])
  const index=pages.indexOf(page)
  const row=members.includes(sel)?sel:members[0]
  const basic=topic==='AS1'&&!plan.cards&&!onEdit&&(page==='scene'||page==='parts')
  const id=tables[page]?(page==='verbs'?'C17':page):basic?members[0]:row
  const u=plan.cards?.[id]??(id==='A01'?comparative(pair):units[id])
  const cue=useRef(onCue)
  cue.current=onCue
  function report(a:Parameters<NonNullable<Cue>>[0]){cue.current?.(a,index)}
  useEffect(()=>{container.current?.scrollTo(0,0);if(index>=0)cue.current?.('shown',index)},[index,row,pair,page])
  if(!u||!page)return <p>문법 구성을 확인해 주세요.</p>
  const why=(text:string,answer:string)=><details key={text} onToggle={e=>{if(e.currentTarget.open)report('hint')}}><summary>{text}</summary><p>{answer}</p></details>
  const patch=(change:Partial<SceneCard>)=>{
    const {title,scene,meaning,why,chunks,focus}=u
    const next={title,scene,meaning,why,chunks,focus,...plan.cards?.[id],...change}
    const examples=plan.examples?.map(r=>r[2]===id&&r[0]===u.chunks.map(c=>c[0]).join(' ')?[next.chunks.map(c=>c[0]).join(' '),next.meaning,id] as [string,string,string]:r)
    onEdit?.({...plan,examples,cards:{...plan.cards,[id]:next}})
  }
  function chunk(i:number,side:0|1,text:string){
    const chunks=structuredClone(u.chunks)
    chunks[i][side]=text
    patch({chunks})
  }
  const image=plan.cards?.[id]?.image??artwork(id==='A01'?pairs[pair][1]:units[id]?.art??'book')
  const scenes=id==='A01'&&!plan.cards?.[id]&&!onEdit&&(page==='scene'||page==='parts')
  const showMembers=members.length>1&&['scene','parts','errors'].includes(page)&&!basic
  const rows=[...(plan.examples??[]).filter(([, ,k])=>!k||members.includes(k)),...members.flatMap(k=>units[k]?[[units[k].example,units[k].translation],[practice[k][0],practice[k][1]]]:[[card(k).chunks.map(c=>c[0]).join(' '),card(k).meaning]])]
  const examples=rows.filter(([en],i)=>rows.findIndex(r=>r[0]===en)===i)
  if(members.length===1){
    if(id==='A01')examples.push(['The lake is deeper than the pool.','호수가 수영장보다 더 깊어요.'],['My dog is faster than yours.','우리 개가 너희 개보다 더 빨라요.'])
    if(id==='B03')examples.push(['Can you lend me a pencil?','연필 좀 빌려 줄래?'],['Can you turn off the light?','불 좀 꺼 줄래?'])
    if(id==='C02')examples.push(['We hope to win the game.','우리는 경기에서 이기길 바라요.'])
  }
  const limited=page==='examples'?examples.length:members.length
  const size=page==='examples'||(page==='overview'&&(topic==='m-modals'||topic==='BT'||members.length===4))?4:3
  const start=offset<limited?offset:0
  const pager=limited>size&&<div className="fg-buttons">
    <button type="button" disabled={!start} onClick={()=>jump(start-size)}>이전</button>
    {1+Math.floor(start/size)} / {Math.ceil(limited/size)}
    <button type="button" disabled={start+size>=limited} onClick={()=>jump(start+size)}>다음</button></div>
  const toggle=()=>{if(hidden)report('revealed');hide(!hidden)}
  const flip=scenes&&<button type="button" onClick={()=>swap(pair^1)}>⇄ 반대로 말하기</button>
  const visibleKeys=examples.slice(start,start+size).map(([en])=>en)
  const all=visibleKeys.every(en=>shown.includes(en))
  return <ActiveTextContext.Provider value={{active:field,select:selectField}}><div className={'fg-board'+(teach?' fg-teach':'')} onClick={e=>e.stopPropagation()}>
    {!previewPage&&pages.length>1&&<div className="fg-tabs" role="group" aria-label="선택한 수업 내용">{pages.map(p=><button type="button" key={p} aria-pressed={page===p} onClick={()=>{set(p);jump(0)}}>{labels[p]}</button>)}</div>}
    <div ref={container} className="fg-main">
      {!previewPage&&page!=='quiz'&&page!=='exam'&&members.some(k=>['A04','A10','H04','I04'].includes(k))&&
        <IrregularReference kind={members.some(k=>k==='A04'||k==='A10')?'cmp':'verbs'} teacher={!teach} onReveal={()=>report('revealed')}/>}
      {showMembers&&<label className="fg-pick">살펴볼 표현 <select value={row} onChange={e=>choose(e.target.value)}>{members.map(k=><option value={k} key={k}>{card(k).title}</option>)}</select></label>}
      <section key={page+id+pair}>
      {(page==='scene'||page==='parts')&&<>
        <div className="fg-row"><h2>{page==='parts'?'문장을 뜻 덩어리로 읽어요':<InlineText label="장면" value={u.scene} onChange={onEdit?v=>patch({scene:v}):undefined}/>}</h2>
          {scenes&&<div className="fg-buttons">{['키','길이','무게'].map((t,i)=><button type="button" key={t} aria-pressed={Math.floor(pair/2)===i} onClick={()=>swap(2*i)}>{t}</button>)}</div>}</div>
        {page==='scene'?<>
          {scenes&&<p>둘을 견주어 한쪽이 ‘더 ~하다’고 말할 때 비교급을 써요.</p>}
          <div className="fg-story">{onEdit&&upload?<label className="fg-photo">
            {image&&<img src={image} alt={u.scene}/>}그림 바꾸기
            <input type="file" aria-label="그림 바꾸기" accept="image/jpeg,image/png,image/webp" onChange={e=>{
              const f=e.currentTarget.files?.[0];e.currentTarget.value='';if(f)upload(f,url=>patch({image:url}))
            }}/></label>:image&&<img src={image} alt={scenes?['지우 150cm, 민서 160cm','빨간 연필 15cm, 파란 연필 10cm','파란 가방 4kg, 노란 가방 2kg'][Math.floor(pair/2)]:u.scene}/>}
            <div>{scenes&&<div className="fg-before">하나만 설명할 때<p lang="en">{pairs[pair][3]} is {pairs[pair][10]}.</p></div>}
              <strong>{scenes?'둘을 비교할 때':u.title}</strong>
              {!hidden&&<div className="fg-sentence">{onEdit?u.chunks.map(([en],i)=><InlineText key={i} label={'영어 '+(i+1)} value={en} onChange={v=>chunk(i,0,v)}/>):<Highlight unit={u}/>}</div>}
              <p><InlineText label="우리말 뜻" value={u.meaning} onChange={onEdit?v=>patch({meaning:v}):undefined}/></p>
              <div className="fg-buttons">{flip}<button type="button" onClick={toggle}>{hidden?'영어 문장 열기':'영어 가리기'}</button></div>
            </div>
          </div></>:<>
          <p>{u.scene}</p><div className="fg-chunks">{u.chunks.map(([en,ko],i)=><div className={i===u.focus?'target':''} key={i}>
            {scenes&&<small>{['주인공','연결하는 말','어떤 차이?','비교 표시','비교 대상'][i]}</small>}<b lang="en"><InlineText label={'영어 '+(i+1)} value={en} onChange={onEdit?v=>chunk(i,0,v):undefined}/></b>
            <InlineText label={'뜻 '+(i+1)} value={ko} onChange={onEdit?v=>chunk(i,1,v):undefined}/></div>)}</div>
          <div className="fg-row"><h3>{u.meaning}</h3>{flip}</div><p className="fg-panel"><InlineText label="이유" value={u.why} onChange={onEdit?v=>patch({why:v}):undefined}/></p></>}
        {page==='scene'&&plan.cards?.[id]?.response&&<p>상대의 반응 · {plan.cards[id].response}</p>}
        {page==='scene'&&why(scenes?pairs[pair][10]+' → '+pairs[pair][4]+', 뜻이 어떻게 달라질까요?':'왜 이렇게 말할까요?',u.why)}
        {scenes&&why(pair>1?'왜 끝에 one을 쓰나요?':'두 이름만 바꿔도 될까요?',pair>1?'앞에서 말한 '+(pair>3?'bag':'pencil')+'을 반복하지 않으려고 one을 써요.':'키가 더 큰 사람은 민서예요. 지우부터 말하려면 taller도 shorter로 바꿔야 같은 그림을 설명해요.')}
        {id==='B03'&&!plan.cards?.[id]&&why('왜 please를 붙이나요?','부탁을 조금 더 부드럽게 전해요. Can you please open the door?처럼 행동 앞에 넣어도 돼요.')}
      </>}
      {page==='overview'&&group&&<>
        <div className="fg-row"><h2>{members.length<group.ids.length?'오늘 선택한 표현':topic==='CS1'&&!plan.cards?'to read books는 어디에 들어갈까요?':group.goal}</h2>{pager}</div>
        <div className={size===4?"fg-grid paired":"fg-grid contrast"}>{members.slice(start,start+size).map(k=>{
          const v=card(k)
          const line=!plan.collection&&!plan.cards?.[k]&&contrasts[topic]?.[group.ids.indexOf(k)]
          if(line){
            const [before,target,after]=line[1].split('*')
            return <article key={k}>
              {group.kind==='비교'?<strong>{line[0]}</strong>:<><strong>{v.title}</strong><p>{line[0]}</p></>}
              <h3 lang="en">{before}<mark>{target}</mark>{after}</h3><p>{line[2]}</p>
              {topic==='MV4'&&<TimeLine continuous={k==='M15'}/>}
              {why('왜 이 표현일까요?',line[3])}
            </article>
          }
          return <article key={k}><strong>{v.title}</strong><p>{v.scene}</p><h3><Highlight unit={v}/></h3><p>{v.meaning}</p>{why('왜 이 표현일까요?',v.why)}</article>
        })}</div>
      </>}
      {tables[page]&&<><h2>{page==='verbs'?'무엇을 하려고 하나요?':u.title}</h2>
        <p>{u.why}</p>{tables[page].map(r=><div className="fg-rule" key={r[0]}><span>{r[0]}</span><b>{r[1]}</b><span>{r[2]}</span></div>)}
        {page==='A02'&&why('왜 big은 bigger인데 long은 longer인가요?','big은 한 음절이고 짧은 모음 i 뒤에 g 하나만 있어 g를 한 번 더 써요. long은 o 뒤에 n과 g가 이미 있어서 er만 붙여요.')}
      </>}
      {page==='examples'&&<>
        <div className="fg-row"><h2>다양한 예문</h2><div className="fg-buttons">{pager}<button type="button" onClick={()=>{if(!all)report('revealed');show([...shown.filter(e=>!visibleKeys.includes(e)),...all?[]:visibleKeys])}}>{all?'해석 가리기':'해석 모두 보기'}</button></div></div>
        {examples.slice(start,start+size).map(([en,ko])=><div className="fg-example" key={en}><div><b lang="en">{en}</b>{shown.includes(en)&&<p>{ko}</p>}</div>
        {ko&&<button type="button" onClick={()=>{if(!shown.includes(en))report('revealed');show(shown.includes(en)?shown.filter(e=>e!==en):[...shown,en])}}>{shown.includes(en)?'가리기':'해석 보기'}</button>}</div>)}
      </>}
      {page==='errors'&&<><h2>어디에서 헷갈릴까요?</h2>
        {mistakes[id][1]===units[id].example&&<p>“{units[id].translation}”라는 뜻을 전해 보세요.</p>}
        <div className="fg-panel"><h3 className="bad" lang="en">✕ {mistakes[id][0]}</h3>
        <h3 className="good" lang="en">✓ {mistakes[id][1]}</h3></div><p>{mistakes[id][2]}</p></>}
      {(page==='quiz'||page==='exam')&&<Questions ids={members} exam={page==='exam'} report={report}/>}
      {page==='notes'&&plan.notes?.map(([q,a])=>why(q,a))}
      {page==='exercises'&&plan.exercises&&<Practice plan={plan.exercises} student={student} present onCue={onCue?(action)=>report(action):undefined}/>}
      {page==='apply'&&transfer[topic]?.map(([ask,model,whyText])=><div key={ask}><h2>새 상황에 적용하기</h2><p className="fg-panel">{ask}</p>{why('예시 답과 이유',model+' '+whyText)}</div>)}
      </section>
    </div>
  </div></ActiveTextContext.Provider>
}
