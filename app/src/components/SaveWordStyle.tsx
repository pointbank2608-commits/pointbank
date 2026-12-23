import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { LessonSlide } from '../lib/types';
import { saveStyle, styleFromLesson, supportsWordStyle } from '../lib/lessonStyles';
import { useToast } from '../context/ToastContext';

export default function SaveWordStyle({ scope, slides, minutes, onSaved }: {
  scope: string; slides: LessonSlide[]; minutes?: number; onSaved?: () => void;
}) {
  const [name, setName] = useState<string | null>(null);
  const { i18n } = useTranslation();
  const ko = i18n.language.startsWith('ko');
  const { notify } = useToast();
  if (!supportsWordStyle(slides)) return null;

  function save() {
    if (!name?.trim()) return;
    const style = styleFromLesson(name, '', slides);
    style.targetMinutes = minutes;
    if (!saveStyle(scope, style)) {
      notify(ko ? '이 브라우저에 저장하지 못했어요.' : 'Could not save to this browser.', 'error');
      return;
    }
    setName(null);
    onSaved?.();
    notify(ko ? '다음 단어 수업에서 이 스타일을 선택할 수 있어요.' : 'Style saved for future vocabulary lessons.');
  }

  return name === null ? (
    <button type="button" className="min-h-11 rounded-full border border-primary px-4 text-sm font-bold text-primary" onClick={() => setName('')}>
      {ko ? '수업 스타일 저장' : 'Save lesson style'}
    </button>
  ) : (
    <div className="w-full space-y-2 rounded-xl bg-surface-container-low p-3 text-sm">
      <p>{ko ? '단어와 문항은 빼고 활동 순서와 설정을 이 브라우저에 저장합니다. 최근 30개까지 보관해요.' : 'Keep the order and settings without the words or questions. Up to 30 styles on this browser.'}</p>
      <div className="flex flex-wrap items-center gap-2">
        <input autoFocus maxLength={48} aria-label={ko ? '스타일 이름' : 'Style name'} value={name}
          onChange={e => setName(e.target.value)} placeholder={ko ? '예) 게임 먼저, 퀴즈로 마무리' : 'Style name'}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (!e.nativeEvent.isComposing) save(); } }}
          className="min-h-11 min-w-0 grow rounded-lg border border-outline-variant bg-white px-3" />
        <button type="button" disabled={!name.trim()} className="min-h-11 font-bold text-primary disabled:opacity-50" onClick={save}>{ko ? '스타일 저장' : 'Save style'}</button>
        <button type="button" className="min-h-11" onClick={() => setName(null)}>{ko ? '취소' : 'Cancel'}</button>
      </div>
    </div>
  );
}
