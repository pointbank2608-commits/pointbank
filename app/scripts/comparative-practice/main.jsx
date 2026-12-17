import React from 'react'
import {createRoot} from 'react-dom/client'
import {Practice,QuestionBank,art} from '../../src/components/grammar/practice/Practice.jsx'
import animals from '../../public/grammar-scenes/animals.svg?inline'
import height from '../../public/grammar-scenes/height.svg?inline'
import length from '../../public/grammar-scenes/length.svg?inline'
import weight from '../../public/grammar-scenes/weight.svg?inline'

import cmp from '../../public/grammar-practice/cmp.pdf?inline'
import cmpKey from '../../public/grammar-practice/cmp-key.pdf?inline'
import verbs from '../../public/grammar-practice/verbs.pdf?inline'
import verbsKey from '../../public/grammar-practice/verbs-key.pdf?inline'

Object.assign(art,{animals,height,length,weight})
function Demo(){
  const [query,search]=React.useState('')
  const [plan,set]=React.useState(null)
  return <div style={{maxWidth:1080,margin:'24px auto',padding:'0 16px'}}>
    <div className="cb-practice" style={{height:'auto',background:'white',marginBottom:16}}>
      {plan?<button type="button" onClick={()=>set(null)}>← 문제은행에서 새로 고르기</button>
       :<input type="search" style={{width:'100%'}} aria-label="문법이나 문제 검색" placeholder="문법이나 문제 검색   예) can 부탁, 명사적 용법" value={query} onChange={e=>search(e.target.value)}/>}
    </div>
    {plan?<Practice plan={plan} onSave={set}/>:<QuestionBank files={{cmp:[cmp,cmpKey],verbs:[verbs,verbsKey]}} onPick={set} query={query} onClear={()=>search('')}/>}
  </div>
}
createRoot(document.getElementById('root')).render(<Demo/>)
