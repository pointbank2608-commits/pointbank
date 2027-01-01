import WordActions from './WordActions';
import { lastWords, rememberWords, selectMaterial, selectedMaterial } from '../lib/teacherWords';
import { trialCards, trialGame } from '../lib/trialGame';
import TrialContinuation from './TrialContinuation';
import Icon from './DiscoveryIcon';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { captions, historyKey, recentGames, relatedGames } from '../lib/gameDiscovery';
import { starterCards, type QuickActivitySource } from '../lib/quickActivity';
import { wordListToCards } from '../lib/gameFromWords';
import type { WordList, FullCardItem } from '../lib/types';
import { useGameFavorites } from './GameFavoriteButton';
import HomeListPicker from './HomeListPicker';
import GameCreateButton from './GameCreateButton';
import '../styles/game-discovery.css';

export default function HomeDiscovery({ lists, loading }: { lists: WordList[]; loading: boolean }) {
  const { t, i18n } = useTranslation();
  const en = i18n.resolvedLanguage?.startsWith('en');
  const { academy, session, profile, hasFullAccess } = useAuth();
  const navigate = useNavigate();
  const ownerId = session?.user.id;
  const academyId = academy?.id;
  const { state } = useLocation();
  const trial = ownerId && state?.ownerId === ownerId ? trialGame(state.trialGame) : undefined;
  const history = historyKey(ownerId, academyId);
  const [chosen,setChosen] = useState(()=>selectedMaterial(history));
  const [draft,setDraft] = useState(()=>lastWords(history));
  const [saved,setSaved] = useState<WordList>();
  const available = saved ? [saved,...lists.filter(l=>l.id!==saved.id)] : lists;
  const activeDraft = chosen === 'temporary' && draft.length > 0;
  const continuation = trial && (chosen==='sample' || (activeDraft && draft.length>=3 && draft.every(c=>c.meaning.trim()) && new Set(draft.map(c=>c.meaning)).size===draft.length)) ? trial : undefined;
  const sample = continuation ? trialCards : starterCards;
  const list = available.find(l=>l.id===chosen);
  const name = en ? 'Basic English' : '기초 영단어';
  const choose = (id:string) => { selectMaterial(history,id); setChosen(id); };
  const applyWords = (cards:FullCardItem[]) => {
    if (cards===sample) { choose('sample'); return; }
    rememberWords(history,cards);
    setDraft(cards);
    setChosen('temporary');
  };
  const source = useMemo<QuickActivitySource>(()=>({
    ownerId, academyId, id:activeDraft?'temporary':list?.id??'sample',
    name:activeDraft?(en?'My words':'내 단어'):list?.name??name, kind:list?.kind||'word',
    cards:activeDraft?draft:list?wordListToCards(list):sample,
  }),[ownerId,academyId,activeDraft,draft,list,en,name,sample]);
  const games = useMemo(() => relatedGames(source, undefined, hasFullAccess, profile?.free_game_choices),
    [source, hasFullAccess, profile?.free_game_choices]);
  const recent = recentGames(history).map(id => games.find(g => g.type === id)).find(Boolean);
  const hero = recent || games[0];
  const favorites = useGameFavorites();
  const more = games.filter(g => g !== hero).sort((a,b) => Number(favorites.ids.has(b.type)) - Number(favorites.ids.has(a.type))).slice(0,2);
  const sentence = source.kind === 'sentence';
  const sheet = !sentence && source.cards.every(c => c.meaning?.trim());
  const launch = { quickSource: source, gameHub: true };
  const start = en ? 'Play now' : '바로 시작';
  return <div className="hub-home">
    <header className="hub-heading">
      <h1>{t('nav.dashboard')}</h1>
      <form className="hub-search" role="search" onSubmit={e => {
        e.preventDefault();
        navigate('/games', { state: { gameSearch: new FormData(e.currentTarget).get('game') } });
      }}>
        <input name="game" type="search" aria-label={t('classroomUx.searchGames')} placeholder={en ? 'Search games or activities' : '게임 이름이나 활동으로 검색'} />
        <button aria-label={t('classroomUx.searchGames')}><Icon name="search" /></button>
      </form>
      <GameCreateButton />
    </header>
    {continuation && academyId && ownerId ? <TrialContinuation draft={activeDraft ? draft : undefined} onWords={applyWords} game={continuation} ownerId={ownerId} academyId={academyId} /> :
    loading && chosen !== 'sample' ? <p role="status">{t('common.loading')}</p> : hero ?
      <Link className="feature" to={hero.path} state={launch} aria-label={t(hero.nameKey) + ' ' + start}>
        <span className="heroart"><img src={hero.type === 'wordhoops' ? '/home/hoops-court.svg' : hero.cover ?? undefined} alt="" fetchPriority="high" /></span>
        <span className="herocopy">
          <span className="recommend"><Icon name={recent ? "clock" : "spark"} size={17} />
            {recent ? (en ? 'Recently played' : '최근에 한 게임') : (en ? 'Today’s pick' : '오늘의 추천 게임')}</span>
          <strong>{t(hero.nameKey)}</strong>
          <span className="pitch">{!en && hero.type === 'wordhoops' ? '뜻이 맞는 공을 골라 슛을 날려요.' : (!en && captions[hero.type]) || t(hero.descKey)}</span>
          <span className="go"><Icon name="play" size={16} />{start}</span>
        </span>
      </Link> : <p role="status">{en ? 'Try another list or edit this one.' : '이 자료로 바로 시작할 게임이 없어요. 다른 단어장을 선택하거나 내용을 수정해 주세요.'} <Link to="/wordlists">{t('flow.loadMaterial')}</Link></p>}
    <div className="lesson">
      <span className="bookicon"><Icon name="book" size={24} /></span>
      <div className="min-w-0"><div className="bookname"><b className="truncate">{source.name}</b><small>{t('quick.items',{count:source.cards.length})}</small></div>
        <p className="truncate">{source.cards.slice(0,8).map(c => c.word).join(' · ')}{source.cards.length > 8 && ' …'}</p></div>
      <HomeListPicker draft={draft} onWords={applyWords} sample={sample} lists={available} sampleName={name} selectedId={source.id} loading={loading} onSelect={id => {
        if (trial && id !== 'sample' && id !== 'temporary') navigate('/dashboard', {replace:true});
        choose(id);
      }} />
    </div>
    {activeDraft && <div className="flex flex-wrap items-center justify-between gap-1">
      <span className="text-sm font-medium text-slate-600">{en?'Temporary · this tab only':'임시 보관 중 · 이 탭에서만 유지돼요'}</span>
      <WordActions key={JSON.stringify(draft)} source={source} onSaved={row=>{setSaved(row); choose(row.id);}}/>
    </div>}
    {saved && chosen===saved.id && <p role="status" className="text-sm font-bold text-emerald-700">{saved.name} · {en?'Saved':'저장 완료'}</p>}
    <div className="rowhead"><h2>{sentence ? (en ? 'Same sentences' : '같은 문장으로 다른 활동') : (en ? 'Same words' : '같은 단어로 다른 활동')}</h2>
      <Link className="viewall" to="/games" state={list || continuation || activeDraft ? { quickSource: source } : undefined}>{en ? 'All games' : '게임 전체 보기'} ›</Link>
    </div>
    <div className="homegrid">
      {more.map(g => <Link className="homelink" key={g.type} to={g.path} state={launch}>
        <span className="cover"><img src={g.cover ?? undefined} alt="" /><span className="playdot"><Icon name="play" size={12} /></span></span>
        <strong>{t(g.nameKey)}</strong><small>{(!en && captions[g.type]) || t(g.descKey)}</small>
      </Link>)}
      {hasFullAccess && <Link className="homelink" to="/materials/worksheet" state={{ materialsOwnerId: ownerId, materialsAcademyId: academyId,
        materialsWords: source.cards, materialsKind: source.kind, materialsSourceName: source.name, materialsTab: sheet ? 'writtenTest' : 'list' }}>
        <span className="cover paperpic"><span className="sheetart"><b>{sheet ? 'Word Quiz' : 'English'}</b>
          {source.cards.slice(0,3).map((c,i) => <span key={c.id}>{i+1}. {c.word}</span>)}</span>
          <svg viewBox="0 0 48 130" aria-hidden="true"><g transform="rotate(16 24 65)"><rect x="14" y="9" width="20" height="100" rx="5" fill="#f6a01b"/><path fill="#ffdf61" d="M17 28H25V107H17Z"/><rect x="14" y="8" width="20" height="18" rx="4" fill="#fc8685"/><path fill="#ffead6" d="M14 107h20l-10 19z"/><path fill="#273150" d="M20 119h8l-4 7z"/></g></svg>
        </span>
        <strong>{sheet ? (en ? 'Word meaning worksheet' : '뜻 쓰기 워크시트') : t('quick.worksheet')}</strong><small>{en ? 'Preview and print' : '미리 보고 인쇄해요'}</small>
      </Link>}
    </div>
  </div>;
}
