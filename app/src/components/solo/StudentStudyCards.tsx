import { lazy, Suspense, useState } from 'react';
import ReviewSection from './ReviewSection';
import WordMemoryPortalLinks from '../wordMemory/WordMemoryPortalLinks';

const StudentEpisodePractice = lazy(() => import('./StudentEpisodePractice'));

export default function StudentStudyCards({ en, token, wordProjects }: { en: boolean; token: string; wordProjects: boolean }) {
  const [open, setOpen] = useState<string>();
  const cards = [
    {id:'animation', title:en ? 'Learn with animation' : '애니메이션으로 배우기', image:'i-video', hint:en ? 'Listen to a scene and practise its lines.' : '장면을 듣고 대사를 따라 말해요.'},
    {id:'words', title:en ? 'Practise words' : '단어 연습하기', image:'i-lesson', hint:en ? 'Practise words from your lessons.' : '수업에서 만난 단어를 다시 연습해요.'},
    {id:'books', title:en ? 'Read English books' : '영어책 읽기', image:'p-books', hint:en ? 'Our bookshelf is being prepared.' : '영어책을 준비하고 있어요.'},
  ];
  return <section aria-label={en ? 'Independent study' : '자율학습'} className="mx-auto grid w-full max-w-xl gap-3">
    {cards.map(({id,title,image,hint}) => <article key={id} className="rounded-2xl border border-sky-200 bg-white text-deep-navy">
      <button type="button" aria-expanded={open === id} onClick={() => setOpen(open === id ? undefined : id)}
        className="flex min-h-24 w-full items-center gap-4 px-4 py-3 text-left">
        <img src={'/landing2/' + image + '.webp'} alt="" className="size-16 shrink-0 object-contain" />
        <span className="min-w-0 flex-1"><strong className="block text-xl">{title}</strong><span className="text-sm text-slate-600">{hint}</span></span>
        <span aria-hidden className="material-symbols-outlined text-blue-700">{open === id ? 'expand_less' : 'expand_more'}</span>
      </button>
      {open === id && <div className="space-y-3 border-t border-sky-100 p-3">
        {id === 'animation' && <Suspense fallback={<p role="status">{en ? 'Loading…' : '불러오는 중…'}</p>}><StudentEpisodePractice en={en} /></Suspense>}
        {id === 'words' && <><ReviewSection token={token} />{wordProjects && <WordMemoryPortalLinks token={token} />}</>}
        {id === 'books' && <p>{en ? 'Planned shelves: phonics, first picture books, independent reading and middle school reading.' : '파닉스 · 첫 그림책 · 혼자 읽기 · 중등 리딩 순으로 책장을 준비하고 있어요.'}</p>}
      </div>}
    </article>)}
  </section>;
}
