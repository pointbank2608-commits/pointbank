import { lazy, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import WordEntry from './WordEntry';
import type { QuickActivitySource } from '../lib/quickActivity';
import { trialCards as sample, type TrialGame } from '../lib/trialGame';
import type { FullCardItem } from '../lib/types';
import AccessibleDialog from './AccessibleDialog';
import './landing/game-trial.css';

const TrialBoard = lazy(() => import('./landing/TrialBoard'));

export default function TrialContinuation({game, ownerId, academyId, draft, onWords}: {
  game: TrialGame; ownerId: string; academyId: string; draft?:FullCardItem[]; onWords:(cards:FullCardItem[])=>void;
}) {
  const { i18n } = useTranslation();
  const en = i18n.language.startsWith('en');
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [racing, setRacing] = useState<FullCardItem[]>();
  const title = game === 'hoops' ? (en ? 'Word basketball' : '단어 농구 대결') : (en ? 'Solo racing' : '레이싱 · 혼자 체험');
  function start(cards: FullCardItem[]) {
    onWords(cards);
    setEditing(false);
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
      {editing ? <WordEntry trial onApply={start} onCancel={()=>setEditing(false)} label={en?'Start game':'게임 시작'}/> : <>
        {draft && <button className="go" onClick={()=>start(draft)}>{en?'Replay my words':'내 단어로 다시 하기'}</button>}
        <button className={draft?"min-h-11 font-bold text-primary underline":"go"} onClick={() => setEditing(true)}>{en ? 'Use my words' : '내 단어 넣기'}</button>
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
