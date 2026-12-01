import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { MATERIAL_TARGETS, WORD_LIST_SHEETS, type MaterialsHandoffState } from '../lib/materialsHandoff';
import type { FullCardItem } from '../lib/types';
import {useAuth} from '../context/AuthContext';

/** 고른 단어를 들고 수업 자료실 4종(플래시카드·워크시트·빙고·메모리 카드)으로 바로 넘어가는 버튼 묶음.
 * 플래시카드가 주 버튼(가장 자주 쓴다), 나머지는 보조 버튼. */
export default function MaterialsLaunchButtons({ words, phonics = false,sourceId,sourceName,kind='word' }: { words: FullCardItem[]; phonics?: boolean;sourceId?:string;sourceName?:string;kind?:'word'|'sentence' }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const {session,academy}=useAuth();

  function go(path: string, tab?: string) {
    const state: MaterialsHandoffState = { materialsWords: words, materialsTab: tab,materialsSourceId:sourceId,materialsSourceName:sourceName,materialsKind:kind,materialsOwnerId:session?.user.id,materialsAcademyId:academy?.id };
    navigate(path, { state });
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {sourceId && kind === 'word' && WORD_LIST_SHEETS.map(format => (
        <button key={format} type="button" disabled={!words.length}
          onClick={() => go('/materials/worksheet', format)}
          className="min-h-11 rounded-full border-2 border-primary/40 bg-surface-container-lowest px-4 py-2 font-label-md text-label-md text-primary hover:bg-surface-container-low">
          {t(`wordLists.paper.${format}`)}
        </button>
      ))}
      {phonics && (
        <button
          type="button"
          disabled={words.length === 0}
          onClick={() => navigate('/materials/phonics', { state: { phonicsWordIds: words.map((w) => w.id) } satisfies MaterialsHandoffState })}
          className="flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 font-label-md text-label-md text-on-primary shadow-sm transition-colors hover:bg-primary-container disabled:cursor-not-allowed disabled:opacity-40"
        >
          <span className="material-symbols-outlined text-base">spellcheck</span>
          {t('materials.launch.phonicsWorksheet')}
        </button>
      )}
      {MATERIAL_TARGETS.map((target) => (
        <button
          key={target.id}
          type="button"
          disabled={words.length === 0}
          onClick={() => go(target.path)}
          className={`flex items-center gap-1.5 rounded-full px-4 py-2 font-label-md text-label-md shadow-sm transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
            target.primary && !phonics
              ? 'bg-primary text-on-primary hover:bg-primary-container'
              : 'border-2 border-primary/40 bg-surface-container-lowest text-primary hover:bg-surface-container-low'
          }`}
        >
          <span className="material-symbols-outlined text-base">{target.icon}</span>
          {t(target.labelKey)}
        </button>
      ))}
    </div>
  );
}
