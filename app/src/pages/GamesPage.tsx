import { lastWords, selectedMaterial, selectMaterial } from '../lib/teacherWords';
import Icon from '../components/DiscoveryIcon';
import { captions, discoveryGames, historyKey, matchesGroup, recentGames, relatedGames } from '../lib/gameDiscovery';
import '../styles/game-discovery.css';
import GameCreateButton from '../components/GameCreateButton';
import GameCatalogNav from '../components/GameCatalogNav';
import {GameFavoriteButton, useGameFavorites} from '../components/GameFavoriteButton';
import { GAME_BROWSE_GROUPS, type GameBrowseGroup } from '../lib/gameBrowse';
import { prepareClassroomGame, classroomGameRequirement } from '../lib/gameWorkspace';
import { draftId, readActivityDraft, sampleActivityCards, starterCards, ownedQuickSource, type QuickActivitySource } from '../lib/quickActivity';
import { GAME_META } from '../lib/gameMeta';
import { useEffect, useState, useMemo, useLayoutEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import ClassChipRow from '../components/ClassChipRow';
import { useAuth } from '../context/AuthContext';
import { saveFreeGameChoices, fetchClassLibraryTypes, fetchMyStudentRow } from '../lib/api';
import { useClasses } from '../lib/useClasses';
import { GAME_CATALOG, canChooseFreeGame, isFreeTierGame, type GameCatalogEntry } from '../lib/gameCatalog';
import { PHONICS_GAMES, gameAvailability, gameName, phonicsGameUnits } from '../lib/phonicsGames';
import { gameVisual, worldBackground } from '../lib/phonicsGameVisuals';

import { useToast } from '../context/ToastContext';
import type { GameType } from '../lib/types';

type ViewMode = 'library' | 'all' | 'favorites' | 'recent';
type Category = GameBrowseGroup | 'team' | 'single' | 'all';
const categories: Exclude<Category,'all'>[] = ['word', 'sentence', 'team', 'single', ...GAME_BROWSE_GROUPS.slice(2)];
type BrowseState = { query: string; category: Category; mode: ViewMode; y: number };
// Remember the originating history entry, not a global filter for the next visit.
const browseHistory = new Map<string, BrowseState>();

function useBrowseState() {
  const location = useLocation();
  const { session, academy } = useAuth();
  const key = historyKey(session?.user.id, academy?.id) + ':' + location.key;
  const saved = browseHistory.get(key);
  const [query, setQuery] = useState<string>(saved?.query ?? location.state?.gameSearch ?? '');
  const [activeCategory, setActiveCategory] = useState<Category>(saved?.category ?? 'all');
  const [viewMode, setViewMode] = useState<ViewMode>(saved?.mode ?? location.state?.gameView ?? 'all');
  useLayoutEffect(() => {
    const y = browseHistory.get(key)?.y ?? 0;
    const frame = requestAnimationFrame(() => window.scrollTo(0, y));
    return () => cancelAnimationFrame(frame);
  }, [key]);
  useLayoutEffect(() => () => {
    if (browseHistory.size >= 20) browseHistory.delete(browseHistory.keys().next().value!);
    browseHistory.set(key, { query, category: activeCategory, mode: viewMode, y: window.scrollY });
  }, [key, query, activeCategory, viewMode]);
  function showAll() {
    setQuery('');
    setActiveCategory('all');
    setViewMode('all');
  }
  const allSelected = viewMode === 'all' && activeCategory === 'all' && !query.trim();
  return { query, setQuery, activeCategory, setActiveCategory, viewMode, setViewMode, showAll, allSelected };
}

function SearchGames({ query, setQuery }: { query: string; setQuery: (q:string) => void }) {
  const { t, i18n } = useTranslation();
  return <label className="hub-search"><input type="search" value={query} aria-label={t('classroomUx.searchGames')}
    placeholder={i18n.resolvedLanguage?.startsWith('en') ? 'Search games or activities' : '게임 이름이나 활동으로 검색'}
    onChange={e => setQuery(e.target.value)} /><Icon name="search" /></label>;
}

function filterGame(g: GameCatalogEntry, search: string, name: string, desc: string) {
  return [name, desc, captions[g.type], g.type].join(' ').toLocaleLowerCase().includes(search.trim().toLocaleLowerCase());
}

const phonicsUnits = phonicsGameUnits();
const phonicsCards = PHONICS_GAMES.map(game => ({
  game,
  unit: phonicsUnits.find(unit => !gameAvailability(game, unit)) ?? phonicsUnits.find(unit => game.stages.includes(unit.step)),
}));

const villageId = 'arcade:village';
function VillageCard({ sample = false }: { sample?: boolean }) {
  const { i18n } = useTranslation();
  const en = i18n.resolvedLanguage?.startsWith('en');
  const favorites = useGameFavorites();
  const name = en ? 'English Village Party · Classic' : '영어 마을 대작전 · 기본';
  return <div className="relative grid">
    <Link to={sample ? '/village-party.html' : '/games/village'} reloadDocument={sample}
      className="group overflow-hidden rounded-xl bg-surface-container-lowest shadow-card transition hover:-translate-y-1 hover:shadow-lg">
      <img className="h-36 w-full object-cover" src="/live-party/village-adventure.webp" alt="" />
      <div className="p-5">
        <h3 className="font-title-md text-title-md text-on-surface">{name}</h3>
        <p className="font-body-md text-body-md text-on-surface-variant">
          {en ? 'Roll the dice and answer word and grammar questions together. 1–4 teams on one screen.' : '주사위를 굴리고 다 같이 단어·문법 퀴즈를 풀어요. 한 화면에서 1~4팀이 참여해요.'}
        </p>
      </div>
    </Link>
    {!sample && favorites.enabled && <GameFavoriteButton name={name} selected={favorites.ids.has(villageId)} onToggle={()=>favorites.toggle(villageId)}/>}
  </div>;
}

export default function GamesPage() {
  const { hasFullAccess, profile } = useAuth();
  const { key } = useLocation();
  return hasFullAccess ? <FullGameCatalogue key={key} /> : <FreeGameCatalogue key={key + ':' + profile?.id + ':' + (profile?.free_game_choices ?? []).join(',')} />;
}

function useCatalogueSource() {
  const { session, academy, isStaff } = useAuth();
  const { i18n } = useTranslation();
  const location = useLocation();
  const key = historyKey(session?.user.id, academy?.id);
  return useMemo(() => {
    const linked = ownedQuickSource(location.state?.quickSource, session?.user.id, academy?.id);
    if (!isStaff || !key || selectedMaterial(key)!=='temporary' || (linked && linked.id!=='temporary')) return linked;
    const cards = lastWords(key);
    return cards.length ? {id:'temporary',name:i18n.language.startsWith('en')?'My words':'내 단어',
      kind:'word' as const,ownerId:session?.user.id,academyId:academy?.id,cards} : linked;
  },[location, key, session?.user.id, academy?.id, isStaff, i18n.language]);
}

function CatalogueSource({source}:{source:QuickActivitySource}) {
  const navigate = useNavigate();
  const en = useTranslation().i18n.language.startsWith('en');
  return <div className="flex flex-wrap items-center gap-3">
    <strong>{source.name} · {source.cards.length}</strong>
    <button className="min-h-11 text-primary" onClick={() => {
      if(source.id==='temporary') selectMaterial(historyKey(source.ownerId,source.academyId),'sample');
      navigate('/games',{replace:true});
    }}>{en ? 'Clear list' : '단어장 선택 해제'} ×</button>
  </div>;
}

function FreeGameCatalogue() {
  const source = useCatalogueSource();
  const { profile, isStaff, refresh } = useAuth();
  const { t } = useTranslation();
  const { run } = useToast();
  const { query, setQuery, activeCategory, setActiveCategory, showAll, allSelected } = useBrowseState();
  const pool = isStaff ? discoveryGames.filter(g => matchesGroup(g, activeCategory) && filterGame(g, query, t(g.nameKey), t(g.descKey))) : GAME_CATALOG;
  const saved = profile?.free_game_choices ?? [];
  const [slots, setSlots] = useState<(GameType | '')[]>([saved[0] ?? '', saved[1] ?? '', saved[2] ?? '']);
  const [saving, setSaving] = useState(false);
  const choices = slots.filter((type): type is GameType => type !== '');
  const changed = choices.join(',') !== saved.join(',');
  async function save() {
    if (!changed || saving || !profile || !isStaff) return;
    setSaving(true);
    await run(async () => {
      try { await saveFreeGameChoices(saved, choices); } finally { await refresh(); }
    }, t('freeGames.saved'));
    setSaving(false);
  }
  return <section className={isStaff ? 'hub-catalog space-y-5' : 'space-y-5'}>
    {isStaff && <>
      <div className="hub-tools"><h2>{t('nav.gameCenter')}</h2><SearchGames query={query} setQuery={setQuery} /></div>
      <div className="hub-chips">
        {(['all', ...categories.filter(c => c !== 'phonics')] as Category[]).map(c => <button key={c}
          aria-pressed={c === 'all' ? allSelected : activeCategory === c} onClick={() => c === 'all' ? showAll() : setActiveCategory(c)}>
          {t(c === 'all' ? 'gameCategory.all' : c === 'team' || c === 'single' ? 'gameMeta.play_' + c : 'gameBrowse.' + c)}
        </button>)}
      </div>
    </>}
    {source && <CatalogueSource source={source}/>}
    <h2 className="text-2xl font-bold">{t('freeGames.custom')}</h2>
    <p>{t('freeGames.help')}</p>
    {isStaff && <form className="flex flex-wrap items-end gap-3" onSubmit={event => { event.preventDefault(); void save(); }}>
      {slots.map((current, index) => <label key={index} className="grid gap-1 font-semibold">{t('freeGames.choose')} {index + 1}
        <select className="rounded-lg border p-2" value={current} disabled={saving} onChange={event => setSlots(slots.map((value, n) => n === index ? event.target.value as GameType | '' : value))}>
          <option value="">{t('freeGames.empty')}</option>
          {GAME_CATALOG.filter(game => canChooseFreeGame(game.type)).map(game => <option key={game.type} value={game.type}
            disabled={slots.includes(game.type) && current !== game.type}>{t(game.nameKey)}</option>)}
        </select>
      </label>)}
      <button type="submit" disabled={!changed || saving} className="textbook-button disabled:opacity-50">{t('settings.save')}</button>
    </form>}
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {pool.filter(game => isFreeTierGame(game.type, saved)).map(game => <GameCard key={game.type} g={game} source={source} locked={false} />)}
    </div>
    <h2 className="text-2xl font-bold">{t('freeGames.sample')}</h2>
    <p>{t('freeGames.sampleHint')}</p>
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {isStaff && !query && activeCategory === 'all' && <VillageCard sample />}
      {pool.filter(game => !isFreeTierGame(game.type, saved)).map(game => <GameCard key={game.type} g={game} locked={false} sample />)}
    </div>
  </section>;
}

function FullGameCatalogue() {
  const { t, i18n } = useTranslation();

  const { academy, isStaff, session, hasFullAccess } = useAuth();
  const { query, setQuery, activeCategory, setActiveCategory, viewMode, setViewMode, showAll, allSelected } = useBrowseState();
  const source = useCatalogueSource();
  const recent = useMemo(() => recentGames(historyKey(session?.user.id, academy?.id)), [session?.user.id, academy?.id]);
  const favorites = useGameFavorites();
  const [libraryError, setLibraryError] = useState(false);
  const [retry, setRetry] = useState(0);

  const { classes, selectedId: staffClassId, select: selectClass, reorder: reorderClasses } = useClasses(academy?.id);
  const [studentClassId, setStudentClassId] = useState<string | null>(null);

  useEffect(() => {
    if (isStaff || !session?.user.id) return;
    fetchMyStudentRow(session.user.id)
      .then((s) => setStudentClassId(s?.class_id ?? null))
      .catch(() => setStudentClassId(null));
  }, [isStaff, session?.user.id]);

  const classId = isStaff ? staffClassId : studentClassId;

  const [libraryTypes, setLibraryTypes] = useState<string[] | null>(null);

  useEffect(() => {
    let active = true;
    setLibraryTypes(null);
    setLibraryError(false);
    if (!academy?.id) { setLibraryTypes([]); return; }
    fetchClassLibraryTypes(academy.id, classId || '')
      .then((types) => { if (active) setLibraryTypes(types); })
      .catch(() => { if (active) setLibraryError(true); });
    return () => { active = false; };
  }, [academy?.id, classId, retry]);

  const libraryLoaded = libraryTypes !== null;
  const showLibrary = !isStaff || viewMode === 'library';
  const librarySet = new Set(libraryTypes ?? []);

  const search = query.trim().toLocaleLowerCase();
  const en = i18n.resolvedLanguage?.startsWith('en') ?? false;
  const favoritesOnly = viewMode === 'favorites';
  const recentOnly = isStaff && viewMode === 'recent';
  const generalPool = (recentOnly ? recent.flatMap(id => GAME_CATALOG.find(g => g.type === id) ?? []) : isStaff ? discoveryGames : GAME_CATALOG).filter(g => (!showLibrary || librarySet.has(g.type)) && (!favoritesOnly || favorites.ids.has(g.type)));
  const phonicsPool = recentOnly ? [] : phonicsCards.filter(({game}) => !favoritesOnly || favorites.ids.has(`phonics:${game.id}`));
  const games = generalPool.filter((g) =>
    matchesGroup(g, activeCategory) &&
    filterGame(g, search, t(g.nameKey), t(g.descKey)));
  const phonics = !showLibrary && (activeCategory === 'all' || activeCategory === 'phonics')
    ? phonicsPool.filter(({game}) => `${game.ko} ${game.en} ${game.goal.join(' ')}`.toLocaleLowerCase().includes(search))
    : [];
  // This shared-screen board uses its own lesson setup, like the standalone phonics cards.
  const villageAvailable = !recentOnly && !showLibrary && (!favoritesOnly || favorites.ids.has(villageId));
  const villageGroup = (category: Category) =>
    villageAvailable && (category === 'all' || category === 'word' || category === 'grammar');
  const showVillage = villageGroup(activeCategory) &&
    '영어마을대작전기본일반단어문법퀴즈주사위보드게임englishvillagepartyclassic'.includes(search.replace(/\s+/g, ''));
  const categoryCount = (category: Category) => category === 'phonics'
    ? showLibrary ? 0 : phonicsPool.length
    : generalPool.filter(game => matchesGroup(game, category)).length + Number(villageGroup(category));

  const libraryEmpty = showLibrary && libraryLoaded && (libraryTypes?.length ?? 0) === 0;

  return (
    <div className={isStaff ? 'teacher-games-catalog hub-catalog space-y-4' : 'teacher-games-catalog space-y-6'}>
      <div className="hub-tools">
        <h2>{t('nav.gameCenter')}</h2>
        <SearchGames query={query} setQuery={setQuery} />
        <GameCreateButton />

        {isStaff && (
          <div className="flex bg-surface-container-low rounded-lg p-1">
            <button
              type="button"
              onClick={() => { setViewMode('library'); setActiveCategory('all'); }}
              aria-pressed={viewMode === 'library'}
              className={`px-3 py-1.5 rounded-md font-label-md text-label-md transition-all ${
                viewMode === 'library' ? 'bg-surface-container-lowest text-primary shadow-sm' : 'text-on-surface-variant'
              }`}
            >
              {t('gamesList.libraryTab')}
            </button>
            <button
              type="button"
              onClick={showAll}
              className={`px-3 py-1.5 rounded-md font-label-md text-label-md transition-all ${
                viewMode === 'all' ? 'bg-surface-container-lowest text-primary shadow-sm' : 'text-on-surface-variant'
              }`}
            >
              {t('gamesList.allTab')}
            </button>
          </div>
        )}
      </div>

      {isStaff && showLibrary && (
        <ClassChipRow classes={classes} selectedId={staffClassId} onSelect={selectClass} onReorder={reorderClasses} />
      )}

      {source && <CatalogueSource source={source}/> }

      {showLibrary && libraryError ? (
        <div role="alert" className="rounded-xl bg-error-container p-6 text-on-error-container">
          <p>{t('classroomUx.libraryFailed')}</p>
          <button type="button" onClick={() => setRetry((value) => value + 1)} className="mt-3 min-h-11 rounded-lg bg-surface-container-lowest px-4">{t('classroomUx.reload')}</button>
        </div>
      ) : showLibrary && !classId && !isStaff ? (
        <p className="rounded-xl bg-surface-container-lowest p-6">{t('classroomUx.noClass')}</p>
      ) : showLibrary && !libraryLoaded ? (
        <p role="status" className="py-16 text-center text-on-surface-variant">{t('common.loading')}</p>
      ) : libraryEmpty ? (
        <div className="text-center py-16 bg-surface-container-lowest rounded-xl shadow-card">
          <div className="text-5xl mb-3">📚</div>
          <div className="font-body-md text-body-md text-on-surface-variant mb-4">{t('gamesList.libraryEmpty')}</div>
          {isStaff && (
            <button
              type="button"
              onClick={showAll}
              className="px-5 py-2.5 rounded-full bg-primary text-on-primary font-label-md text-label-md hover:bg-primary-container transition-colors"
            >
              {t('gamesList.libraryEmptyCta')}
            </button>
          )}
        </div>
      ) : (
        <>
          <div className={isStaff ? "hub-chips" : "flex flex-wrap gap-2"} role="group" aria-label={t('gameBrowse.categories')}>
            {isStaff && <button aria-pressed={recentOnly} onClick={() => { setViewMode(recentOnly ? 'all' : 'recent'); setActiveCategory('all'); }}>{en ? 'Recently played' : '최근 게임'}</button>}
            {favorites.enabled && <button type="button" aria-pressed={favoritesOnly}
              className="min-h-11 rounded-full border border-outline-variant/60 bg-white px-4 font-semibold text-deep-navy aria-pressed:border-warm-yellow aria-pressed:bg-warm-yellow"
              onClick={() => {setViewMode(favoritesOnly?'all':'favorites');setActiveCategory('all');}}>
              {en?'★ Favorites':'★ 즐겨찾기'} {favorites.ids.size}
            </button>}
            <button
              type="button"
              onClick={showAll}
              aria-pressed={allSelected}
              className={`px-4 min-h-11 rounded-full font-label-md text-label-md transition-all ${
                allSelected
                  ? 'bg-warm-yellow text-deep-navy shadow-sm'
                  : 'bg-surface-container-lowest text-on-surface-variant border border-outline-variant/40 hover:bg-surface-container-low'
              }`}
            >
              {t('gameCategory.all')}
            </button>
            {(isStaff ? categories : GAME_BROWSE_GROUPS).filter(cat => !showLibrary || categoryCount(cat) > 0).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                aria-pressed={activeCategory === cat}
                className={`px-4 min-h-11 rounded-full font-label-md text-label-md transition-all ${
                  activeCategory === cat
                    ? 'bg-warm-yellow text-deep-navy shadow-sm'
                    : 'bg-surface-container-lowest text-on-surface-variant border border-outline-variant/40 hover:bg-surface-container-low'
                }`}
              >
                {cat === 'team' ? (en ? 'Team play' : '팀 대결') : cat === 'single' ? (en ? 'Solo' : '혼자 연습') : t('gameBrowse.' + cat)} <small>{categoryCount(cat)}</small>
              </button>
            ))}
          </div>

          {!showVillage && games.length === 0 && phonics.length === 0 && <div className="rounded-xl bg-surface-container-lowest p-8 text-center">
            <p>{favoritesOnly && favorites.ids.size===0 ? (en?'Tap a star on a game card to find it here.':'게임 카드의 별을 누르면 여기에 모아 볼 수 있어요.') : t('classroomUx.noGames')}</p>
            <button type="button" onClick={showAll} className="mt-3 min-h-11 rounded-lg px-4 text-primary underline">{t('classroomUx.clearFilters')}</button>
          </div>}
          {(showVillage || games.length > 0 || phonics.length > 0) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {games.map((g) => (
                <div key={g.type} className="relative grid">
                  <GameCard g={g} source={source} locked={isStaff && !hasFullAccess && !isFreeTierGame(g.type)} />
                  {favorites.enabled&&<GameFavoriteButton name={t(g.nameKey)} selected={favorites.ids.has(g.type)} onToggle={()=>favorites.toggle(g.type)}/>}
                </div>
              ))}
              {showVillage && <VillageCard />}
              {phonics.map(({game, unit}) => (
                <div key={game.id} className="relative grid"><Link to={`/phonics-games/${game.id}${unit ? `?unit=${encodeURIComponent(unit.id)}` : ''}`} state={{phonicsQuickPlay:true}} className="group overflow-hidden rounded-xl bg-surface-container-lowest shadow-card transition hover:-translate-y-1 hover:shadow-lg">
                  <img className="h-36 w-full object-cover" loading="lazy" src={worldBackground(gameVisual(game).world)} alt="" />
                  <div className="p-5">
                    <h3 className="font-title-md text-title-md text-on-surface">{gameName(game, en)}</h3>
                    <p className="font-body-md text-body-md text-on-surface-variant">{game.goal[en ? 1 : 0]}</p>
                  </div>
                </Link>{favorites.enabled&&<GameFavoriteButton name={gameName(game,en)} selected={favorites.ids.has(`phonics:${game.id}`)} onToggle={()=>favorites.toggle(`phonics:${game.id}`)}/>}</div>
              ))}
            </div>
          )}
        </>
      )}
      {isStaff && <GameCatalogNav current="/games" />}
    </div>
  );
}

