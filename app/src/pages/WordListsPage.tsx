import { reportTourSuccess } from '../lib/teacherTour';
import { activityName } from '../lib/activityNames';
import { useRecoverableField } from '../lib/useRecoverableField';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import WordListGameLauncher from '../components/WordListGameLauncher';
import WordListAppendDialog, { type WordListAction } from '../components/WordListAppendDialog';
import TextbookLibrary from '../components/TextbookLibrary';
import AiMaterialsDialog, { type SavedAiMaterials } from '../components/AiMaterialsDialog';
import MyGrammarLibrary from '../components/MyGrammarLibrary';
import SentenceListEditor from '../components/SentenceListEditor';
import { isFreeTierGame, GAME_CATALOG } from '../lib/gameCatalog';
import { prepareClassroomGame } from '../lib/gameWorkspace';
import { wordListToCards } from '../lib/gameFromWords';
import type { GameType } from '../lib/types';
import ClassChipRow from '../components/ClassChipRow';
import FlashcardStudy from '../components/FlashcardStudy';
import LyricsWordPicker from '../components/LyricsWordPicker';
import MaterialsLaunchButtons from '../components/MaterialsLaunchButtons';
import { useAcademyAi } from '../lib/useAcademyAi';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  createWordList,
  deleteWordList,
  fetchAllWordLists,
  setWordListGroup,
  renameWordListGroup,
  ungroupWordLists,
  wordListKindOf,
  fetchDeletedWordLists,
  fetchPhonicsBank,
  fetchWordBank,
  fetchWordLists,
  renameWordList,
  restoreDeletedWordList,
  updateWordListItems,
  removeWordListItems,
  type ContentRevision,
} from '../lib/api';
import WordListHistoryModal from '../components/WordListHistoryModal';
import WordMemoryAssignModal from '../components/wordMemory/WordMemoryAssignModal';
import { useFeature } from '../lib/features';
import { useClasses } from '../lib/useClasses';
import type { PhonicsBankEntry, WordBankEntry, WordList, WordListItem } from '../lib/types';
import { entryInCategory, PHONICS_STEPS, WORD_BANK_CATEGORIES } from '../lib/wordBankCategories';

function uid(): string {
  return crypto.randomUUID();
}

/** 사전(word_bank) 항목이든 파닉스(phonics_bank) 항목이든 단어장에 담을 땐 같은 모양으로.
 * 파닉스는 category 가 없으니 소리 규칙(rule, 예: "ai")을 대신 넣어준다 — 그룹정렬 자동
 * 그룹화에도 그대로 쓸 수 있어 덤으로 유용하다. */
function toWordListDraft(entry: WordBankEntry | PhonicsBankEntry): Omit<WordListItem, 'id'> {
  if ('rule' in entry) {
    return { word: entry.word, meaning: entry.meaning ?? '', image_url: entry.image_url, category: entry.rule, partOfSpeech: null, patternMarked: entry.pattern_marked };
  }
  return { word: entry.word, meaning: entry.meaning, image_url: entry.image_url, category: entry.category, partOfSpeech: entry.part_of_speech };
}

type CategoryTarget = { key: string; label: string; entries: (WordBankEntry | PhonicsBankEntry)[] };

/** 카테고리(사전 카테고리 또는 파닉스 단계)를 고르면 뜨는 모달. 카카오톡 사진 첨부처럼 각
 * 항목 이미지 위에 체크 동그라미를 얹어 여러 개를 골라 "추가하기"로 한 번에 담거나,
 * "전체 넣기"로 그 카테고리 전부를 바로 담을 수 있다. */
