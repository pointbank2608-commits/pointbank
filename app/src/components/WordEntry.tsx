import { useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { parseTeacherWords } from '../lib/teacherWords';
import { useRecoverableField } from '../lib/useRecoverableField';
import type { FullCardItem } from '../lib/types';

export function WordPreview({cards}: {cards:FullCardItem[]}) {
  const { i18n } = useTranslation();
  const en = i18n.language.startsWith('en');
  if (!cards.length) return null;
  return <div className="my-2 rounded-xl border border-blue-100 bg-white px-3 py-2 text-sm text-deep-navy">
    <strong>{en ? 'Preview' : '단어 · 뜻 미리보기'} ({cards.length})</strong>
    <ol className="mt-1 max-h-32 overflow-y-auto">
      {cards.map((card,i) => <li key={card.id} className="grid grid-cols-[2rem_1fr_1fr] gap-2 border-t border-slate-100 py-1 [overflow-wrap:anywhere]">
        <span className="text-slate-500">{i+1}</span><b>{card.word || '—'}</b><span>{card.meaning || '—'}</span>
      </li>)}
    </ol>
  </div>;
}

export default function WordEntry({onApply, onCancel, label, paired = true, trial = false, busy = false}: {
  onApply:(cards:FullCardItem[])=>void; onCancel:()=>void; label:string;
  paired?:boolean; trial?:boolean; busy?:boolean;
}) {
  const en = useTranslation().i18n.language.startsWith('en');
  const uid = useId();
  const id = trial ? 'trial-input' : uid;
  const [raw,setRaw] = useRecoverableField('teacher-word-input');
  const cards = useMemo(()=>parseTeacherWords(raw),[raw]);
  const [error,setError] = useState('');
  return <form className="w-full min-w-0 text-left text-base text-deep-navy" onSubmit={event=>{
    event.preventDefault();
    const invalid = cards.findIndex(c=>!c.word || (paired && !c.meaning));
    if (invalid !== -1) return setError(en ? 'Check row ' + (invalid+1) + '. Use a tab or | between columns.' : (invalid+1)+'번째 줄을 확인해 주세요. 단어와 뜻 사이에 | 또는 탭을 넣어 주세요.');
    if (cards.length < (paired ? 3 : 1)) return setError(en ? (paired ? 'Enter at least three pairs.' : 'Add a word.') : paired ? '단어와 뜻을 3쌍 이상 넣어 주세요.' : '단어를 입력해 주세요.');
    if (new Set(cards.map(c=>c.word.toLowerCase())).size !== cards.length || (paired && new Set(cards.map(c=>c.meaning.toLowerCase())).size !== cards.length))
      return setError(en ? 'Check for duplicates.' : '중복된 단어'+(paired?'나 뜻':'')+'을 확인해 주세요.');
    onApply(cards);
  }}>
    <label className="block py-2 font-bold" htmlFor={id}>{paired ? (en ? 'Enter at least 3 words and meanings, one pair per line.' : '단어와 뜻을 한 줄에 한 쌍씩 3개 이상 입력해 주세요.') : (en ? 'Enter one word per line.' : '단어를 한 줄에 하나씩 입력해 주세요.')}</label>
    <p className="mb-2 text-sm">{en ? 'Paste two Excel columns or separate a phrase and meaning with | or a comma.' : '엑셀 두 열을 붙여넣거나 영어 뒤에 한 칸 띄고 한글 뜻을 쓰세요. 그 외에는 쉼표나 | 로 구분하세요.'}</p>
    <textarea id={id} autoFocus rows={4} className="block w-full rounded-xl border border-blue-200 bg-white p-3 text-base" value={raw}
      onChange={e=>{setRaw(e.target.value);setError('');}} placeholder={'ice cream 아이스크림\nsoccer ball 축구공\npost office 우체국'}/>
    <WordPreview cards={cards}/>
    {error && <p role="alert" className="font-bold text-error">{error}</p>}
    <div className="flex flex-wrap items-center gap-3 pt-2">
      <button type="submit" disabled={busy} className="min-h-11 rounded-xl bg-primary px-5 font-bold text-white">{label}</button>
      <button type="button" disabled={busy} className="min-h-11 px-2 font-bold" onClick={onCancel}>{en ? 'Back' : '뒤로'}</button>
    </div>
  </form>;
}
