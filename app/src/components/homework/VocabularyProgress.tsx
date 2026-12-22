import type { VocabularyProgress as Progress } from '../../lib/homework/vocabularySchedule';

export default function VocabularyProgress({progress, ended = false, en}: {progress: Progress; ended?: boolean; en: boolean}) {
  if(progress.fixed){
    const {dayNumber,studyDays,new:fresh,review,catchUp=0,unseen,total,confirmed,freshDone,reviewDone,todayDone}=progress;
    const today=fresh+review+catchUp;
    return <span className="block rounded-xl bg-sky-50 px-3 py-2 text-sm text-blue-950">
      {!ended&&today>0&&<strong className="block">
        {en?'Day '+dayNumber+' / '+studyDays:dayNumber+'일차 / '+studyDays+'일'}
        {en?' · New ':' · 새 단어 '}{freshDone}/{fresh}
        {!!review&&<>{en?' · Review ':' · 오답 복습 '}{reviewDone}/{review}</>}
        {!!catchUp&&<>{en?' · Catch up ':' · 밀린 단어 '}{catchUp}</>}
        {en?' · Total today ':' · 오늘 전체 '}{todayDone}/{today}
      </strong>}
      {en?'Practiced ':'연습한 단어 '}{total-unseen} / {total} · {en?'Confirmed ':'두 날 확인 완료 '}{confirmed}
    </span>;
  }
  if (progress.paced) {
    const studied=progress.total-progress.unseen;
    const parts=[
      progress.diagnosis && (en?`Check ${progress.diagnosis}`:`뜻 진단 ${progress.diagnosis}개`),
      progress.new && (en?`${progress.new} new`:`새 단어 ${progress.new}개`),
      progress.review && (en?`Review ${progress.review}`:`복습 ${progress.review}개`),
    ].filter(Boolean);
    return <span className="block rounded-xl bg-sky-50 px-3 py-2 text-sm text-blue-950">
      {!ended && <strong className="block">{en?`Today · ~${progress.expected} min`:`오늘 약 ${progress.expected}분`} · {parts.join(' · ')}</strong>}
      <span className="block">{en?`Practiced ${studied} / ${progress.total} words`:`연습한 단어 ${studied} / ${progress.total}개`}</span>
      {progress.confirmed>0 && <span className="block">{en?`Recalled on two later days: ${progress.confirmed}`:`다른 두 날에 다시 맞힌 단어 ${progress.confirmed}개`}</span>}
    </span>;
  }
  return <span className="block rounded-xl bg-sky-50 px-3 py-2 text-sm text-blue-950">
    <span className="block">{en ? `Confirmed ${progress.confirmed} / ${progress.total} words · ${progress.remaining} still need confirmation`
      : `확인 완료 ${progress.confirmed} / ${progress.total}개 · 확인이 더 필요한 단어 ${progress.remaining}개`}</span>
    {!ended && <span className="block">{en ? `Today: ${progress.new} new words · ${progress.review} review words` : `오늘 새 단어 ${progress.new}개 · 복습 ${progress.review}개`}</span>}
    {ended && progress.remaining > 0 && <span className="block font-bold">{en?'The study period ended. These words are not marked as memorized.':'학습 기간이 끝났어요. 남은 단어는 암기 완료로 처리하지 않았어요.'}</span>}
    {!ended && progress.atRisk && <span className="block font-bold" role="status">{en?'More time may be needed within your daily limit. Ask your teacher to review the goal.':'현재 하루 상한으로는 목표일까지 확인하기 어려워요. 선생님과 기간·범위를 확인해 주세요.'}</span>}
  </span>;
}
