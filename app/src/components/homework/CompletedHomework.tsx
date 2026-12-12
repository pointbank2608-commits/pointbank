import { useState } from 'react';
import VocabularyProgress from './VocabularyProgress';
import { studentRecordingUrl } from '../../lib/homework/blockApi';
import { useTranslation } from 'react-i18next';
import { activityCountLabel, activityGroups, studentMaterialLabels } from '../../lib/homework/activityGroups';
import type { HwQuestion, HwStudentState } from '../../lib/homework/types';

function submittedText(question: HwQuestion, response: string | null): string {
  if (!response) return '';
  if (question.qtype === 'choice' && /^\d+$/.test(response)) return question.choices?.[Number(response)] ?? response;
  if (question.qtype === 'order') {
    try {
      const words: unknown = JSON.parse(response);
      if (Array.isArray(words) && words.every(word => typeof word === 'string')) return words.join(question.joiner ?? ' ');
    } catch { /* Older submissions may already contain display text. */ }
  }
  return response;
}

function SubmittedRecording({ token, item, en }: {token: string; item: string; en: boolean}) {
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  async function open() {
    setBusy(true);
    setError(false);
    try { setUrl(await studentRecordingUrl(token, item)); }
    catch { setError(true); }
    finally { setBusy(false); }
  }
  if (url) return <audio className="mt-2 w-full" controls autoPlay aria-label={en ? 'My recording' : '내 녹음'} src={url} onError={() => { setUrl(''); setError(true); }} />;
  return <div><button type="button" disabled={busy} onClick={() => void open()} className="min-h-11 rounded-xl border border-sky-200 px-3 font-bold text-blue-700">
    {busy ? '…' : en ? 'Listen to my recording' : '내 녹음 듣기'}</button>
    {error && <p role="alert">{en ? 'Could not open the recording. Please try again.' : '녹음을 열지 못했어요. 다시 눌러 주세요.'}</p>}
  </div>;
}

export default function CompletedHomework({ token, state, onHome }: { token: string; state: HwStudentState; onHome: () => void }) {
  const { i18n } = useTranslation();
  const en = i18n.language.startsWith('en');
  const [wrongOnly, setWrongOnly] = useState(false);
  const graded = state.answers.filter(answer => typeof answer.correct === 'boolean');
  const wrong = graded.filter(answer => answer.correct === false);
  const groups = activityGroups(state.items);
  const materials = studentMaterialLabels(groups,en);
  const wrongItems = new Set(wrong.map(answer => answer.item_id));
  const shownGroups = groups.filter(group => !wrongOnly || group.indices.some(index => wrongItems.has(state.items[index].id)));
  const attempts = new Map(state.item_attempts.map(row => [row.item_id, row]));
  const answers = new Map(state.answers.map(row => [row.item_id + ':' + row.q_index, row]));
  return <main className="mx-auto w-full max-w-2xl space-y-4 p-5">
    <header>
      <p className="font-bold text-[#3b5bdb]">{en ? 'Completed homework' : '완료한 숙제'}</p>
      <h1 className="break-words text-2xl font-bold">{state.title}</h1>
      {state.finished_at && <time dateTime={state.finished_at}>{en ? 'Completed' : '완료일'} · {new Date(state.finished_at).toLocaleDateString(en ? 'en-US' : 'ko-KR')}</time>}
    </header>
    {state.vocabulary && <VocabularyProgress progress={state.vocabulary} ended en={en}/>}
    {graded.length > 0 && <section className="space-y-2">
      <p className="font-bold">{en ? `${graded.length - wrong.length} of ${graded.length} correct` : `${graded.length}문제 중 ${graded.length - wrong.length}문제 정답`}</p>
      <div className="flex gap-2">{[false,true].map(only => <button key={String(only)} type="button" aria-pressed={wrongOnly === only} onClick={() => setWrongOnly(only)}
        className={`min-h-11 rounded-xl border px-4 ${wrongOnly === only ? 'border-blue-500 bg-sky-50' : 'border-sky-100'}`}>
        {only ? (en ? 'Incorrect' : '틀린 문제') : (en ? 'All' : '전체')} {only ? wrong.length : graded.length}
      </button>)}</div>
    </section>}
    {shownGroups.map(group => {
      const itemIds = new Set(group.indices.map(index => state.items[index].id));
      const results = graded.filter(answer => itemIds.has(answer.item_id));
      const correct = results.filter(answer => answer.correct).length;
      return <details key={group.key} className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-sky-100">
      <summary className="min-h-11 cursor-pointer content-center break-words font-bold">{group.title} · {activityCountLabel(state.items[group.indices[0]], group.count, en)}
        {group.materialName && <small className="ml-2 font-normal">{materials.labelFor(group)}</small>}
        {results.length > 0 && <span className="mt-1 block text-sm text-blue-700">{en ? `${correct} of ${results.length} correct` : `${results.length}문제 중 ${correct}문제 정답`}</span>}
      </summary>
      <ul className="space-y-2">
        {group.indices.flatMap(index => {
          const item = state.items[index];
          const attempt = attempts.get(item.id);
          const block = item.config.block;
          if (item.content.questions.length) return item.content.questions.map((q, qi) => {
            const result = answers.get(item.id + ':' + qi);
            if (wrongOnly && result?.correct !== false) return null;
            return <li key={item.id + ':' + qi} className="border-t py-2">
              <strong>{q.prompt || q.speak || q.word || qi + 1}</strong>
              {result && <p>{result.correct === true ? (en ? '✓ Correct' : '✓ 정답') : result.correct === false ? (en ? 'Incorrect' : '오답') : ''} · {en ? 'My answer' : '내 답'} · {submittedText(q, result.response)}</p>}
              {result && result.answer && <p>{en ? 'Answer' : '정답'} · {result.answer}</p>}
            </li>;
          });
          return [<li key={item.id} className="border-t py-2">
            <strong className="whitespace-pre-line break-words">{block?.text || item.title}</strong>
            {block?.translation && <p>{block.translation}</p>}
            {attempt?.finished && <p>{attempt.meta?.recording ? (en ? 'Recording submitted' : '녹음 제출 완료') : (en ? 'Completed' : '수행 완료')}</p>}
            {attempt?.meta?.recording && attempt.meta.recordingCheck && <p>{en ? 'Speech check' : '자동 인식'} · {attempt.meta.recordingCheck === 'matched' ? 'Correct' : attempt.meta.recordingCheck === 'different' ? 'Incorrect' : (en ? 'No recognition result' : '판정 불가')}</p>}
            {attempt?.meta?.recording && <SubmittedRecording token={token} item={item.id} en={en} />}
            {attempt?.meta?.response && <p>{attempt.meta.response}</p>}
            {!!attempt?.meta?.listens && <p>{en ? 'Listens' : '듣기'} · {attempt.meta.listens}</p>}
          </li>];
        })}
      </ul>
    </details>;})}
    <button type="button" onClick={onHome} className="min-h-12 rounded-full bg-sky-100 px-6 font-bold text-deep-navy">{en ? 'Back to completed homework' : '← 완료한 숙제 목록'}</button>
  </main>;
}
