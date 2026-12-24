import { ChooseFocus } from '../components/grammar/focus/ChooseFocus';
import { FocusBoard } from '../components/grammar/focus/FocusBoard';
import { focusPreset } from '../components/grammar/focus/resolve';
import { originalTopics } from '../components/grammar/focus/sourceMap';
import type { FocusPlan } from '../components/grammar/focus/catalog';
import { grammarPoint } from '../lib/grammar';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import ClassChipRow from '../components/ClassChipRow';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { createGameTemplate } from '../lib/api';
import { wordListToCards } from '../lib/gameFromWords';
import {
  buildWordListSentences,
  cardUsableForGrammar,
  parseMarked,
  sentencesForUnscramble,
  useGrammarCards,
  type GrammarPoint,
} from '../lib/grammar';
import { speak } from '../lib/speech';
import { useMaterialsWordLists } from '../lib/useMaterialsWordLists';

export default function GrammarPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { academy, profile } = useAuth();
  const { notify } = useToast();
  const { classes, staffClassId, selectClass, reorderClasses, wordLists, wordListsLoading } = useMaterialsWordLists();

  const [plan,setPlan]=useState<FocusPlan>();
  const [choosing,showList]=useState(true);
  const [wordListId, setWordListId] = useState('');
  const [seed, setSeed] = useState(0);
  const [showMine, setShowMine] = useState(true);
  const [big, setBig] = useState(false);
  const [creating, setCreating] = useState(false);

  const source=plan&&originalTopics.find(row=>row[3].length===plan.members.length&&row[3].every(id=>plan.members.includes(id)));
  const base=grammarPoint(source?.[0]);
  const point=useMemo(()=>plan?{...base,...focusPreset(plan).content,id:base?.id??'focus-v1-'+plan.topic,slots:base?.slots??null} as GrammarPoint:null,[plan,base]);
  const wordList = wordLists.find((wl) => wl.id === wordListId) ?? null;
  const rawCards = useMemo(() => wordListToCards(wordList), [wordList]);
  // 품사 저장 전에 만든 단어장도 쓸 수 있게 사전에서 품사·카테고리를 채운다.
  const cards = useGrammarCards(rawCards);
  const generated = useMemo(() => point?buildWordListSentences(point, cards, 6, seed):[], [point, cards, seed]);
  const usableCount = cards.filter(cardUsableForGrammar).length;

  async function openUnscramble() {
    if (!point || !academy?.id || !profile || !staffClassId || creating) return;
    const sentences = sentencesForUnscramble(point, showMine ? generated : []);
    if (sentences.length === 0) {
      notify(t('grammar.noSentencesForGame'), 'error');
      return;
    }
    setCreating(true);
    try {
      const tpl = await createGameTemplate({
        academyId: academy.id,
        classId: staffClassId,
        gameType: 'unscramble',
        name: t('grammar.gameTemplateName', { name: point.name }),
        items: sentences.map((label) => ({ id: crypto.randomUUID(), label })),
        teacherId: profile.id,
      });
      navigate('/games/unscramble', { state: { openTemplateId: tpl.id } });
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setCreating(false);
    }
  }

  if(choosing||!plan||!point)return <div className="mx-auto max-w-6xl space-y-4">
    <h2 className="text-2xl font-bold">{t('grammar.title')}</h2>
    <ChooseFocus label="열기" onChoose={next=>{setPlan(next);showList(false);setWordListId('')}}/>
  </div>
  const current=showMine&&generated.length?{...plan,examples:generated.map(g=>[g.text,''] as [string,string])}:plan;
  return (<div className="mx-auto max-w-6xl space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <button className="rounded-full border px-5 py-2" onClick={()=>showList(true)}>‹ 문법 목록</button>
            <strong>{point.name}</strong>
            {source&&<button type="button" onClick={() => navigate('/materials/grammar-workbook?topic='+encodeURIComponent(point.id))} className="rounded-full border-2 border-primary px-5 py-2">
              {t('workbook.create')}
            </button>}
            <button
              type="button"
              onClick={() => setBig(true)}
              className="flex items-center gap-1.5 rounded-full bg-primary px-5 py-2.5 font-label-md text-label-md text-on-primary shadow-sm hover:bg-primary-container"
            >
              <span className="material-symbols-outlined text-[18px]">fullscreen</span>
              {t('grammar.showBig')}
            </button>
            <button
              type="button"
              disabled={creating}
              onClick={() => void openUnscramble()}
              className="flex items-center gap-1.5 rounded-full border-2 border-primary px-5 py-2 font-label-md text-label-md text-primary hover:bg-primary/10 disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[18px]">reorder</span>
              {creating ? t('grammar.creatingGame') : t('grammar.toUnscramble')}
            </button>
          </div>
          <FocusBoard plan={current}/>
          <div className="space-y-3 rounded-xl bg-surface-container-lowest p-4 shadow-sm">
            <div className="font-label-md text-label-md text-on-surface">{t('grammar.examplesTitle')}</div>
            <ul className="space-y-1">
              {point.examples.map((ex, i) => (
                <li key={i} className="flex items-center gap-2 font-body-md text-body-md text-on-surface">
                  <button
                    type="button"
                    onClick={() => speak(ex.replace(/\*\*/g, ''))}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container-low hover:text-primary"
                    aria-label={t('grammar.read')}
                  >
                    <span className="material-symbols-outlined text-[20px]">volume_up</span>
                  </button>
                  <span>
                    {parseMarked(ex).map((seg, k) => (
                      <span key={k} className={seg.strong ? 'font-bold text-primary' : ''}>
                        {seg.text}
                      </span>
                    ))}
                    {point.translations?.[i] && (
                      <span className="block font-caption text-caption text-on-surface-variant">{point.translations[i]}</span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-3 rounded-xl bg-surface-container-lowest p-4 shadow-sm">
            <div className="font-label-md text-label-md text-on-surface">{t('grammar.wordListTitle')}</div>
            {!point.slots ? (
              <p className="font-caption text-caption text-on-surface-variant">{t('grammar.noSlots')}</p>
            ) : (
              <>
                <ClassChipRow classes={classes} selectedId={staffClassId} onSelect={selectClass} onReorder={reorderClasses} />
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={wordListId}
                    onChange={(e) => setWordListId(e.target.value)}
                    className="w-64 max-w-full rounded-lg border border-outline-variant bg-surface-container-low px-3 py-2 text-sm text-on-surface outline-none focus:border-primary"
                  >
                    <option value="">{wordListsLoading ? t('common.loading') : t('grammar.pickWordList')}</option>
                    {wordLists.map((wl) => (
                      <option key={wl.id} value={wl.id}>
                        {wl.name} ({wl.items.length})
                      </option>
                    ))}
                  </select>
                  {generated.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSeed((s) => s + 1)}
                      className="flex items-center gap-1 rounded-full border border-outline-variant px-3 py-1.5 font-label-md text-label-md text-on-surface-variant hover:border-primary hover:text-primary"
                    >
                      <span className="material-symbols-outlined text-[18px]">shuffle</span>
                      {t('grammar.reshuffle')}
                    </button>
                  )}
                  <label className="flex items-center gap-1.5 font-label-md text-label-md text-on-surface">
                    <input type="checkbox" checked={showMine} onChange={(e) => setShowMine(e.target.checked)} className="h-4 w-4 accent-primary" />
                    {t('grammar.showOnBoard')}
                  </label>
                </div>
                {wordList && generated.length === 0 && (
                  <p className="font-caption text-caption text-on-surface-variant">
                    {usableCount === 0 ? t('grammar.noUsableWords') : t('grammar.noMatchingWords')}
                  </p>
                )}
                {generated.length > 0 && (
                  <ul className="space-y-1">
                    {generated.map((g, i) => (
                      <li key={i} className="flex items-center gap-2 font-body-md text-body-md text-on-surface">
                        <button
                          type="button"
                          onClick={() => speak(g.text)}
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container-low hover:text-primary"
                          aria-label={t('grammar.read')}
                        >
                          <span className="material-symbols-outlined text-[20px]">volume_up</span>
                        </button>
                        <span>
                          {parseMarked(g.marked).map((seg, k) => (
                            <span key={k} className={seg.strong ? 'font-bold text-secondary underline decoration-dotted underline-offset-4' : ''}>
                              {seg.text}
                            </span>
                          ))}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="font-caption text-caption text-on-surface-variant">{t('grammar.wordListHint')}</p>
              </>
            )}
          </div>
      {big && (
        <div className="fixed inset-0 z-50 flex flex-col bg-inverse-surface/95 p-3 sm:p-5">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setBig(false)}
              className="flex h-10 w-10 items-center justify-center rounded-full text-inverse-on-surface hover:bg-inverse-on-surface/10"
              aria-label={t('common.cancel')}
            >
              <span className="material-symbols-outlined text-[26px]">close</span>
            </button>
          </div>
          <div className="min-h-0 flex-1">
            <FocusBoard plan={current} teach/>
          </div>
        </div>
      )}
    </div>
  );
}