const starters = new Map<GameType, QuickActivitySource>();
for (const kind of ['word', 'sentence'] as const) {
  const source = { kind, id: 'sample', name: '', cards: kind === 'word' ? starterCards : sampleActivityCards(kind) };
  for (const game of relatedGames(source, undefined, true)) starters.set(game.type, source);
}

function GameCard({ g, locked, source, sample = false }: { source?: QuickActivitySource; g: GameCatalogEntry; locked: boolean; sample?: boolean }) {
  const { t, i18n } = useTranslation();
  const { session, academy, isStaff } = useAuth();
  const compatible = !source || !!prepareClassroomGame(g.type, source.cards, source.kind);
  const meta = GAME_META[g.type];
  const starter = useMemo(() => {
    if (!isStaff || sample || source || locked || !session || !academy || !starters.has(g.type)) return;
    const draft = readActivityDraft(draftId(session.user.id, academy.id, g.type));
    if (!draft || (draft.config.classroomSource?.id === 'sample' && !draft.config.editingTemplateId && !draft.config.setupKind)) return starters.get(g.type);
  }, [g.type, isStaff, sample, source, locked, session, academy]);
  const launch = source || (starter && { ...starter, ownerId: session?.user.id, academyId: academy?.id, name: t('quick.sampleTitle') });
  return (
    <Link
      to={locked ? '/settings/billing' : g.path}
      state={launch && compatible && !locked ? { gameHub: true, quickSource: launch, guideLaunch: {
        kind: launch.kind, cards: launch.cards, ownerId: launch.ownerId, academyId: launch.academyId,
      } } : isStaff && !sample && !locked ? { gameHub: true } : undefined}
      aria-disabled={!compatible}
      onClick={e => { if (!compatible) e.preventDefault(); }}
      tabIndex={compatible ? 0 : -1}
      className="hub-game group relative bg-surface-container-lowest rounded-xl shadow-card overflow-hidden hover:-translate-y-1 hover:shadow-lg transition-all"
    >
      <div className="relative h-36 overflow-hidden">
        {g.cover ? (
          <img
            src={g.cover}
            alt=""
            className={`w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 ${locked ? 'grayscale opacity-60' : ''}`}
          />
        ) : (
          <div
            className={`w-full h-full bg-gradient-to-br from-primary-container to-secondary-container flex items-center justify-center group-hover:scale-105 transition-transform duration-300 ${locked ? 'grayscale opacity-60' : ''}`}
          >
            <span className="material-symbols-outlined text-6xl text-on-primary-container opacity-80">{g.icon}</span>
          </div>
        )}
        <div className="hub-icon absolute top-3 left-3 w-10 h-10 rounded-full bg-surface-container-lowest/90 backdrop-blur-sm flex items-center justify-center text-primary shadow-sm">
          <span className="material-symbols-outlined">{g.icon}</span>
        </div>
        {locked && (
          <div className="absolute top-3 right-16 w-7 h-7 rounded-full bg-inverse-surface/70 backdrop-blur-sm flex items-center justify-center">
            <span className="material-symbols-outlined text-[16px] text-inverse-on-surface">lock</span>
          </div>
        )}
      </div>
      <div className="p-5">
        {!compatible && <p className="mb-2 text-sm text-error">{t(classroomGameRequirement(g.type, source?.kind).key, { count: classroomGameRequirement(g.type, source?.kind).count })}</p>}
        <div className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-1">
          <h3 className="min-w-0 font-title-md text-title-md text-on-surface">{t(g.nameKey)}</h3>
          {locked && (
            <span className="shrink-0 whitespace-nowrap rounded-full bg-tertiary-container px-2 py-0.5 font-caption text-caption text-on-tertiary-container">
              {t('gamesList.lockedBadge')}
            </span>
          )}
        </div>
        <p className="font-body-md text-body-md text-on-surface-variant">{(isStaff && !i18n.resolvedLanguage?.startsWith('en') && captions[g.type]) || t(g.descKey)}</p>
        {(['team', 'warmup', 'wrapup'] as const).some(moment => moment === g.moment) &&
          <span className="mt-2 inline-block rounded-full bg-surface-container px-2 py-0.5 text-sm text-on-surface-variant">{t(`gameMoment.${g.moment}`)}</span>}
        {meta && (
          <div className="mt-3 flex flex-wrap gap-1.5 font-caption text-caption">
            <span className="rounded-full bg-surface-container px-2 py-0.5 text-on-surface-variant">{t('gameMeta.minutes', { n: meta.minutes })}</span>
            <span className="rounded-full bg-surface-container px-2 py-0.5 text-on-surface-variant">{t(`gameMeta.play_${meta.play}`)}</span>
            {meta.paper && <span className="rounded-full bg-tertiary-container/60 px-2 py-0.5 text-on-tertiary-container">{t('gameMeta.paper')}</span>}
            {meta.phone && <span className="rounded-full bg-tertiary-container/60 px-2 py-0.5 text-on-tertiary-container">{t('gameMeta.phone')}</span>}
          </div>
        )}
      </div>
    </Link>
  );
}
