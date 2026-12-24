import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChooseFocus } from '../grammar/focus/ChooseFocus';
import { library,sentence } from '../grammar/focus/catalog';
import { units } from '../grammar/focus/units';
import { mistakes } from '../grammar/focus/mistakes';
import { practice } from '../grammar/focus/practice';
import { looseNorm, type SoloStep } from '../../lib/soloLessons';
import { buildCondWriteSteps,buildOrderWriteSteps } from '../../lib/writeBlocks';
import SoloPrintModal from './SoloPrintModal';

type Kind = 'fix' | 'order' | 'cond';

/**
 * 문법 항목으로 쓰기·고치기 블록 만들기 — 학교급·학년·단원에서 문법 항목을 고르면, 그 항목들의 검수된 자료로 문제를 만든다(AI 없음):
 *  - 어법 오류 고치기: "틀리기 쉬운 문장 → 고친 문장"(pitfalls)
 *  - 단어 배열 영작·조건 영작: 예문과 우리말 해석(translations)
 * 화면에서 풀거나 인쇄할 수 있다.
 */
export default function SoloGrammarBlockModal({ lessonName, onCreate, onClose }: { lessonName: string; onCreate: (steps: SoloStep[]) => void; onClose: () => void }) {
  const { t } = useTranslation();
  const [kind, setKind] = useState<Kind>('fix');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [count, setCount] = useState(8);
  const [printing, setPrinting] = useState(false);

  const selected=library.filter(t=>picked.has(t.id));
  const items=useMemo(()=>{
    const ids=[...new Set(library.filter(t=>picked.has(t.id)).flatMap(t=>t.ids))];
    const errors:SoloStep[]=[];
    const sentences=ids.flatMap(id=>{
      const u=units[id];
      const [wrong,right,why]=mistakes[id];
      if(looseNorm(wrong)!==looseNorm(right))errors.push({t:'fixError',wrong,right,why,ko:right===u.example?u.translation:''});
      return [[sentence(id),u.meaning],[u.example,u.translation],practice[id]]
        .filter(([en,ko])=>ko&&en.split(/\s+/).length>=3&&en.split(/\s+/).length<=14)
        .map(([en,ko])=>({en,ko,source:u.title}));
    });
    return {errors,sentences:sentences.filter((v,i)=>sentences.findIndex(s=>s.en===v.en)===i)};
  },[picked]);
  const steps=useMemo(()=>kind==='fix'?items.errors.slice(0,count):kind==='order'?
    buildOrderWriteSteps(items.sentences,count):buildCondWriteSteps(items.sentences,count),[kind,items,count]);
  const available=kind==='fix'?items.errors.length:items.sentences.length;
  const toggle = (id: string) =>
    setPicked((cur) => {
      const n = new Set(cur);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const chip = (on: boolean) => `rounded-full px-4 py-1.5 font-label-md text-label-md ${on ? 'bg-primary text-on-primary' : 'border border-outline-variant text-on-surface-variant hover:border-primary hover:text-primary'}`;
  const kindName = t(`soloGrammar.kind_${kind}`);

  return (
    <div className="fixed inset-0 z-[67] flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="max-h-[92vh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-2xl bg-surface-container-lowest p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-[26px] text-primary">spellcheck</span>
          <h3 className="flex-1 font-title-md text-title-md font-bold text-deep-navy">{t('soloGrammar.title')}</h3>
          <button type="button" onClick={onClose} aria-label={t('common.close')} className="rounded p-1 text-on-surface-variant hover:bg-surface-container-low">
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        <div>
          <div className="mb-1.5 font-label-md text-label-md font-bold text-on-surface">{t('soloText.kindLabel')}</div>
          <div className="flex flex-wrap gap-2">
            {(['fix', 'order', 'cond'] as const).map((k) => (
              <button key={k} type="button" onClick={() => setKind(k)} className={chip(kind === k)}>
                {t(`soloGrammar.kind_${k}`)}
              </button>
            ))}
          </div>
          <p className="mt-1 font-caption text-caption text-on-surface-variant">{t(`soloGrammar.intro_${kind}`)}</p>
        </div>

        <div className="flex flex-wrap gap-2">{selected.map(t=><button type="button" className={chip(true)} key={t.id} onClick={()=>toggle(t.id)}>{t.title} ×</button>)}</div>
        <div className="fg-scroll max-h-80 overflow-y-auto">
          <ChooseFocus label="추가" onChoose={plan=>setPicked(old=>new Set([...old,plan.topic]))}/>
        </div>
        <div>
          <div className="mb-1.5 font-label-md text-label-md font-bold text-on-surface">{t('soloText.countLabel')}</div>
          <div className="flex flex-wrap gap-2">
            {[5, 8, 10, 15].map((n) => (
              <button key={n} type="button" onClick={() => setCount(n)} className={chip(count === n)}>
                {t('soloText.countN', { n })}
              </button>
            ))}
          </div>
        </div>

        {picked.size === 0 ? (
          <p className="rounded-xl bg-surface-container-low px-4 py-3 font-caption text-caption text-on-surface-variant">{t('soloGrammar.pickHint')}</p>
        ) : steps.length === 0 ? (
          <p className="rounded-xl bg-error/10 px-4 py-3 font-caption text-caption text-error">{t('soloGrammar.none')}</p>
        ) : (
          <div className="rounded-xl bg-primary-fixed/25 px-4 py-3">
            <div className="font-label-md text-label-md font-bold text-deep-navy">
              {t('soloGrammar.preview', { name: kindName, count: steps.length, points: picked.size })}
              {available > steps.length && <span className="ml-2 font-caption text-caption font-normal text-on-surface-variant">{t('soloGrammar.moreAvailable', { n: available })}</span>}
            </div>
            <ol className="mt-1.5 list-decimal space-y-0.5 pl-6 font-caption text-caption text-on-surface">
              {steps.slice(0, 4).map((s, i) => {
                if (s.t === 'fixError')
                  return (
                    <li key={i} className="truncate">
                      <span className="text-error line-through">{s.wrong}</span> → <b>{s.right}</b>
                    </li>
                  );
                if (s.t === 'orderWrite')
                  return (
                    <li key={i} className="truncate">
                      {s.ko} → <b>{s.answer}</b>
                    </li>
                  );
                if (s.t === 'condWrite')
                  return (
                    <li key={i} className="truncate">
                      {s.ko} <span className="text-on-surface-variant">({s.conditions.length}{t('soloGrammar.condUnit')})</span> → <b>{s.model}</b>
                    </li>
                  );
                return null;
              })}
            </ol>
            {steps.length > 4 && <div className="mt-0.5 pl-6 font-caption text-caption text-on-surface-variant">… {t('soloText.more', { n: steps.length - 4 })}</div>}
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-full px-5 py-2 font-label-md text-label-md text-on-surface-variant hover:bg-surface-container-low">
            {t('common.cancel')}
          </button>
          <button
            type="button"
            disabled={steps.length === 0}
            onClick={() => setPrinting(true)}
            className="flex items-center gap-1 rounded-full border border-primary px-5 py-2 font-label-md text-label-md text-primary hover:bg-primary/10 disabled:opacity-40"
          >
            <span className="material-symbols-outlined text-[18px]">print</span>
            {t('soloText.printOnly')}
          </button>
          <button
            type="button"
            disabled={steps.length === 0}
            onClick={() => onCreate(steps)}
            className="rounded-full bg-primary px-6 py-2 font-label-md text-label-md text-on-primary shadow-sm hover:bg-primary-container disabled:opacity-40"
          >
            {t('soloText.create')}
          </button>
        </div>
      </div>
      {printing && <SoloPrintModal steps={steps} title={lessonName} onClose={() => setPrinting(false)} />}
    </div>
  );
}
