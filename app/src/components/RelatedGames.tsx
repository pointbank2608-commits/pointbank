import AccessibleDialog from './AccessibleDialog';
import WordActions from './WordActions';
import GameWordEntry, { acceptsWordText } from './GameWordEntry';
import Icon from './DiscoveryIcon';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import { useGameWorkspace } from '../context/GameWorkspaceContext';
import { GAME_META } from '../lib/gameMeta';
import { captions, relatedGames } from '../lib/gameDiscovery';
import type { QuickActivitySource } from '../lib/quickActivity';
import '../styles/related-games.css';

export default function RelatedGames() {
  const { t, i18n } = useTranslation();
  const en = i18n.resolvedLanguage?.startsWith('en');
  const { session, academy, profile, hasFullAccess } = useAuth();
  const workspace = useGameWorkspace();
  const info = workspace?.info;
  const navigate = useNavigate();
  const { state } = useLocation();
  const [more, setMore] = useState(false);
  const [peek, setPeek] = useState(false);
  const [savedList,setSavedList] = useState<{original:QuickActivitySource;id:string;name:string}>();
  const [entering,setEntering] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [folded, setFolded] = useState(false);
  const scroll = useRef<HTMLDivElement>(null);
  const current = info?.gameType;
  const selected = info?.selected;
  const source = useMemo<QuickActivitySource | undefined>(() => {
    if (!selected || !current || current === 'quizshow' || selected.config.setupKind === 'names'
      || selected.config.setupKind === 'numbers') return;
    const original = selected.config.classroomSource;
    if (original?.cards.length) return original;
    // Inferred labels can be participants, scores or pieces. Only reuse educational content.
    if (!info?.sourceCards?.length || !(selected.config.pairs || selected.config.flashcards ||
      ['unscramble', 'sentencesplash', 'wordtrain', 'sentencerocket', 'anagram', 'hangman', 'spellword'].includes(current))) return;
    return { id: 'activity:' + selected.id, name: selected.name, cards: info.sourceCards,
      kind: ['unscramble','sentencesplash','wordtrain','sentencerocket'].includes(current) ? 'sentence' : 'word' };
  }, [selected, current, info?.sourceCards]);
  const next = useMemo(() => source ? relatedGames(source, current, hasFullAccess, profile?.free_game_choices) : [],
    [source, current, hasFullAccess, profile?.free_game_choices]);
  const available = !!next.length && !workspace?.fullscreen;
  useLayoutEffect(() => {
    if (!available) return;
    document.body.dataset.gameRail = folded ? 'fold' : 'open';
    return () => { delete document.body.dataset.gameRail; };
  }, [available, folded]);
  useLayoutEffect(() => { if (scroll.current) scroll.current.scrollTop = 0; }, [more, source]);
  if (!available || !source) return null;
  const editWords = source.kind==='word' && info?.temporary && !info.sharedView && acceptsWordText(info.gameType);
  const title = en ? 'Suggested games' : '추천 게임';
  const topic = source.kind === 'sentence' ? (en ? 'Same sentences' : '같은 문장으로 다른 게임') : (en ? 'Same words' : '같은 단어로 다른 게임');
  const close = en ? 'Close suggestions' : '추천 게임 닫기';
  function play(path: string) {
    if (!source || !session || !academy) return;
    const saved = savedList?.original === source ? savedList : undefined;
    const quickSource = { ...source, id:saved?.id || source.id, name:saved?.name || source.name, ownerId: session.user.id, academyId: academy.id };
    navigate(path, { replace: !!state?.gameHub, state: { quickSource, gameHub: state?.gameHub, relatedPlay: true } });
  }
  return <>
    {entering && editWords && <AccessibleDialog label={en?'Use my words':'내 단어 넣기'} onClose={()=>setEntering(false)}>
      <div className="p-5"><GameWordEntry direct onClose={()=>{setEntering(false);setDrawer(false);}}/></div>
    </AccessibleDialog>}
    <button className="rg-restore" aria-label={en ? 'Expand suggestions' : '추천 게임 펼치기'} onClick={() => setFolded(false)}>
      <Icon name="left" /><span>{title}</span>
    </button>
    <button className="rg-mobile" aria-expanded={drawer} onClick={() => setDrawer(true)}><Icon name="list" />{topic}</button>
    {drawer && <button className="rg-scrim" aria-label={close} onClick={() => { setDrawer(false); setPeek(false); }} />}
    <aside className={'rg-rail' + (drawer ? ' rg-show' : '')} aria-label={title}
      onKeyDown={event => { if (event.key === 'Escape') { setDrawer(false); setPeek(false); } }}>
      <div className="rg-head">
        <div className="rg-line">
          <h2>{more ? (en ? 'Other games' : '다른 게임 전체') : topic}</h2>
          <button className="rg-fold" aria-label={en ? 'Collapse suggestions' : '추천 게임 접기'} onClick={() => { setPeek(false); setDrawer(false); setFolded(true); }}><Icon name="fold" /></button>
          <button className="rg-close" aria-label={close} onClick={() => { setDrawer(false); setPeek(false); }}><Icon name="close" /></button>
        </div>
        <button className="rg-book" aria-expanded={peek} onClick={() => setPeek(!peek)}>
          <Icon name="book" size={17} /><b>{source.name || t('quick.sampleTitle')}</b> · {t('quick.items', { count: source.cards.length })}<Icon name="down" size={16} />
        </button>
        {peek && <div className="rg-words">{source.cards.map(c => <div key={c.id}><b>{c.word}</b><span>{c.meaning}</span></div>)}</div>}
        {info?.temporary && !info.sharedView && <WordActions key={JSON.stringify(source)} source={source}
          onSaved={row=>setSavedList({original:source,id:row.id,name:row.name})}
          onEdit={editWords && (source.id==='sample'||source.cards.every(card=>card.id.startsWith('sample-'))) ? ()=>setEntering(true) : undefined}/>}
      </div>
      <div className={'rg-shelf' + (more ? ' rg-more' : '')} ref={scroll}>
        {(more ? next : next.slice(0, 3)).map(g => <button key={g.type} className="rg-card" onClick={() => play(g.path)}>
          <span className="rg-pic"><img alt="" src={g.cover ?? undefined} loading="lazy" />
            {GAME_META[g.type] && <span className="rg-time">{t('gameMeta.minutes', { n: GAME_META[g.type].minutes })}</span>}
            <span className="rg-hover"><Icon name="play" /></span>
          </span>
          <span className="rg-caption"><span className="rg-title">{t(g.nameKey)}</span>
            <span className="rg-detail">{(!en && captions[g.type]) || t(g.descKey)}</span></span>
        </button>)}
      </div>
      {next.length > 3 && <div className="rg-bottom"><button onClick={() => setMore(!more)}>
        {more ? <><Icon name="left" />{en ? 'Back to suggestions' : '추천으로 돌아가기'}</> : <>{en ? 'More games' : '게임 더보기'}<Icon name="right" /></>}
      </button></div>}
    </aside>
  </>;
}
