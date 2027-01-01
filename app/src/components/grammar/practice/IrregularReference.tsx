import {useState} from 'react'
import data from './irregular.json'
import './irregular.css'

type Kind='cmp'|'verbs'
type Files=Record<Kind,[string,string]>
const links:Files={
  cmp:['/grammar-practice/cmp.pdf','/grammar-practice/cmp-key.pdf'],
  verbs:['/grammar-practice/verbs.pdf','/grammar-practice/verbs-key.pdf']
}
function pattern([base,,past,pp]:string[]){
  if(past.includes('/')||pp.includes('/'))return '여러 형태'
  if(base===past&&past===pp)return 'AAA'
  if(base===pp)return 'ABA'
  if(base===past)return 'AAB'
  if(past===pp)return 'ABB'
  return 'ABC'
}
// JSON order is shared with the numbered worksheets.
const verbs=data.verbs
export function IrregularReference({kind,files=links,teacher=true,onReveal}:{
  kind:Kind;files?:Files;teacher?:boolean;onReveal?:()=>void
}){
  const verb=kind==='verbs'
  const rows=verb?verbs:data.cmp
  const [query,search]=useState('')
  const [group,filter]=useState('')
  const [loaded,open]=useState(false)
  const [hidden,hide]=useState(false)
  const title=verb?'불규칙 동사 '+verbs.length+'개':'불규칙 비교급·최상급과 관련 표현 20가지'
  const visible=rows.map((r,i)=>({r,i})).filter(({r,i})=>
    (!group||(verb?Math.floor(i/12)+1===Number(group):i<10?group==='1':group==='2'))&&
    r.join(' ').toLowerCase().includes(query.trim().toLowerCase()))
  return <details className="cb-irregular" onToggle={e=>{
    open(e.currentTarget.open)
    if(e.currentTarget.open)onReveal?.()
  }}>
    <summary>{title} · 변화표와 워크시트</summary>
    {loaded&&<>
      <div className="ir-tools">
        <input type="search" aria-label="변화표 단어 검색" value={query} placeholder={verb?'예) 쓰다, wrote':'예) 좋은, better'} onChange={e=>search(e.target.value)}/>
        <select aria-label="워크시트 범위" value={group} onChange={e=>filter(e.target.value)}>
          <option value="">전체 범위</option>
          {Array.from({length:verb?verbs.length/12:2},(_,i)=><option key={i} value={i+1}>{verb?(i>14?'확장 ':'')+(i+1)+'회 · '+(i*12+1)+'~'+(i+1)*12:i?'2쪽 · 쓰임 구별':'1쪽 · 불규칙 변화'}</option>)}
        </select>
        <button type="button" onClick={()=>{if(hidden)onReveal?.();hide(!hidden)}}>{hidden?'정답 확인':'변화형 가리기'}</button>
        <a href={files[kind][0]} download={title+' 워크시트.pdf'}>워크시트 PDF ↓</a>
        {teacher&&<a href={files[kind][1]} download={title+' 정답.pdf'}>정답지 PDF ↓</a>}
      </div>
      <div className="ir-scroll">
        <table aria-label={title}>
          <thead><tr>{['번호',verb?'동사원형':'원급','뜻',verb?'과거형':'비교급',verb?'과거분사':'최상급',verb?'변화':'예문'].map(h=><th key={h}>{h}</th>)}</tr></thead>
          <tbody>{visible.map(({r,i})=><tr key={i}><td>{i+1}</td><th scope="row">{r[0]}</th><td>{r[1]}</td>
            <td>{hidden?'_____':r[2]}</td><td>{hidden?'_____':r[3]}</td><td>{verb?pattern(r):hidden?'—':r[4]}</td></tr>)}</tbody>
        </table>
        {!visible.length&&<p>이 범위에 맞는 단어가 없어요. 전체 범위에서 다시 찾아보세요.</p>}
      </div>
      <small>{verb?'1~15회는 기본, 16~18회는 확장이에요. A·B·C에서 같은 글자는 같은 철자예요. ABB는 과거형과 과거분사가 같아요. ':'1~10은 불규칙 변화, 11~20은 뜻과 쓰임을 구별하는 연습이에요. '}슬래시는 가능한 형태를 함께 표시해요.</small>
      {!hidden&&<ul>{data.notes[kind].map(note=><li key={note}>{note}</li>)}</ul>}
    </>}
  </details>
}
