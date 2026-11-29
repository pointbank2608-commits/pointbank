import { lazy, Suspense } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';

const Episodes = lazy(() => import('./StudentEpisodePractice'));
const Words = lazy(() => import('./StudentVocabularyPractice'));
const Books = lazy(() => import('./StudentBookshelf'));

const cards = [
  { id: 'animation', ko: '애니메이션으로 배우기', en: 'Learn with animation', image: 'i-video' },
  { id: 'words', ko: '빈출 단어 익히기', en: 'Practise frequent words', image: 'i-lesson' },
  { id: 'books', ko: '영어책 읽기', en: 'Read English books', image: 'p-books' },
] as const;

export function isStudyDetail(value: string | null) {
  return cards.some(card => card.id === value);
}

export default function StudentStudyCards({ en, token }: { en: boolean; token: string }) {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const selected = cards.find(card => card.id === params.get('practice'));
  const urlFor = (practice?: string) => {
    const next = new URLSearchParams(params);
    if (practice) next.set('practice', practice); else next.delete('practice');
    return '?' + next.toString();
  };

  if (selected) return <section className="mx-auto w-full max-w-xl space-y-4">
    <button type="button" className="min-h-11 font-bold text-blue-700" onClick={() => {
      if (location.state?.fromStudy) navigate(-1);
      else navigate(urlFor(), { replace: true });
    }}>{en ? '← Study' : '← 학습'}</button>
    <h1 className="flex items-center gap-3 rounded-2xl bg-sky-50 p-4 text-2xl font-bold">
      <img src={'/landing2/' + selected.image + '.webp'} alt="" className="size-12 object-contain" />
      {en ? selected.en : selected.ko}
    </h1>
    <Suspense fallback={<p role="status">{en ? 'Loading…' : '불러오는 중…'}</p>}>
      {selected.id === 'animation' && <Episodes en={en} />}
      {selected.id === 'words' && <Words token={token} en={en} />}
      {selected.id === 'books' && <Books en={en} />}
    </Suspense>
  </section>;

  return <section aria-label={en ? 'Independent study' : '자율학습'} className="mx-auto grid w-full max-w-xl gap-3">
    {cards.map(card => <Link key={card.id} to={urlFor(card.id)} state={{ fromStudy: true }}
      className="flex min-h-28 items-center gap-4 rounded-2xl border border-sky-200 bg-white px-5 py-3 text-xl font-bold text-deep-navy shadow-sm hover:bg-sky-50">
      <img src={'/landing2/' + card.image + '.webp'} alt="" className="size-20 shrink-0 object-contain" />
      <span className="flex-1">{en ? card.en : card.ko}</span><span aria-hidden="true">›</span>
    </Link>)}
  </section>;
}
