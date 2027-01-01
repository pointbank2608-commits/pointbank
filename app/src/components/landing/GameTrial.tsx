import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { recordLandingGame } from '../../lib/traffic';
import { trialCards, trialSignupLink } from '../../lib/trialGame';
import './game-trial.css';

const TrialBoard = lazy(() => import('./TrialBoard'));
const games = ['hoops', 'race'] as const;
type Game = typeof games[number];
const words = trialCards.map(({word, meaning}) => ({id:word, left:word, right:meaning}));

function Arrow() {
  return <svg aria-hidden="true" width="1.2em" height="1.2em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M3 12h17m-7-7 7 7-7 7"/></svg>;
}

function Signup({game}: {game?: Game}) {
  const { i18n } = useTranslation();
  return <a href={trialSignupLink(game)} className="trial-action">
    {i18n.language.startsWith('en') ? 'Use my own words' : '내 단어로 만들기'} <Arrow/>
  </a>;
}

export function TrialCallout({game}: {game?: Game}) {
  const en = useTranslation().i18n.language.startsWith('en');
  return <section className="trial-callout">
    <h2>{en ? 'Play again with your class vocabulary' : '방금 해본 게임, 우리 반 단어로'}</h2>
    <Signup game={game}/>
    <p>{en ? '14-day free trial' : '14일 무료 체험'}</p>
  </section>;
}

function WordPictures() {
  return words.map(({ left }) => <span key={left}><img alt="" src={`/landing2/w-${left}.webp`}/>{left}</span>);
}

function TrialDialog({ game, title, close }: { game: Game; title: string; close: () => void }) {
  const en = useTranslation().i18n.language.startsWith('en');
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return <dialog ref={dialog} className="trial-dialog" data-trial={game} onCancel={close} aria-label={title}>
    <div className="trial-toolbar"><strong>{title}</strong>
      <button type="button" onClick={close}>{en ? 'Close' : '닫기'} <span aria-hidden="true">×</span></button>
    </div>
    <Suspense fallback={<p className="p-8 text-center">{en ? 'Loading…' : '게임을 불러오고 있어요…'}</p>}>
      <TrialBoard game={game} words={words}/>
    </Suspense>
    <div className="trial-bottom"><Signup game={game}/></div>
  </dialog>;
}

export default function GameTrial({onPlay}: {onPlay: (game: Game) => void}) {
  const en = useTranslation().i18n.language.startsWith('en');
  const [game, setGame] = useState<Game | null>(null);
  const names = en ? { hoops: 'Basketball', race: 'Racing' } : { hoops: '농구 게임', race: '레이싱 게임' };
  const buttons = en ? { hoops: 'Try basketball', race: 'Try racing' } : { hoops: '농구 체험하기', race: '레이싱 체험하기' };
  function play(id: Game) {
    recordLandingGame();
    setGame(id);
    onPlay(id);
  }

  return <div className="word-trial">
    <section className="trial-hero">
      <div className="trial-intro">
        <h1>{en ? 'Turn textbook words into review games and worksheets' : <>교재 속 단어로 만드는{' '}<br/>복습 게임과 워크시트</>}</h1>
        <p>{en ? 'Use today’s words for a classroom game and a printable worksheet.' : <>오늘 배운 단어로 교실 게임과<br/> 인쇄 워크시트를 준비해요.</>}</p>
        <a className="trial-action" href="#try">{en ? 'Try games without signing up' : '가입 없이 게임 체험하기'} <Arrow/></a>
        <div className="trial-paper" aria-hidden="true"><WordPictures/></div>
      </div>
      <button className="trial-preview" type="button" onClick={() => play('hoops')} aria-label={en ? 'Play the basketball preview' : '농구 게임 미리보기 실행'}>
        <picture>
          <source media="(max-width: 640px)" srcSet="/landing2/preview-solo.jpg"/>
          <img src="/landing2/preview-hoops.jpg" width="1280" height="720" alt={en ? 'Choose the meaning of apple' : 'apple의 뜻을 골라 슛하는 단어 농구 대결'}/>
        </picture>
      </button>
    </section>
    <p className="trial-question">{en ? 'Still typing the same words into every game?' : '게임마다 같은 단어를 다시 입력하고 계셨나요?'}</p>
    <section id="try" className="trial-games">
      <h2>{en ? 'One word list, two games' : '단어 한 번 입력, 여러 게임으로 복습'}</h2>
      <div className="trial-words"><b>{en ? 'My words' : '내 단어장'}</b><WordPictures/></div>
      <svg className="trial-path" viewBox="0 0 220 38" preserveAspectRatio="none" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M110 0Q110 18 90 18H24Q9 18 9 34M110 0Q110 18 130 18H196Q211 18 211 34M4 28l5 7 5-7m192 0 5 7 5-7"/>
      </svg>
      <div className="trial-choices">
        {games.map(id => <button className="trial-card" key={id} type="button" aria-label={buttons[id]} onClick={() => play(id)}>
          <img src={`/landing2/preview-${id}.jpg`} alt="" width="1280" height="720"/>
          <span className="trial-caption"><strong>{names[id]}</strong><span className="trial-action">{buttons[id]} <Arrow/></span></span>
        </button>)}
      </div>
    </section>
    {game && <TrialDialog game={game} title={names[game]} close={() => setGame(null)}/>}
  </div>;
}
