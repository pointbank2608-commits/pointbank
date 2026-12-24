import {useState} from 'react'
import {FocusPicker} from './FocusPicker'
import type {FocusPlan} from './catalog'

export function ChooseFocus({onChoose,label='선택'}:{onChoose:(plan:FocusPlan)=>void;label?:string}){
  const [query,set]=useState('')
  return <section className="fg space-y-3">
    <input className="w-full rounded-xl border bg-white p-3" type="search" aria-label="문법 찾기" placeholder="문법 찾기 · 예) can 부탁, 명사적 용법" value={query} onChange={e=>set(e.target.value)}/>
    <FocusPicker single={label} query={query} onClear={()=>set('')} onAdd={([plan])=>onChoose(plan)}/>
  </section>
}
