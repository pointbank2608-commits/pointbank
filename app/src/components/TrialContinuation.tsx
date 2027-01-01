import { lazy, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { parseActivityInput, type QuickActivitySource } from '../lib/quickActivity';
import { trialCards as sample, type TrialGame } from '../lib/trialGame';
import type { FullCardItem } from '../lib/types';
import AccessibleDialog from './AccessibleDialog';
import './landing/game-trial.css';

const TrialBoard = lazy(() => import('./landing/TrialBoard'));

export default function TrialContinuation({game, ownerId, academyId}: {
  game: TrialGame; ownerId: string; academyId: string;
}) {
  const { i18n } = useTranslation();
  const en = i18n.language.startsWith('en');
  const navigate = useNavigate();
  const [input, setInput] = useState('');
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState(false);
  const [racing, setRacing] = useState<FullCardItem[]>();
  const title = game === 'hoops' ? (en ? 'Word basketball' : '단어 농구 대결') : (en ? 'Solo racing' : '레이싱 · 혼자 체험');
  function start(cards: FullCardItem[]) {
    if (game === 'race') {
      setRacing(cards);
      return;
    }
    const quickSource: QuickActivitySource = {
      ownerId, academyId, cards, kind: 'word', id: cards === sample ? 'sample' : 'temporary',
      name: cards === sample ? (en ? 'Sample words' : '샘플 단어') : (en ? 'My words' : '내 단어'),
    };
    navigate('/games/wordhoops', {state: {quickSource, gameHub: true}});
  }
  return <section aria-label={title} className="feature trial-continue">
    {!editing && <span className="heroart"><img alt="" src={game === 'hoops' ? '/home/hoops-court.svg' : '/landing2/preview-race.jpg'}/></span>}
    <div className={editing ? 'w-full' : 'herocopy'}>
      <span className="recommend">{en ? 'Continue your game' : '방금 해본 게임'}</span>
      <strong className="block text-xl font-black">{title}</strong>
      {editing ? <form onSubmit={e => {
        e.preventDefault();
        const cards = parseActivityInput(input.split(/\r?\n/).map(line =>
          /[\t|]/.test(line) ? line : line.trim().replace(/^(\S+?)(?:, *| +)/, '$1\t')
        ).join('\n'));
        if (cards.length < 3 || cards.some(c => !c.word || !c.meaning)
          || new Set(cards.map(c => c.word.toLowerCase())).size !== cards.length
          || new Set(cards.map(c => c.meaning)).size !== cards.length) {
          setError(true);
          return;
        }
        start(cards);
      }}>
        <label className="block py-2 font-bold" htmlFor="trial-input">{en ? 'Enter at least 3 words and meanings, one pair per line.' : '단어와 뜻을 한 줄에 한 쌍씩 3개 이상 입력해 주세요.'}</label>
        <textarea id="trial-input" autoFocus rows={4} className="block w-full rounded-xl border border-blue-200 bg-white p-3 text-base"
          value={input} onChange={e => { setInput(e.target.value); setError(false); }} placeholder={'apple 사과\nbanana 바나나\ncat 고양이'}/>
        {error && <p role="alert" className="mt-2 font-bold text-error">{en ? 'Use 3 or more distinct words and meanings.' : '단어와 뜻을 모두 채우고, 서로 다른 단어와 뜻을 3쌍 이상 넣어 주세요.'}</p>}
        <div className="flex flex-wrap items-center gap-x-5 pt-2">
          <button type="submit" className="go mt-0!">{en ? 'Start game' : '게임 시작'}</button>
          <button type="button" className="min-h-11 font-bold" onClick={() => setEditing(false)}>{en ? 'Back' : '뒤로'}</button>
        </div>
      </form> : <>
        <button className="go" onClick={() => setEditing(true)}>{en ? 'Use my words' : '내 단어 넣기'}</button>
        <button className="min-h-11 font-bold text-primary underline" onClick={() => start(sample)}>{en ? 'Replay sample' : '샘플로 다시 하기'}</button>
      </>}
      <button className="min-h-10 text-sm font-bold" onClick={() => navigate('/dashboard', {replace:true})}>{en ? 'Show recommendations' : '추천 게임 보기'} →</button>
    </div>
    {racing && <AccessibleDialog label={title} className="trial-dialog trial-racing" onClose={() => setRacing(undefined)}>
      <div className="trial-toolbar"><strong>{title}</strong><button onClick={() => setRacing(undefined)}>{en ? 'Close' : '닫기'} ×</button></div>
      <Suspense fallback={<p>{en ? 'Loading…' : '준비 중…'}</p>}>
        <TrialBoard game="race" words={racing.map(c => ({id:c.id,left:c.word,right:c.meaning!}))}/>
      </Suspense>
    </AccessibleDialog>}
  </section>;
}
