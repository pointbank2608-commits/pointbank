import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import EditOnly from '../components/EditOnly';
import ClassChipRow from '../components/ClassChipRow';
import LightningLuck, { LIGHTNING_DEFAULTS } from '../components/LightningLuck';
import { type CharKind } from '../components/LightningChars';
import GameInfoPanel from '../components/GameInfoPanel';
import GameThemeFrame from '../components/GameThemeFrame';
import { useAuth } from '../context/AuthContext';
import { ABSENT_EVENT, loadAbsent } from '../lib/absent';
import { updateGameTemplate } from '../lib/api';
import { isShowOrderOn, loadTeamOrder, TEAM_ORDER_EVENT } from '../lib/teamOrder';
import { useGameTemplates } from '../lib/useGameTemplates';
import type { GameItem, UndoHandle } from '../lib/types';

function uid(): string {
  return crypto.randomUUID();
}

function defaultItems(): GameItem[] {
  return ['I like to read books.', 'She is playing the piano.', 'We go to school by bus.'].map((label) => ({ id: uid(), label }));
}


export default function LightningLuckPage() {
  const { t } = useTranslation();
  const { session, isStaff: isTeacher } = useAuth();
  const g = useGameTemplates({
    gameType: 'lightning',
    defaultItems,
    defaultConfig: () => ({ lightningPlayers: LIGHTNING_DEFAULTS.players, lightningMin: LIGHTNING_DEFAULTS.min, lightningMax: LIGHTNING_DEFAULTS.max }),
    // 단어장과 문장 목록을 둘 다 불러온다 — 문법 수업은 문장으로 쓴다
    listKind: 'all',
  });
  const {
    isStaff,
    classes,
    staffClassId,
    selectClass,
    reorderClasses,
    studentClassName,
    classId,
    roster,
    templates,
    setTemplates,
    selected,
    selectedId,
    setSelectedId,
    loading,
    showCreateForm,
    setShowCreateForm,
    submitting,
    newName,
    setNewName,
    newScope,
    setNewScope,
    handleCreate,
    handleDeleteTemplate,
    scopeLabel,
    reload,
  } = g;

  const [roundKey, setRoundKey] = useState(0);
  const [rosterRevision, setRosterRevision] = useState(0);
  useEffect(() => {
    const refresh = () => setRosterRevision(revision => revision + 1);
    window.addEventListener(ABSENT_EVENT, refresh);
    window.addEventListener(TEAM_ORDER_EVENT, refresh);
    return () => {
      window.removeEventListener(ABSENT_EVENT, refresh);
      window.removeEventListener(TEAM_ORDER_EVENT, refresh);
    };
  }, []);
  const turnScope = `${session?.user.id}:${g.academy?.id}`;
  const participants = useMemo(() => {
    void rosterRevision;
    if (!isShowOrderOn()) return null;
    if (!isTeacher || !classId || !roster.length) return undefined;
    const absent = new Set(loadAbsent(classId));
    const present = roster.filter(student => !absent.has(student.id));
    const order = loadTeamOrder(present, turnScope);
    if (order.mode === 'individual') {
      const byId = new Map(present.map(student => [student.id, student]));
      return { entries: order.order.flatMap(id => byId.get(id) ?? []), teams: false };
    }
    const occupied = new Set(present.map(student => order.teamOf[student.id]));
    const entries = order.order.flatMap(id => {
      const index = Number(id.slice('team-'.length));
      return occupied.has(index) ? [{ id, label: order.teamNames?.[id] || t('teamOrder.teamLabel', { n: index + 1 }) }] : [];
    });
    return { entries, teams: true };
  }, [classId, isTeacher, roster, turnScope, rosterRevision, t]);
  const participantKey = JSON.stringify([classId, participants === null ? 'none' : participants?.teams ? 'team' : 'solo', participants?.entries.map(row => row.id)]);
  const demoItems = useMemo(defaultItems, []);
  const gameRef = useRef<UndoHandle>(null);
  const players = selected?.config.lightningPlayers ?? LIGHTNING_DEFAULTS.players;
  const minSec = selected?.config.lightningMin ?? LIGHTNING_DEFAULTS.min;
  const maxSec = selected?.config.lightningMax ?? LIGHTNING_DEFAULTS.max;
  const char = (selected?.config.lightningChar ?? 'sheep') as CharKind;

  /** 문장 목록의 문장(+해석)을 "영어 | 해석" 한 줄로 담는다 */

  async function commitConfig(patch: { lightningPlayers?: number; lightningMin?: number; lightningMax?: number; lightningChar?: string }) {
    if (!selected) return;
    const clean = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined));
    const nextConfig = { ...selected.config, ...clean };
    setTemplates((prev) => prev.map((tpl) => (tpl.id === selected.id ? { ...tpl, config: nextConfig } : tpl)));
    try {
      await updateGameTemplate(selected.id, { config: nextConfig });
    } catch {
      await reload();
    }
  }

  if (g.noClasses) {
    return (
      <div className="text-center py-16 font-body-md text-on-surface-variant">
        {t('gameAdmin.noClasses')}
      </div>
    );
  }
  if (!isStaff && !classId) {
    return <div className="text-center py-16 font-body-md text-on-surface-variant">{t('common.loading')}</div>;
  }

  const classPicker = isStaff ? (
    <ClassChipRow classes={classes} selectedId={staffClassId} onSelect={selectClass} onReorder={reorderClasses} />
  ) : (
    <h2 className="font-title-md text-title-md text-on-surface">
      {t('gameLightning.studentClassTitle', { className: studentClassName })}
    </h2>
  );

  const templateRow = (
    <div className="flex flex-wrap gap-2">
      {templates.map((tpl) => (
        <div
          key={tpl.id}
          className={`flex items-center rounded-full overflow-hidden ${
            tpl.id === selectedId
              ? 'bg-primary text-on-primary'
              : 'bg-surface-container-lowest text-on-surface-variant border border-outline-variant/40'
          }`}
        >
          <button
            onClick={() => setSelectedId(tpl.id)}
            className="pl-4 pr-2 py-2 font-label-md text-label-md flex items-center gap-1.5"
          >
            {tpl.name}
            <span className="font-caption text-caption opacity-70">{scopeLabel(tpl)}</span>
          </button>
          {isStaff && (
            <button
              type="button"
              title={t('gameAdmin.delete')}
              onClick={() => void handleDeleteTemplate(tpl.id)}
              className="pr-3 pl-1 py-2 opacity-70 hover:opacity-100"
            >
              ✕
            </button>
          )}
        </div>
      ))}
      {isStaff && (
        <button
          onClick={() => setShowCreateForm((v) => !v)}
          className="px-6 py-3 rounded-full font-label-md text-label-md bg-primary text-on-primary hover:bg-primary-container shadow-sm transition-colors"
        >
          {t('gameLightning.newButton')}
        </button>
      )}
    </div>
  );

  const createForm = isStaff && showCreateForm && (
    <div className="bg-surface-container-lowest rounded-xl p-5 shadow-card space-y-4">
      <div className="flex items-start gap-2 rounded-lg bg-tertiary-container/40 px-3 py-2.5 font-caption text-caption text-on-surface">
        <span aria-hidden="true">💬</span>
        <span>{t('gameAdmin.createHelp')}</span>
      </div>
      <div>
        <label htmlFor="hmname" className="font-label-md text-label-md text-on-surface-variant block mb-1.5">
          {t('gameAdmin.nameFieldLabel')}
        </label>
        <input
          id="hmname"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder={t('gameLightning.namePlaceholder')}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void handleCreate();
          }}
          className="w-full bg-surface-container-low border border-outline-variant rounded-lg px-4 py-2.5 font-body-md text-body-md text-on-surface focus:border-primary focus:ring-1 focus:ring-primary outline-none"
        />
      </div>
      <div>
        <label className="font-label-md text-label-md text-on-surface-variant block mb-1.5">{t('gameAdmin.visibilityLabel')}</label>
        <div className="flex bg-surface-container-low rounded-lg p-1 w-fit">
          <button
            type="button"
            onClick={() => setNewScope('class')}
            className={`px-3 py-1.5 rounded-md font-label-md text-label-md transition-all ${
              newScope === 'class' ? 'bg-surface-container-lowest text-primary shadow-sm' : 'text-on-surface-variant'
            }`}
          >
            {t('gameAdmin.scopeInClassOnly')}
          </button>
          <button
            type="button"
            onClick={() => setNewScope('academy')}
            className={`px-3 py-1.5 rounded-md font-label-md text-label-md transition-all ${
              newScope === 'academy' ? 'bg-surface-container-lowest text-primary shadow-sm' : 'text-on-surface-variant'
            }`}
          >
            {t('gameAdmin.scopeAcademyWide')}
          </button>
        </div>
      </div>
      <div className="flex gap-2">
        <button
          onClick={() => void handleCreate()}
          disabled={submitting}
          className="px-4 py-2 rounded-lg bg-primary text-on-primary font-label-md text-label-md disabled:opacity-60 hover:bg-primary-container transition-colors"
        >
          {submitting ? t('gameAdmin.creating') : t('gameAdmin.create')}
        </button>
        <button
          onClick={() => setShowCreateForm(false)}
          className="px-4 py-2 rounded-lg font-label-md text-label-md text-on-surface-variant hover:bg-surface-container-low transition-colors"
        >
          {t('gameAdmin.cancel')}
        </button>
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <EditOnly>
      <Link
        to="/games"
        className="inline-flex items-center gap-1 font-label-md text-label-md text-on-surface-variant hover:text-primary transition-colors"
      >
        {t('gameAdmin.backToList')}
      </Link>
      </EditOnly>

      <GameInfoPanel
        description={t('gameLightning.infoDescription')}
        steps={t('gameLightning.infoSteps', { returnObjects: true }) as string[]}
        worksheetState={selected ? { lightningItems: selected.items.map((i) => i.label) } : undefined}
      />

      {loading ? (
        <div className="text-center py-16 font-body-md text-on-surface-variant">{t('common.loading')}</div>
      ) : !selected ? (
        <div className="space-y-6">
          <EditOnly>{classPicker}</EditOnly>
          <div>
            <GameThemeFrame gameType="lightning" roster={roster} className="bg-[#fffdf8] rounded-[28px] p-4 md:p-6 shadow-[0_8px_28px_rgba(0,107,93,0.08)]">
              {g.rosterLoading ? t('common.loading') : <LightningLuck key={participantKey} items={demoItems} players={players} participants={participants} minSec={minSec} maxSec={maxSec} />}
            </GameThemeFrame>
            <div className="mt-3 text-center font-body-md text-body-md text-on-surface-variant">
              {isStaff ? t('gameLightning.emptyStaff') : t('gameLightning.emptyStudent')}
            </div>
          </div>
          <EditOnly>{templateRow}</EditOnly>
          {createForm}
        </div>
      ) : (
        <div className="space-y-6">
          {!isStaff && (
            <h2 className="font-headline-lg-mobile md:font-headline-lg text-headline-lg-mobile md:text-headline-lg text-deep-navy">
              {selected.name}
            </h2>
          )}

          <GameThemeFrame gameType="lightning"
            roster={roster}
            onRestart={() => setRoundKey((k) => k + 1)}
            onUndo={() => gameRef.current?.undo()}
            className="bg-[#fffdf8] rounded-[28px] p-4 md:p-6 shadow-[0_8px_28px_rgba(0,107,93,0.08)]"
          >
            {g.rosterLoading ? t('common.loading') : <LightningLuck key={`${roundKey}:${participantKey}`} ref={gameRef} items={selected.items} players={players} participants={participants} minSec={minSec} maxSec={maxSec} char={char} onChar={isStaff ? (c) => void commitConfig({ lightningChar: c }) : undefined} />}
          </GameThemeFrame>

          <div className="space-y-4">
            <EditOnly>{classPicker}</EditOnly>
            <EditOnly>{templateRow}</EditOnly>
            {createForm}

          </div>
        </div>
      )}
    </div>
  );
}
