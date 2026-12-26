// Local integration fixture. No account, remote lessons, analytics or student data.
import {useState} from 'react'
import {createRoot} from 'react-dom/client'
import {BrowserRouter} from 'react-router-dom'
import '../../src/tailwind.css'
import '../../src/i18n'
import {AuthProvider} from '../../src/context/AuthContext'
import {ToastProvider} from '../../src/context/ToastContext'
import LessonSlideSorter from '../../src/components/LessonSlideSorter'
import LessonSlideContent from '../../src/components/LessonSlideContent'
import type {LessonSlide} from '../../src/lib/types'

import {decks,pairs} from './rules.mjs'
const lists=Object.entries(decks).map(([name,text],i)=>({id:String(i+1),name:'예시 · '+name,items:pairs(text).map(([word,meaning],n)=>({word,meaning,id:String(i)+'-'+n}))}))
const key='english-arcade.lesson.test.v1'
function Demo(){
 const [slides,setSlides]=useState<LessonSlide[]>(()=>JSON.parse(localStorage.getItem(key)??'[]'))
 const [active,setActive]=useState('')
 const slide=slides.find(s=>s.id===active)
 if(slide)return <main className="flex h-dvh flex-col bg-slate-900">
   <button className="p-3 font-bold text-white" onClick={()=>setActive('')}>수업 만들기로 돌아가기</button>
   <section className="relative flex-1"><LessonSlideContent slide={slide} fill lessonName="영어 놀이터" words={[]} attendance={null} preview/></section>
 </main>
 return <main className="mx-auto max-w-7xl p-4">
   <h1 className="text-2xl font-bold">수업 만들기 · 영어 놀이터</h1>
   <p className="my-2">이 브라우저에만 저장되는 테스트 수업이에요. 활동 추가에서 게임을 선택하세요. 예시 단어장과 실제 문법 문제은행을 사용해요.</p>
   <LessonSlideSorter academyId="" classId={null} lessonName="영어 놀이터" slides={slides} onChange={next=>{setSlides(next);localStorage.setItem(key,JSON.stringify(next))}} wordListId="" wordLists={lists} onPresentFrom={setActive}/>
 </main>
}
createRoot(document.getElementById('root')!).render(<BrowserRouter><AuthProvider><ToastProvider><Demo/></ToastProvider></AuthProvider></BrowserRouter>)
