import React,{useState,useRef,useEffect} from 'react'
import {createRoot} from 'react-dom/client'
import {Buddy,World,Serpent,colors,names} from './art'
import {decks,pairs,valid,mix,quiz,paths,xy,move} from './rules.mjs'
import {library,getBank,topicName,areas} from '../../src/components/grammar/practice/bank'
import './style.css'

import {Memory,Snakes,Panel,Ladder,Header,tone,titles} from './Games'
const base={set:'바다 동물',words:'',teams:2,speed:1400,goal:6,mode:'meaning',topic:'B03'}
function load(){
 try{return JSON.parse(localStorage.getItem('cb-reef-1'))||[{...base},{...base,set:'기본 동사'}]}catch{return [{...base},{...base,set:'기본 동사'}]}
}
function rows(opt){return pairs(decks[opt.set]??opt.words)}
function Cover({land}){
 return <div className={'cover '+(land?'land':'sea')}><World land={land}/>
 {land?<svg viewBox="0 0 440 275">
 <g transform="translate(259 16) rotate(19) scale(1.18)"><Ladder length={220}/></g>
 <g transform="translate(171 108) rotate(-11) scale(2.08)"><Serpent color="#9154e3" x={0} y={0} path="M0 0C76-31 101 50 31 34S-2 82 66 75"/></g>
 <g transform="translate(293 146) rotate(15)"><rect width="81" height="87" rx="18" fill="#aecadd"/><rect width="81" height="78" rx="18" fill="white"/>{[18,40,62].map(x=><circle key={x} cx={x} cy={x} r="7" fill="#263c76"/>)}</g>
 </svg>:<div className="friends">{[0,1,2,3].map(i=><Buddy i={i} key={i}/>)}</div>}</div>
}
function Lobby({select}){
 return <main className="lobby sea"><World/><div className="intro"><h1>영어 놀이터</h1><div>오늘은 어떤 게임을 해 볼까요?</div></div>
 <div className="covers">{titles.map((t,i)=><button key={t} className="tile" onClick={()=>select(i)}>
 <Cover land={!!i}/><div className="caption"><span><b>{t}</b><small>{i?'영어 퀴즈로 정상까지 · 2~4팀':'영어를 듣고 순서 기억하기'}</small></span><i><Icon name="arrow"/></i></div>
 </button>)}</div></main>
}
function Settings({game,initial,save,close}){
 const [o,change]=useState(initial)
 const set=(k,v)=>change({...o,[k]:v})
 const opt=(label,k,list)=><fieldset><legend>{label}</legend><div className="choice">{list.map(([v,l])=><button key={v} aria-pressed={o[k]===v} onClick={()=>set(k,v)}>{l}</button>)}</div></fieldset>
 const grammar=o.set==='문법 문제은행'
 const group=o.topic[0]
 return <Panel close={close}><h2>{titles[game]} 설정</h2>
 {opt('학습 자료','set',[...Object.keys(decks),'직접 입력',...(game?['문법 문제은행']:[])].map(k=>[k,k]))}
 {grammar?<div className="grammar"><label>영역<select value={group} onChange={e=>set('topic',library.find(t=>t.id[0]===e.target.value).id)}>{Object.entries(areas).map(([k,n])=><option key={k} value={k}>{n}</option>)}</select></label>
 <label>문법 선택<select value={o.topic} onChange={e=>set('topic',e.target.value)}>{library.filter(t=>t.id[0]===group).map(t=><option key={t.id} value={t.id}>{topicName(t.id)}</option>)}</select></label></div>:
 o.set==='직접 입력'?<label>한 줄에 영어 한 단어와 뜻을 적어 주세요. 서로 다른 짝이 4개 이상 필요해요.<textarea rows="5" placeholder={'red 빨강\nblue 파랑\ngreen 초록\nyellow 노랑'} value={o.words} onChange={e=>set('words',e.target.value)}/></label>:
 <p>{rows(o).map(r=>r[0]).slice(0,game?8:4).join(' · ')}</p>}
 {game?opt('참가 팀','teams',[2,3,4].map(n=>[n,n+'팀'])):<>
 {opt('기억할 때 영어를 보여 주고, 내 차례에는','mode',[['meaning','짝이 되는 말 보기'],['easy','영어 그대로 보기']])}
 {opt('신호 속도','speed',[[1950,'천천히'],[1400,'보통'],[970,'빠르게']])}
 {opt('목표 길이','goal',[[4,'4개'],[6,'6개'],[10,'10개']])}
 <small>한 판에 네 단어를 사용해요. 새로 시작하면 다시 뽑아요.</small></>}
 {!grammar&&!valid(rows(o))&&<p>영어와 뜻이 겹치지 않게 입력해 주세요. 영어 18자, 뜻 28자까지 가능해요.</p>}
 <button className="primary" disabled={!grammar&&!valid(rows(o))} onClick={()=>save(o)}>이 설정으로 새로 시작</button>
 </Panel>
}
function pool(o){
 if(o.set!=='문법 문제은행')return quiz(rows(o))
 return mix(getBank().bank.filter(q=>q.mode==='pick'&&!q.art&&q.topic===o.topic)).map(q=>({...q,choices:mix(q.choices)}))
}
function App(){
 const [game,select]=useState(null),[sound,setSound]=useState(true),[settings,open]=useState(false),[options,save]=useState(load),[id,restart]=useState(0)
 const reset=()=>restart(n=>n+1)
 const Game=game===1?Snakes:Memory
 return <>
 <Header game={game} home={()=>select(null)} settings={()=>open(true)} sound={sound} toggle={()=>{if(sound)window.speechSynthesis?.cancel();else tone(2);setSound(!sound)}}/>
 {game===null?<Lobby select={select}/>:<Game key={id} o={{...options[game],sampleWords:game?[]:rows(options[game]),standalonePool:()=>pool(options[game]),title:options[game].set==="문법 문제은행"?topicName(options[game].topic):options[game].set}} sound={sound} reset={reset}/>}
 {settings&&<Settings game={game} initial={options[game]} close={()=>open(false)} save={o=>{
 const update=options.map((v,i)=>i===game?o:v)
 try{localStorage.setItem('cb-reef-1',JSON.stringify(update))}catch{}
 save(update);open(false);reset()
 }}/>}
 </>
}
createRoot(document.getElementById('root')).render(<App/>)