function CategoryPickerModal({
  target,
  existingKeys,
  onAddMany,
  onClose,
}: {
  target: CategoryTarget;
  existingKeys: Set<string>;
  onAddMany: (entries: (WordBankEntry | PhonicsBankEntry)[]) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [checked, setChecked] = useState<Set<string>>(new Set());

  function keyOf(entry: WordBankEntry | PhonicsBankEntry): string {
    const draft = toWordListDraft(entry);
    return `${draft.word}::${draft.meaning}`;
  }

  function toggle(entry: WordBankEntry | PhonicsBankEntry) {
    if (existingKeys.has(keyOf(entry))) return;
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(entry.id)) next.delete(entry.id);
      else next.add(entry.id);
      return next;
    });
  }

  function handleAddAll() {
    onAddMany(target.entries.filter((e) => !existingKeys.has(keyOf(e))));
    onClose();
  }

  function handleAddChecked() {
    const picked = target.entries.filter((e) => checked.has(e.id));
    if (picked.length === 0) return;
    onAddMany(picked);
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-inverse-surface/60 p-4" onClick={onClose}>
      <div
        className="flex max-h-[85vh] w-full max-w-[640px] flex-col overflow-hidden rounded-2xl bg-surface-container-lowest shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-surface-container px-5 py-4">
          <div>
            <h3 className="font-title-md text-title-md text-deep-navy">{target.label}</h3>
            <p className="font-caption text-caption text-on-surface-variant">
              {t('wordLists.categoryModalCount', { count: target.entries.length })}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container-low"
            aria-label={t('common.cancel')}
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 border-b border-surface-container px-5 py-3">
          <span className="font-caption text-caption text-on-surface-variant">
            {t('wordLists.categoryModalSelected', { count: checked.size })}
          </span>
          <button
            type="button"
            onClick={handleAddAll}
            className="flex items-center gap-1.5 rounded-full bg-secondary-container px-4 py-1.5 font-label-md text-label-md text-on-secondary-container transition-colors hover:opacity-90"
          >
            <span className="material-symbols-outlined text-base">playlist_add</span>
            {t('wordLists.addAllButton')}
          </button>
        </div>

        <div className="grid grid-cols-3 gap-3 overflow-y-auto p-5 sm:grid-cols-4">
          {target.entries.map((entry) => {
            const already = existingKeys.has(keyOf(entry));
            const isChecked = checked.has(entry.id);
            return (
              <button
                key={entry.id}
                type="button"
                disabled={already}
                onClick={() => toggle(entry)}
                className={`flex flex-col items-center gap-1 rounded-lg p-1.5 text-center transition-colors ${
                  already ? 'cursor-not-allowed opacity-40' : 'hover:bg-surface-container'
                }`}
              >
                <span className="relative block h-16 w-16">
                  {entry.image_url ? (
                    <img src={entry.image_url} alt="" className="h-16 w-16 rounded-lg object-cover" />
                  ) : (
                    <span className="flex h-16 w-16 items-center justify-center rounded-lg bg-surface-container-low text-2xl">
                      🔤
                    </span>
                  )}
                  <span
                    className={`absolute -top-1.5 -right-1.5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-surface-container-lowest ${
                      isChecked ? 'bg-secondary' : already ? 'bg-on-surface-variant/50' : 'bg-inverse-surface/50'
                    }`}
                  >
                    {(isChecked || already) && (
                      <span className="material-symbols-outlined text-[16px] text-on-secondary">check</span>
                    )}
                  </span>
                </span>
                <span className="font-caption text-caption text-on-surface truncate w-full">{entry.word}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-surface-container px-5 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-4 py-2 font-label-md text-label-md text-on-surface-variant hover:bg-surface-container-low"
          >
            {t('common.cancel')}
          </button>
          <button
            type="button"
            disabled={checked.size === 0}
            onClick={handleAddChecked}
            className="rounded-lg bg-primary px-4 py-2 font-label-md text-label-md text-on-primary transition-colors hover:bg-primary-container disabled:cursor-not-allowed disabled:opacity-40"
          >
            {t('wordLists.categoryModalAddChecked', { count: checked.size })}
          </button>
        </div>
      </div>
    </div>
  );
}

export function WordListEditor({ list, onChange, onTransfer, maxWords, saveItems = updateWordListItems }: {
  list: WordList; onChange: (items: WordListItem[]) => void;
  maxWords?: number;
  onTransfer?: (action: WordListAction, items: WordListItem[]) => void;
  saveItems?: (id: string, items: WordListItem[]) => Promise<void>;
}) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const savingRef = useRef(false);
  const [saving, setSaving] = useState(false);
  const [failedSave, setFailedSave] = useState<{ retry: () => void } | null>(null);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const selected = list.items.filter(item => checked.has(item.id));
  const [tab, setTab] = useState<'manual' | 'dictionary' | 'category' | 'lyrics'>('manual');
  const [word, setWord] = useRecoverableField(`word-list:${list.id}:word`);
  const [meaning, setMeaning] = useRecoverableField(`word-list:${list.id}:meaning`);
  const [query, setQuery] = useState('');
  const [dictionary, setDictionary] = useState<WordBankEntry[] | null>(null);
  const [phonics, setPhonics] = useState<PhonicsBankEntry[] | null>(null);
  const [activeCategory, setActiveCategory] = useState<CategoryTarget | null>(null);

  useEffect(() => {
    if (tab === 'dictionary') {
      if (dictionary === null) fetchWordBank().then(setDictionary).catch(() => setDictionary([]));
      if (phonics === null) fetchPhonicsBank().then(setPhonics).catch(() => setPhonics([]));
    }
    if (tab === 'category') {
      if (dictionary === null) fetchWordBank().then(setDictionary).catch(() => setDictionary([]));
      if (phonics === null) fetchPhonicsBank().then(setPhonics).catch(() => setPhonics([]));
    }
    if (tab === 'lyrics' && dictionary === null) {
      fetchWordBank().then(setDictionary).catch(() => setDictionary([]));
    }
  }, [tab, dictionary, phonics]);

  async function runSave(write: () => Promise<WordListItem[]>, onSuccess?: () => void) {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setFailedSave(null);
    try {
      onChange(await write());
      onSuccess?.();
      notify(t('wordLists.savedToast'));
    } catch {
      setFailedSave({ retry: () => void runSave(write, onSuccess) });
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  function persist(next: WordListItem[], onSuccess?: () => void) {
    if (maxWords !== undefined && next.length > maxWords) { notify(t('trial.changeLists'), 'error'); return; }
    return runSave(async () => {
      await saveItems(list.id, next);
      return next;
    }, onSuccess);
  }

  function addManual() {
    if (!word.trim() || !meaning.trim() || savingRef.current) return;
    void persist([...list.items, { id: uid(), word: word.trim(), meaning: meaning.trim(), image_url: null, category: null }], () => {
      setWord('');
      setMeaning('');
      reportTourSuccess('wordSaved');
    });
  }

  function addFromDictionary(entry: WordBankEntry | PhonicsBankEntry) {
    const draft = toWordListDraft(entry);
    if (list.items.some((i) => i.word === draft.word && i.meaning === draft.meaning)) return;
    void persist([...list.items, { id: uid(), ...draft }]);
  }

  function addDrafts(drafts: Omit<WordListItem, 'id'>[]) {
    const existing = new Set(list.items.map((i) => `${i.word}::${i.meaning}`));
    const fresh = drafts.filter((d) => {
      const key = `${d.word}::${d.meaning}`;
      if (existing.has(key)) return false;
      existing.add(key);
      return true;
    });
    if (fresh.length === 0) return;
    void persist([...list.items, ...fresh.map((d) => ({ id: uid(), ...d }))]);
  }

  function addManyFromEntries(entries: (WordBankEntry | PhonicsBankEntry)[]) {
    addDrafts(entries.map(toWordListDraft));
  }

  function removeChecked() {
    if (!selected.length || !window.confirm(t('wordLists.confirmRemoveSelected', { count: selected.length, name: list.name }))) return;
    if (saveItems !== updateWordListItems) {
      void persist(list.items.filter(item => !checked.has(item.id)), () => setChecked(new Set()));
      return;
    }
    void runSave(() => removeWordListItems(list.id, checked), () => setChecked(new Set()));
  }

  // 사전(word_bank)과 파닉스(phonics_bank)를 같이 찾는다 — mat·ram·wag 같은 CVC 낱말은 파닉스에만 있다(2026-10-03 제보).
  // 같은 낱말·같은 뜻은 하나만, 똑같은 낱말 → 그 낱말로 시작 → 낱말 안에 포함 → 뜻에 포함 순서로.
  const filteredDictionary = useMemo(() => {
    if (!dictionary) return [];
    const q = query.trim().toLowerCase();
    if (!q) return dictionary.slice(0, 30);
    const all: (WordBankEntry | PhonicsBankEntry)[] = [...dictionary, ...(phonics ?? [])];
    const rank = (e: WordBankEntry | PhonicsBankEntry) => {
      const w = e.word.toLowerCase();
      if (w === q) return 0;
      if (w.startsWith(q)) return 1;
      if (w.includes(q)) return 2;
      return (e.meaning ?? '').toLowerCase().includes(q) ? 3 : 9;
    };
    const seen = new Set<string>();
    return all
      .map((e) => ({ e, r: rank(e) }))
      .filter((x) => x.r < 9)
      .sort((a, b) => a.r - b.r || a.e.word.length - b.e.word.length)
      .map((x) => x.e)
      .filter((e) => {
        const key = `${e.word.toLowerCase()}::${e.meaning ?? ''}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, 40);
  }, [dictionary, phonics, query]);

  const existingKeys = useMemo(() => new Set(list.items.map((i) => `${i.word}::${i.meaning}`)), [list.items]);

  return (
    <div className="mt-3 border-t border-surface-container pt-3" aria-busy={saving}>
      {saving && <p role="status" className="mb-3 text-primary">{t('common.saving')}</p>}
      {failedSave && <div role="alert" className="mb-3 rounded-xl bg-error-container p-4 text-on-error-container">
        <p>{t('classroomUx.saveFailed')}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" onClick={failedSave.retry} className="min-h-11 rounded-lg bg-surface-container-lowest px-4 font-semibold">{t('classroomUx.retrySave')}</button>
          <button type="button" onClick={() => setFailedSave(null)} className="min-h-11 rounded-lg px-4">{t('common.cancel')}</button>
        </div>
      </div>}
      <fieldset disabled={saving || !!failedSave} className="min-w-0 disabled:opacity-60">
      {list.items.length > 0 && <div className="mb-3 flex flex-wrap items-center gap-2">
        <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 px-2">
          <input type="checkbox" className="accent-primary" checked={selected.length === list.items.length}
            ref={input => { if (input) input.indeterminate = selected.length > 0 && selected.length < list.items.length; }}
            onChange={event => setChecked(new Set(event.target.checked ? list.items.map(item => item.id) : []))} />
          {t('aiMaterials.selectAll')}
        </label>
        <span aria-live="polite" className="text-sm text-on-surface-variant">{t('wordLists.categoryModalSelected', { count: selected.length })}</span>
        {onTransfer && <>
          <button type="button" className="textbook-button disabled:opacity-50" disabled={!selected.length} onClick={() => onTransfer('copy', selected)}>{t('aiMaterials.copyWords')}</button>
          <button type="button" className="textbook-button disabled:opacity-50" disabled={!selected.length} onClick={() => onTransfer('move', selected)}>{t('aiMaterials.moveWords')}</button>
        </>}
        <button type="button" className="textbook-button text-error disabled:opacity-50" disabled={!selected.length} onClick={removeChecked}>{t('wordLists.removeSelected')}</button>
      </div>}
      {list.items.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-3">
          {list.items.map((i) => (
            <label
              key={i.id}
              className={`flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 font-caption text-caption text-on-surface ${checked.has(i.id) ? 'border-primary bg-primary/10' : 'border-transparent bg-surface-container-low'}`}
            >
              <input type="checkbox" className="accent-primary" checked={checked.has(i.id)} onChange={event => {
                const isChecked = event.target.checked;
                setChecked(prev => {
                  const next = new Set(prev);
                  if (isChecked) next.add(i.id); else next.delete(i.id);
                  return next;
                });
              }} />
              {i.image_url && <img src={i.image_url} alt="" className="w-4 h-4 rounded-full object-cover" />}
              {i.word} <span className="text-on-surface-variant">· {i.meaning}</span>
            </label>
          ))}
        </div>
      )}

      {maxWords === undefined && <div className="flex flex-wrap max-w-full bg-surface-container-lowest rounded-lg p-1 mb-3 w-fit">
        <button
          type="button"
          onClick={() => setTab('dictionary')}
          className={`px-3 py-1 rounded-md font-label-md text-label-md transition-all ${
            tab === 'dictionary' ? 'bg-primary text-on-primary shadow-sm' : 'text-on-surface-variant'
          }`}
        >
          {t('wordLists.tabDictionary')}
        </button>
        <button
          type="button"
          data-tour="manual" onClick={() => setTab('manual')}
          className={`px-3 py-1 rounded-md font-label-md text-label-md transition-all ${
            tab === 'manual' ? 'bg-primary text-on-primary shadow-sm' : 'text-on-surface-variant'
          }`}
        >
          {t('wordLists.tabManual')}
        </button>
        <button
          type="button"
          onClick={() => setTab('category')}
          className={`px-3 py-1 rounded-md font-label-md text-label-md transition-all ${
            tab === 'category' ? 'bg-primary text-on-primary shadow-sm' : 'text-on-surface-variant'
          }`}
        >
          {t('wordLists.tabCategory')}
        </button>
        <button
          type="button"
          onClick={() => setTab('lyrics')}
          className={`flex items-center gap-1 px-3 py-1 rounded-md font-label-md text-label-md transition-all ${
            tab === 'lyrics' ? 'bg-primary text-on-primary shadow-sm' : 'text-on-surface-variant'
          }`}
        >
          <span className="material-symbols-outlined text-base">music_note</span>
          {t('lyricsPicker.tab')}
        </button>
      </div>}

      {tab === 'manual' ? (
        <div className="flex flex-wrap gap-2">
          <input
            data-tour="word" value={word}
            onChange={(e) => setWord(e.target.value)}
            aria-label={t('wordLists.wordPlaceholder')}
            placeholder={t('wordLists.wordPlaceholder')}
            className="w-32 bg-surface-container-lowest border border-outline-variant rounded-lg px-3 py-2 font-body-md text-sm text-on-surface focus:border-primary focus:ring-1 focus:ring-primary outline-none"
          />
          <input
            data-tour="meaning" value={meaning}
            onChange={(e) => setMeaning(e.target.value)}
            aria-label={t('wordLists.meaningPlaceholder')}
            placeholder={t('wordLists.meaningPlaceholder')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) addManual();
            }}
            className="w-32 bg-surface-container-lowest border border-outline-variant rounded-lg px-3 py-2 font-body-md text-sm text-on-surface focus:border-primary focus:ring-1 focus:ring-primary outline-none"
          />
          <button
            type="button"
            data-tour="add-word" onClick={addManual}
            disabled={!word.trim() || !meaning.trim()}
            className="px-4 py-2 rounded-lg bg-primary text-on-primary font-label-md text-label-md hover:bg-primary-container transition-colors"
          >
            {t('wordLists.addButton')}
          </button>
        </div>
      ) : tab === 'dictionary' ? (
        <div>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label={t('dictionary.searchPlaceholder')}
            placeholder={t('dictionary.searchPlaceholder')}
            className="w-full max-w-[320px] bg-surface-container-lowest border border-outline-variant rounded-lg px-3 py-2 font-body-md text-sm text-on-surface focus:border-primary focus:ring-1 focus:ring-primary outline-none mb-2"
          />
          {dictionary === null ? (
            <div className="font-caption text-caption text-on-surface-variant py-2">{t('common.loading')}</div>
          ) : (
            <div className="flex flex-wrap gap-1.5 max-h-52 overflow-y-auto">
              {filteredDictionary.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => addFromDictionary(entry)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-container-lowest hover:bg-secondary-container hover:text-on-secondary-container text-on-surface border border-outline-variant/40 font-label-md text-label-md transition-colors"
                >
                  {entry.image_url && <img src={entry.image_url} alt="" className="w-5 h-5 rounded-full object-cover" />}
                  {entry.word} <span className="text-on-surface-variant text-xs">{entry.meaning}</span>
                  {'rule' in entry && <span className="rounded-full bg-tertiary-container/60 px-1.5 text-[10px] text-on-surface-variant">{t('wordLists.phonicsBadge')}</span>}
                </button>
              ))}
            </div>
          )}
        </div>
      ) : tab === 'lyrics' ? (
        <LyricsWordPicker dictionary={dictionary} existingKeys={existingKeys} onAdd={addDrafts} />
      ) : (
        <div>
          {dictionary === null || phonics === null ? (
            <div className="font-caption text-caption text-on-surface-variant py-2">{t('common.loading')}</div>
          ) : (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-1.5">
                {WORD_BANK_CATEGORIES.map((cat) => {
                  const entries = dictionary.filter((e) => entryInCategory(e, cat));
                  return (
                    <button
                      key={cat}
                      type="button"
                      disabled={entries.length === 0}
                      onClick={() => setActiveCategory({ key: cat, label: cat, entries })}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-surface-container-lowest hover:bg-secondary-container hover:text-on-secondary-container text-on-surface border border-outline-variant/40 font-label-md text-label-md transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      {cat}
                      <span className="font-caption text-caption text-on-surface-variant">({entries.length})</span>
                    </button>
                  );
                })}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {PHONICS_STEPS.map((step) => {
                  const entries = phonics.filter((e) => e.step === step);
                  const label = t('wordLists.phonicsStepChip', { step });
                  return (
                    <button
                      key={step}
                      type="button"
                      disabled={entries.length === 0}
                      onClick={() => setActiveCategory({ key: `phonics-${step}`, label, entries })}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-tertiary-container/40 hover:bg-secondary-container hover:text-on-secondary-container text-on-surface border border-outline-variant/40 font-label-md text-label-md transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      {label}
                      <span className="font-caption text-caption text-on-surface-variant">({entries.length})</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {activeCategory && (
        <CategoryPickerModal
          target={activeCategory}
          existingKeys={existingKeys}
          onAddMany={addManyFromEntries}
          onClose={() => setActiveCategory(null)}
        />
      )}
      </fieldset>
    </div>
  );
}

export default function WordListsPage() {
  const { academy, profile, hasFullAccess } = useAuth();
  if (hasFullAccess) return <TeachingMaterialsPage />;
  return academy && profile ? <FreeWordList key={academy.id} academyId={academy.id} teacherId={profile.id} /> : null;
}

function FreeWordList({ academyId, teacherId }: { academyId: string; teacherId: string }) {
  const { t } = useTranslation();
  const { run } = useToast();
  const [list, setList] = useState<WordList | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [reload, setReload] = useState(0);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let current = true;
    setLoading(true);
    setError(false);
    fetchAllWordLists(academyId).then(rows => {
      if (current) setList(rows.filter(row => row.items.length <= 10)
        .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id))[0] ?? null);
    }).catch(() => { if (current) setError(true); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [academyId, reload]);

  async function create() {
    if (busy || loading || error || list) return;
    if (!window.confirm(t('wordLists.confirmEmpty'))) return;
    setBusy(true);
    const ok = await run(async () => {
      setList(await createWordList({ academyId, teacherId, classId: null, name: name.trim() || t('flow.defaultWords'), items: [] }));
    });
    setBusy(false);
    if (!ok) setReload(value => value + 1);
  }

  return <section className="space-y-4">
    <h2 className="text-2xl font-bold">{t('landing.pricingFreeF3')}</h2>
    {loading ? <p role="status">{t('common.loading')}</p> : error
      ? <button className="textbook-button" onClick={() => setReload(value => value + 1)}>{t('classroomUx.reload')}</button>
      : list ? <article className="rounded-xl bg-white p-5">
        <h3 className="mb-3 font-semibold">{list.name} · {list.items.length}/10</h3>
        {list.items.length > 0 && <Link className="textbook-button mb-3 inline-flex" to="/games" state={{ quickSource: {
          ownerId: teacherId, academyId, cards: wordListToCards(list), kind: 'word', name: list.name, id: list.id,
        } }}>{t('quick.otherGame')}</Link>}
        <WordListEditor key={list.id} list={list} maxWords={10} onChange={items => setList({ ...list, items })} />
      </article> : <form className="flex flex-wrap gap-3" onSubmit={event => { event.preventDefault(); void create(); }}>
        <input className="rounded-lg border p-2" value={name} onChange={event => setName(event.target.value)}
          data-tour="list-name" aria-label={t('wordLists.namePlaceholder')} placeholder={t('wordLists.namePlaceholder')} />
        <button data-tour="create-list" type="submit" className="textbook-button" disabled={busy}>{t('wordLists.createButton')}</button>
      </form>}
  </section>;
}

function TeachingMaterialsPage() {
  const { academy, profile, hasFullAccess } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const textbooks = params.get('tab') === 'textbooks';
  const myGrammar = params.get('tab') === 'grammar';
  const linkedList = params.get('list');
  const [materialFilter, setMaterialFilter] = useState<'all' | 'word' | 'sentence'>('all');
  const aiEnabled = useAcademyAi();
  const scanEnabled = useAcademyAi(true);
  const [aiDialog, setAiDialog] = useState<{ scope: string; mode: 'source' | 'topic' } | null>(null);
  const [appendDialog, setAppendDialog] = useState<{ scope: string; list: WordList; action: WordListAction } | null>(null);
  const [savedTeaching, setSavedTeaching] = useState<(SavedAiMaterials & { scope: string }) | null>(null);
  const [launchListId, setLaunchListId] = useState<string | null>(null);
  const [launchBusy, setLaunchBusy] = useState(false);
  const [launchError, setLaunchError] = useState(false);
  const launchBusyRef = useRef(false);
  const { notify, run } = useToast();
  const { t } = useTranslation();
  const { classes, selectedId, select, reorder } = useClasses(academy?.id);

  const [lists, setLists] = useState<WordList[]>([]);
  const [deletedLists, setDeletedLists] = useState<ContentRevision[]>([]);
  const [historyList, setHistoryList] = useState<WordList | null>(null);
  const [loading, setLoading] = useState(true);
  const listSequence=useRef(0);
  const accountScope=useRef(''); accountScope.current=`${profile?.id}:${academy?.id}`;
  const [openId, setOpenId] = useState<string | null>(null);
  const [viewAll, setViewAll] = useState(false);
  useEffect(() => {
    if (linkedList) { setOpenId(linkedList); setMaterialFilter('all'); setViewAll(true); }
  }, [linkedList]);
  /** 펼쳐 둔 그룹(기본은 모두 접힘) */
  const [openGroups, setOpenGroups] = useState<Set<string>>(new Set());
  useEffect(() => {
    const group = lists.find(list => list.id === linkedList)?.group_name;
    if (group) setOpenGroups(current => current.has(group) ? current : new Set([...current, group]));
  }, [lists, linkedList]);
  const groupNames = useMemo(() => [...new Set(lists.map((l) => l.group_name).filter((g): g is string => !!g))], [lists]);
  // 같은 그룹은 붙여서(처음 나온 자리에), 그룹 없는 것은 그대로
  const orderedLists = useMemo(() => {
    const out: WordList[] = [];
    const done = new Set<string>();
    const filtered = lists.filter(list => materialFilter === 'all' || wordListKindOf(list) === materialFilter);
    for (const l of filtered) {
      if (!l.group_name) out.push(l);
      else if (!done.has(l.group_name)) {
        done.add(l.group_name);
        out.push(...filtered.filter((x) => x.group_name === l.group_name));
      }
    }
    return out;
  }, [lists, materialFilter]);

  async function handleSetGroup(list: WordList, value: string) {
    let next: string | null = value === '' ? null : value;
    if (value === '__new__') {
      const name = prompt(t('wordLists.groups.newPrompt'), '');
      if (!name?.trim()) return;
      next = name.trim();
    }
    const ok = await run(() => setWordListGroup(list.id, next), t('wordLists.groups.movedToast'));
    if (ok) setLists((prev) => prev.map((l) => (l.id === list.id ? { ...l, group_name: next } : l)));
  }

  async function handleRenameGroup(name: string) {
    const next = prompt(t('wordLists.groups.renamePrompt'), name);
    if (!next?.trim() || next.trim() === name || !academy?.id) return;
    const to = next.trim();
    const ok = await run(() => renameWordListGroup(academy.id, name, to), t('wordLists.groups.renamedToast'));
    if (ok) {
      setLists((prev) => prev.map((l) => (l.group_name === name ? { ...l, group_name: to } : l)));
      setOpenGroups((prev) => new Set([...prev].map((g) => (g === name ? to : g))));
    }
  }

  async function handleUngroup(name: string) {
    if (!academy?.id || !confirm(t('wordLists.groups.ungroupConfirm', { name }))) return;
    const ok = await run(() => ungroupWordLists(academy.id, name), t('wordLists.groups.ungroupedToast'));
    if (ok) setLists((prev) => prev.map((l) => (l.group_name === name ? { ...l, group_name: null } : l)));
  }
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newScope, setNewScope] = useState<'class' | 'academy'>('class');
  /** 새로 만들 것: 단어장 / 문장 목록(066) */
  const [newKind, setNewKind] = useState<'word' | 'sentence'>('word');
  useEffect(() => {
    const kind = (location.state as { createMaterialKind?: 'word' | 'sentence' } | null)?.createMaterialKind;
    if (kind) { setNewKind(kind); setShowCreateForm(true); setMaterialFilter(kind); setNewScope('academy'); }
  }, [location.key, location.state]);
  const createLock = useRef(false);
  const [creating, setCreating] = useState(false);
  const [studyingListId, setStudyingListId] = useState<string | null>(null);
  const [printListId, setPrintListId] = useState<string | null>(null);
  const homeworkOpen = useFeature('homework');
  const [memoryList, setMemoryList] = useState<WordList | null>(null);
  const studyingList = lists.find((l) => l.id === studyingListId) ?? null;
  const [dictionaryEntries, setDictionaryEntries] = useState<WordBankEntry[] | null>(null);

  // 저장된 예문을 우선 사용한다. 예문이 없는 기존·직접 입력 단어장만 사전에서 보완한다.
  useEffect(() => {
    if (studyingListId && dictionaryEntries === null) {
      fetchWordBank().then(setDictionaryEntries).catch(() => setDictionaryEntries([]));
    }
  }, [studyingListId, dictionaryEntries]);

  const exampleByWord = useMemo(() => {
    const map = new Map<string, string>();
    for (const e of dictionaryEntries ?? []) {
      if (e.example_sentence && !map.has(e.word)) map.set(e.word, e.example_sentence);
    }
    return map;
  }, [dictionaryEntries]);

  async function load() {
    const sequence=++listSequence.current;
    setLists([]);
    if (!academy?.id) {
      setLists([]);
      if(sequence===listSequence.current)setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const rows=viewAll || !selectedId ? await fetchAllWordLists(academy.id, 'all') : await fetchWordLists(academy.id, selectedId, 'all');
      if(sequence!==listSequence.current)return;
      setLists(rows);
      try {
        const deleted=await fetchDeletedWordLists(academy.id, viewAll ? null : selectedId);
        if(sequence===listSequence.current)setDeletedLists(deleted);
      } catch {
        if(sequence===listSequence.current)setDeletedLists([]);
      }
    } catch (err) {
      if(sequence===listSequence.current)notify(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      if(sequence===listSequence.current)setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [academy?.id, profile?.id, selectedId, viewAll]);

  function classNameOf(classId: string): string {
    return classes.find((c) => c.id === classId)?.name ?? t('wordLists.unassignedClass');
  }

  async function handleCreate() {
    if (!academy?.id || !profile || createLock.current) return;
    if (newKind === 'word' && !window.confirm(t('wordLists.confirmEmpty'))) return;
    createLock.current = true; setCreating(true);
    const scopeAtStart=accountScope.current;
    const ok = await run(async () => {
      const created = await createWordList({
        academyId: academy.id,
        classId: newScope === 'class' ? selectedId : null,
        name: activityName(newName,t(newKind==='sentence'?'flow.defaultSentences':'flow.defaultWords'),lists.map(list=>list.name)),
        items: [],
        teacherId: profile.id,
        kind: newKind,
      });
      if(accountScope.current!==scopeAtStart)return;
      // A list request started before this insert must not erase the newly created row.
      ++listSequence.current;
      setLoading(false);
      // 만든 것이 맨 위(최신순)
      setLists((prev) => [{ ...created, kind: newKind }, ...prev]);
      setOpenId(created.id);
    }, t(newKind === 'sentence' ? 'wordLists.sentence.createdToast' : 'wordLists.createdToast'));
    createLock.current = false; setCreating(false);
    if (ok) {
      setMaterialFilter(newKind);
      setNewName('');
      setNewScope('class');
      setShowCreateForm(false);
    }
  }

  async function handleLaunch(game: GameType, classId: string) {
    const list = lists.find((item) => item.id === launchListId);
    if (launchBusyRef.current || !list || !academy || !profile) return;
    if (!hasFullAccess && !isFreeTierGame(game, profile.free_game_choices)) return;
    const prepared = prepareClassroomGame(game, list);
    if (!prepared) return;
    launchBusyRef.current = true;
    setLaunchBusy(true);
    setLaunchError(false);
    try {
      const entry = GAME_CATALOG.find((item) => item.type === game)!;
      if (classId) select(classId);
      navigate(entry.path, { state: { prepareInToolbar: true, openClassId: classId || undefined, quickSource: { ownerId: profile.id, academyId: academy.id, cards: wordListToCards(list), kind: list.kind || 'word', name: list.name, id: list.id } } });
    } catch {
      setLaunchError(true);
    } finally {
      launchBusyRef.current = false;
      setLaunchBusy(false);
    }
  }

  async function handleRename(list: WordList) {
    const next = prompt(t('wordLists.renamePrompt'), list.name);
    if (!next?.trim() || next.trim() === list.name) return;
    const ok = await run(() => renameWordList(list.id, next.trim()), t('wordLists.renamedToast'));
    if (ok) setLists((prev) => prev.map((l) => (l.id === list.id ? { ...l, name: next.trim() } : l)));
  }

  async function handleDelete(list: WordList) {
    if (!confirm(t('wordLists.deleteConfirm', { name: list.name }))) return;
    const ok = await run(() => deleteWordList(list.id), t('wordLists.deletedToast'));
    if (ok) {
      setLists((prev) => prev.filter((l) => l.id !== list.id));
      if (academy?.id) {
        fetchDeletedWordLists(academy.id, viewAll ? null : selectedId ?? null)
          .then(setDeletedLists)
          .catch(() => setDeletedLists([]));
      }
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
      <h2 className="font-headline-lg-mobile md:font-headline-lg text-headline-lg-mobile md:text-headline-lg text-deep-navy">
        {t('textbook.materials')}
      </h2>
      <button type="button" onClick={()=>navigate('/voca')} className="min-h-11 rounded-xl border border-primary/30 bg-primary-fixed px-4 font-bold text-deep-navy">뚝딱 보카 · 4,110개</button>
            <div className="flex flex-wrap gap-2">
              {!textbooks && !myGrammar && academy?.id && profile?.id && scanEnabled && <>
                <button type="button" onClick={() => setAiDialog({ scope: accountScope.current, mode: 'source' })}
                  className="flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 font-label-md text-label-md text-on-primary transition-colors hover:brightness-95">
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">auto_awesome</span>
                  {t('aiMaterials.sourceTitle')}
                </button>
                {aiEnabled && <button type="button" className="textbook-button"
                  onClick={() => setAiDialog({ scope: accountScope.current, mode: 'topic' })}>{t('aiMaterials.title')}</button>}
              </>}
              {!textbooks && !myGrammar && (['word', 'sentence'] as const).map((kind) => (
                <button
                  key={kind} data-tour={kind === 'word' ? 'new-list' : undefined}
                  type="button"
                  onClick={() => {
                    setMaterialFilter(kind);
                    setNewScope(selectedId ? 'class' : 'academy');
                    setNewKind(kind);
                    setShowCreateForm(true);
                  }}
                  className="flex items-center gap-1.5 rounded-full border border-dashed border-primary/50 px-4 py-2 font-label-md text-label-md text-primary transition-colors hover:bg-surface-container-low"
                >
                  <span className="material-symbols-outlined text-[18px]">{kind === 'sentence' ? 'notes' : 'library_books'}</span>
                  {t(kind === 'sentence' ? 'flow.createSentences' : 'flow.createWords')}
                </button>
              ))}
            </div>
      </div>
      {academy?.id && profile?.id && aiDialog?.scope === accountScope.current && (aiDialog.mode==='source'?scanEnabled:aiEnabled) &&
        <AiMaterialsDialog key={aiDialog.scope + aiDialog.mode} academy={academy.id} owner={profile.id} mode={aiDialog.mode}
          preferredKind={materialFilter === 'all' ? undefined : materialFilter} onClose={() => setAiDialog(null)}
          onSaved={result => {
            if (aiDialog.scope !== accountScope.current) return;
            setAiDialog(null);
            if (result.listId) { setParams({ list: result.listId }); void load(); }
            setSavedTeaching(result.lessonId || result.workbookPath ? { ...result, scope: aiDialog.scope } : null);
            notify(t('aiMaterials.saved'));
          }} />}
      {academy?.id && profile?.id && appendDialog?.scope === accountScope.current &&
        <WordListAppendDialog key={appendDialog.scope + appendDialog.list.id} academy={academy.id} owner={profile.id}
          list={appendDialog.list} action={appendDialog.action} onClose={() => setAppendDialog(null)} onSaved={id => {
            if (appendDialog.scope !== accountScope.current) return;
            setAppendDialog(null);
            setParams({ list: id });
            void load();
            notify(t(appendDialog.action === 'move' ? 'aiMaterials.moveDone' : 'aiMaterials.appended'));
          }} />}
      {savedTeaching?.scope === accountScope.current && <nav className="flex flex-wrap items-center gap-2" aria-label={t('aiMaterials.openSaved')}>
        <span className="text-sm font-semibold text-deep-navy">{t('aiMaterials.openSaved')}</span>
        {savedTeaching.lessonId && <Link className="textbook-button" to="/curriculum" state={{ reopenLessonId: savedTeaching.lessonId }}>{t('aiMaterials.lesson')}</Link>}
        {savedTeaching.workbookPath && <Link className="textbook-button" to={savedTeaching.workbookPath}>{t('aiMaterials.workbook')}</Link>}
      </nav>}
      <div className="flex flex-wrap gap-2" aria-label={t('flow.materialFilter')}>
        {(['all','word','sentence'] as const).map(kind => <button type="button" key={kind} className={`min-h-11 rounded-xl border px-4 font-bold ${!textbooks && !myGrammar && materialFilter===kind?'bg-primary text-white':'bg-white text-deep-navy'}`} aria-pressed={!textbooks && !myGrammar && materialFilter===kind} onClick={() => { setMaterialFilter(kind); if (textbooks || myGrammar || linkedList) setParams({}); }}>{t(kind==='all'?'flow.allMaterials':kind==='word'?'flow.words':'flow.sentences')}</button>)}
        <button type="button" className={`min-h-11 rounded-xl border px-4 font-bold ${myGrammar?'bg-primary text-white':'bg-white text-deep-navy'}`} aria-pressed={myGrammar} onClick={() => setParams({ tab: 'grammar' })}>{t('myGrammar.title')}</button>
        <button type="button" className={`min-h-11 rounded-xl border px-4 font-bold ${textbooks?'bg-primary text-white':'bg-white text-deep-navy'}`} aria-pressed={textbooks} onClick={() => { if (!textbooks) setParams({ tab: 'textbooks' }); }}>{t('textbook.tab')}</button>
      </div>
      {myGrammar ? <MyGrammarLibrary key={accountScope.current} /> : textbooks ? academy?.id && profile?.id && <TextbookLibrary key={accountScope.current} academy={academy.id} owner={profile.id} onSaved={() => void load()} /> : <>
      {showCreateForm && (
            <div className="bg-surface-container-lowest rounded-xl p-4 shadow-card flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-secondary-container px-3 py-1 font-label-md text-label-md text-on-secondary-container">
                {t(newKind === 'sentence' ? 'wordLists.sentence.kindSentence' : 'wordLists.sentence.kindWord')}
              </span>
              <label className="w-full text-sm font-semibold">{t('flow.nameOptional')}</label>
              <p className="w-full text-sm text-on-surface-variant">{t('flow.defaultNameHint',{name:activityName('',t(newKind==='sentence'?'flow.defaultSentences':'flow.defaultWords'),lists.map(list=>list.name))})}</p>
              <input
                aria-label={t('flow.nameOptional')}
                data-tour="list-name" value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={t(newKind === 'sentence' ? 'wordLists.sentence.namePlaceholder' : 'wordLists.namePlaceholder')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleCreate();
                }}
                className="flex-1 min-w-[160px] bg-surface-container-low border border-outline-variant rounded-lg px-3 py-2 font-body-md text-sm text-on-surface focus:border-primary focus:ring-1 focus:ring-primary outline-none"
              />
              <div className="flex bg-surface-container-low rounded-lg p-1">
                <button
                  type="button"
                  disabled={!selectedId}
                  onClick={() => setNewScope('class')}
                  className={`px-3 py-1 rounded-md font-label-md text-label-md transition-all ${
                    newScope === 'class' ? 'bg-primary text-on-primary shadow-sm' : 'text-on-surface-variant'
                  }`}
                >
                  {t('gameAdmin.scopeClass')}
                </button>
                <button
                  type="button"
                  onClick={() => setNewScope('academy')}
                  className={`px-3 py-1 rounded-md font-label-md text-label-md transition-all ${
                    newScope === 'academy' ? 'bg-primary text-on-primary shadow-sm' : 'text-on-surface-variant'
                  }`}
                >
                  {t('gameAdmin.scopeAcademy')}
                </button>
              </div>
              <button
                type="button"
                disabled={loading || creating}
                data-tour="create-list" onClick={() => void handleCreate()}
                className="px-4 py-2 rounded-lg bg-primary text-on-primary font-label-md text-label-md hover:bg-primary-container transition-colors"
              >
                {t(newKind === 'sentence' ? 'flow.createSentenceConfirm' : 'wordLists.createButton')}
              </button>
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="px-4 py-2 rounded-lg text-on-surface-variant font-label-md text-label-md hover:bg-surface-container-low transition-colors"
              >
                {t('common.cancel')}
              </button>
            </div>
      )}
      <p className="font-caption text-caption text-on-surface-variant">{t('wordLists.hint')}</p>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setViewAll((v) => !v)}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-full font-label-md text-label-md transition-colors ${
            viewAll ? 'bg-primary text-on-primary' : 'bg-surface-container-lowest text-on-surface-variant border border-outline-variant/40'
          }`}
        >
          <span className="material-symbols-outlined text-base">apps</span>
          {t('wordLists.viewAllTab')}
        </button>
        {!viewAll && <ClassChipRow classes={classes} selectedId={selectedId} onSelect={select} onReorder={reorder} />}
      </div>
      {viewAll && <p className="font-caption text-caption text-on-surface-variant">{t('wordLists.viewAllHint')}</p>}

      {loading ? (
        <div className="text-center py-16 font-body-md text-on-surface-variant">{t('common.loading')}</div>
      ) : (
        <div className="space-y-3">
          {orderedLists.map((list, idx) => {
            const g = list.group_name ?? null;
            const startsGroup = !!g && (idx === 0 || orderedLists[idx - 1].group_name !== g);
            const groupOpen = !g || openGroups.has(g);
            const count = g ? orderedLists.filter((x) => x.group_name === g).length : 0;
            return (
            <Fragment key={list.id}>
            {startsGroup && g && (
              <div className="flex flex-wrap items-center gap-2 rounded-xl bg-primary-fixed/30 px-4 py-2.5">
                <button
                  type="button"
                  aria-expanded={groupOpen}
                  onClick={() => setOpenGroups((prev) => { const n = new Set(prev); if (n.has(g)) n.delete(g); else n.add(g); return n; })}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left font-title-md text-title-md text-deep-navy"
                >
                  <span className="material-symbols-outlined">{groupOpen ? 'folder_open' : 'folder'}</span>
                  <span className="min-w-0 truncate">{g}</span>
                  <span className="shrink-0 font-caption text-caption text-on-surface-variant">{t('wordLists.groups.count', { n: count })}</span>
                </button>
                <button type="button" onClick={() => void handleRenameGroup(g)} className="font-label-md text-label-md text-primary hover:underline">{t('wordLists.rename')}</button>
                <button type="button" onClick={() => void handleUngroup(g)} className="font-label-md text-label-md text-on-surface-variant hover:underline">{t('wordLists.groups.ungroup')}</button>
              </div>
            )}
            {groupOpen && (
            <div
              className={`bg-surface-container-lowest rounded-xl p-4 shadow-card ${g ? 'ml-4 border-l-4 border-primary/30' : ''}`}
            >
              {/* 제목은 한 줄로 줄이고(길면 …), "게임하기" 버튼은 늘 같은 자리에 맞춘다 */}
              <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 xl:grid-cols-[minmax(0,1fr)_auto_auto]">
                <button
                  type="button"
                  onClick={() => setOpenId((prev) => (prev === list.id ? null : list.id))}
                  className="flex min-w-0 items-center gap-2 text-left font-title-md text-title-md text-deep-navy"
                >
                  <span className="material-symbols-outlined shrink-0">{openId === list.id ? 'expand_less' : 'expand_more'}</span>
                  <span className="min-w-0 truncate" title={list.name}>{list.name}</span>
                  {wordListKindOf(list) === 'sentence' && (
                    <span className="shrink-0 rounded-full bg-tertiary-container/70 px-2 py-0.5 font-caption text-caption text-on-surface">
                      {t('wordLists.sentence.badge')}
                    </span>
                  )}
                  <span className="shrink-0 font-caption text-caption text-on-surface-variant">
                    ({list.items.length})
                    {list.class_id === null && ` · ${t('wordLists.academyWide')}`}
                    {list.class_id !== null && viewAll && ` · ${classNameOf(list.class_id)}`}
                  </span>
                </button>
                <span className="flex">
                  {list.items.length > 0 && <button type="button"
                    onClick={() => { setLaunchError(false); setLaunchListId(list.id); }}
                    className="flex min-h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-primary px-4 py-2 text-center font-semibold text-on-primary hover:bg-primary-container">
                    <span aria-hidden className="material-symbols-outlined">play_circle</span>
                    {t(wordListKindOf(list) === 'sentence' ? 'classroomUx.launchSentence' : 'classroomUx.launch')}
                  </button>}
                </span>
                <span className="col-span-2 flex flex-wrap items-center gap-3 xl:col-span-1">
                  {list.items.length > 0 && wordListKindOf(list) === 'word' && (
                    <button
                      type="button"
                      onClick={() => setPrintListId((prev) => (prev === list.id ? null : list.id))}
                      className={`flex items-center gap-1 rounded-full px-3 py-1.5 font-label-md text-label-md transition-colors ${
                        printListId === list.id
                          ? 'bg-secondary-container text-on-secondary-container'
                          : 'border-2 border-primary/40 text-primary hover:bg-surface-container-low'
                      }`}
                    >
                      <span className="material-symbols-outlined text-base">print</span>
                      {t('wordLists.printButton')}
                    </button>
                  )}
                  {list.items.length > 0 && (
                    <button
                      onClick={() => setStudyingListId(list.id)}
                      className="flex items-center gap-1 font-label-md text-label-md text-secondary hover:underline"
                    >
                      <span className="material-symbols-outlined text-base">style</span>
                      {t('wordLists.studyButton')}
                    </button>
                  )}
                  {homeworkOpen && wordListKindOf(list) === 'word' && list.items.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setMemoryList(list)}
                      className="flex items-center gap-1 font-label-md text-label-md text-secondary hover:underline"
                      title={t('wordMemory.assignHintList')}
                      data-wm-open
                    >
                      <span className="material-symbols-outlined text-base">event_repeat</span>
                      {t('wordMemory.assignButton')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setHistoryList(list)}
                    className="flex items-center gap-1 font-label-md text-label-md text-on-surface-variant hover:text-primary"
                    aria-label={t('wordLists.history.button')}
                    title={t('wordLists.history.button')}
                  >
                    <span className="material-symbols-outlined text-base">history</span>
                    {t('wordLists.history.button')}
                  </button>
                  <button
                    onClick={() => void handleRename(list)}
                    className="font-label-md text-label-md text-primary hover:underline"
                  >
                    {t('wordLists.rename')}
                  </button>
                  <select
                    value={list.group_name ?? ''}
                    onChange={(e) => void handleSetGroup(list, e.target.value)}
                    aria-label={t('wordLists.groups.move')}
                    title={t('wordLists.groups.move')}
                    className="max-w-[9rem] rounded-lg border border-outline-variant bg-surface-container-lowest px-2 py-1 text-sm text-on-surface-variant outline-none focus:border-primary"
                  >
                    <option value="">{t('wordLists.groups.none')}</option>
                    {groupNames.map((g) => (
                      <option key={g} value={g}>{g}</option>
                    ))}
                    <option value="__new__">{t('wordLists.groups.new')}</option>
                  </select>
                  <button
                    onClick={() => void handleDelete(list)}
                    className="font-label-md text-label-md text-error hover:underline"
                  >
                    {t('wordLists.delete')}
                  </button>
                </span>
              </div>
              {printListId === list.id && wordListKindOf(list) === 'word' && (
                <div className="mt-3 rounded-lg bg-surface-container-low p-3">
                  <div className="mb-2 font-caption text-caption text-on-surface-variant">{t('wordLists.printHint')}</div>
                  <MaterialsLaunchButtons
                    sourceId={list.id} sourceName={list.name} kind={wordListKindOf(list)}
                    words={wordListToCards(list)}
                  />
                </div>
              )}
              {openId === list.id && <>
                {wordListKindOf(list) === 'sentence' && list.items.length > 0 && <button type="button" className="textbook-button mt-3"
                  onClick={() => setAppendDialog({ scope: accountScope.current, list, action: 'copy' })}>
                  <span className="material-symbols-outlined" aria-hidden="true">playlist_add</span>{t('aiMaterials.appendToExisting')}
                </button>}
                {wordListKindOf(list) === 'sentence' ? (
                  <SentenceListEditor
                    list={list}
                    onChange={(items) => setLists((prev) => prev.map((l) => (l.id === list.id ? { ...l, items } : l)))}
                  />
                ) : (
                  <WordListEditor
                    list={list}
                    onTransfer={(action, items) => setAppendDialog({ scope: accountScope.current, list: { ...list, items }, action })}
                    onChange={(items) => setLists((prev) => prev.map((l) => (l.id === list.id ? { ...l, items } : l)))}
                  />
                )}
              </>}
            </div>
            )}
            </Fragment>
            );
          })}

          {lists.length === 0 && (
            <div className="text-center py-10 font-body-md text-on-surface-variant">{t('wordLists.empty')}</div>
          )}
        </div>
      )}


      {deletedLists.length > 0 && (
        <div className="rounded-xl border border-outline-variant/70 bg-surface-container-low/60 px-4 py-3">
          <div className="mb-2 font-label-md text-label-md text-on-surface">{t('wordLists.history.deletedTitle')}</div>
          <ul className="space-y-1.5">
            {deletedLists.map((rev) => {
              const items = (rev.data.items as WordListItem[] | undefined) ?? [];
              return (
                <li key={rev.id} className="flex flex-wrap items-center gap-2">
                  <span className="min-w-0 flex-1 font-body-sm text-body-sm text-on-surface">
                    {rev.name || t('wordLists.namePlaceholder')}
                    <span className="ml-2 text-on-surface-variant">
                      {t('wordLists.history.words', { count: items.length })}
                      {' · '}
                      {new Date(rev.created_at).toLocaleString()}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      void run(async () => {
                        await restoreDeletedWordList(rev);
                        await load();
                      }, t('wordLists.history.undeleted'))
                    }
                    className="rounded-full border border-primary px-3 py-1 font-label-md text-label-md text-primary"
                  >
                    {t('wordLists.history.undelete')}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {memoryList && <WordMemoryAssignModal allowShortTerm source={{ type: 'wordlist', id: memoryList.id, name: memoryList.name }} cards={wordListToCards(memoryList)} defaultClassId={memoryList.class_id} onClose={() => setMemoryList(null)} />}
      {historyList && (
        <WordListHistoryModal
          list={historyList}
          onClose={() => setHistoryList(null)}
          onRestored={() => {
            setHistoryList(null);
            void load();
          }}
        />
      )}

      {launchListId && lists.find((item) => item.id === launchListId) && (
        <WordListGameLauncher key={launchListId} list={lists.find((item) => item.id === launchListId)!}
          classes={classes} selectedClassId={selectedId} isPaid={hasFullAccess}
          busy={launchBusy} error={launchError}
          onClose={() => { if (!launchBusyRef.current) setLaunchListId(null); }}
          onLaunch={(game, classId) => void handleLaunch(game, classId)} />
      )}
      {studyingList && (
        <FlashcardStudy
          title={studyingList.name}
          cards={studyingList.items.map((i) => ({
            id: i.id,
            word: i.word,
            back: i.meaning,
            example: i.example ?? exampleByWord.get(i.word) ?? null,
            image_url: i.image_url,
          }))}
          onClose={() => setStudyingListId(null)}
        />
      )}
      </>}
    </div>
  );
}
