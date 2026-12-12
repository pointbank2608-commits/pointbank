import type { VocabularyProgress as Progress } from '../../lib/homework/vocabularySchedule';

export default function VocabularyProgress({progress, ended = false, en}: {progress: Progress; ended?: boolean; en: boolean}) {
  return <span className="block rounded-xl bg-sky-50 px-3 py-2 text-sm text-blue-950">
    <span className="block">{en ? `Confirmed ${progress.confirmed} / ${progress.total} words · ${progress.remaining} still need confirmation`
      : `확인 완료 ${progress.confirmed} / ${progress.total}개 · 확인이 더 필요한 단어 ${progress.remaining}개`}</span>
    {!ended && <span className="block">{en ? `Today: ${progress.new} new words · ${progress.review} review words` : `오늘 새 단어 ${progress.new}개 · 복습 ${progress.review}개`}</span>}
    {ended && progress.remaining > 0 && <span className="block font-bold">{en?'The study period ended. These words are not marked as memorized.':'학습 기간이 끝났어요. 남은 단어는 암기 완료로 처리하지 않았어요.'}</span>}
    {!ended && progress.atRisk && <span className="block font-bold" role="status">{en?'More time may be needed within your daily limit. Ask your teacher to review the goal.':'현재 하루 상한으로는 목표일까지 확인하기 어려워요. 선생님과 기간·범위를 확인해 주세요.'}</span>}
  </span>;
}
