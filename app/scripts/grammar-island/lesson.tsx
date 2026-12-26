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

const key='grammar-island.lesson.test.v1'
function Demo(){
 const [slides,setSlides]=useState<LessonSlide[]>(()=>JSON.parse(localStorage.getItem(key)??'[]'))
 const [active,setActive]=useState('')
 const slide=slides.find(s=>s.id===active)
 if(slide)return <main className="flex h-dvh flex-col bg-slate-900">
   <button className="p-3 font-bold text-white" onClick={()=>setActive('')}>수업 만들기로 돌아가기</button>
   <section className="relative flex-1"><LessonSlideContent slide={slide} fill lessonName="보물섬" words={[]} attendance={null} preview/></section>
 </main>
 return <main className="mx-auto max-w-7xl p-4">
   <h1 className="text-2xl font-bold">수업 만들기 · 보물섬 문법 탐험</h1>
   <p className="my-2">이 브라우저에만 저장되는 테스트 수업이에요. 활동 추가에서 게임 또는 문제은행을 선택하세요.</p>
   <LessonSlideSorter academyId="" classId={null} lessonName="보물섬" slides={slides} onChange={next=>{setSlides(next);localStorage.setItem(key,JSON.stringify(next))}} wordListId="" wordLists={[]} onPresentFrom={setActive}/>
 </main>
}
createRoot(document.getElementById('root')!).render(<BrowserRouter><AuthProvider><ToastProvider><Demo/></ToastProvider></AuthProvider></BrowserRouter>)
