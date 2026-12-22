import { useCallback, useEffect, useState } from 'react';
import VocabularyProgress from '../VocabularyProgress';
import { useTranslation } from 'react-i18next';
import { useToast } from '../../../context/ToastContext';
import { closeHomework, deleteHomework, fetchHomeworkSummary, homeworkUrl, materialWorkloadLabel, teacherErrorKey, type HomeworkOverviewRow, type HomeworkSummary } from '../../../lib/homework';
import type { FullCardItem } from '../../../lib/types';
import { cardFromSnapshot } from '../../../lib/homework/teacherHelpers';
import HomeworkRewardPanel from './HomeworkRewardPanel';
import { ClassMethods, ActivityResult, resultGroups, useBlockRows } from './BlockResults';
import GuidedHomeworkFeedback from './GuidedHomeworkFeedback';
import type { CheckType } from '../../../lib/homework/guided';
import { SpeechResults, speechCounts, SpeechBadges, useSpeechPlayback } from './SpeechResults';
import WatchResults from './WatchResults';
import { loadPublication, recordingOriginals, type RecordingOriginal } from '../../../lib/homework/blockApi';

import SubmissionCalendar, {ScheduleLabel} from './SubmissionCalendar';

const POLL_MS = 15000;

/**
 * 숙제 결과 — 집계는 서버(hw_assignment_summary)가 한다. 분모는 숙제를 낸 그 순간의 대상 학생 수.
 * 위쪽은 반 전체 피드백(완료·평균·방식별 평균·자주 틀린 낱말·반 단위 버튼), 아래는 학생별 카드(점수·활동 목록·오답·버튼).
 * 열려 있는 동안만, 화면이 보일 때만 15초마다 다시 읽는다.
 */
export default function HomeworkResults({
  hw,
  onCalendar,
  onChanged,
  onMakeHomework,
  onPrepareGuided,
  onRecommend,
  onCard,
}: {
  hw: Pick<HomeworkOverviewRow,'id'|'code'|'title'|'closed_at'|'due_at'|'material_workload'>;
  onCalendar:()=>void;
  onChanged: () => void;
  /** 오답으로 숙제 만들기(학생 한 명 또는 반 전체) */
  onMakeHomework: (args: { studentIds?: string[]; cards: FullCardItem[]; title: string }) => void;
  onRecommend: (studentIds: string[]) => void;
  onPrepareGuided: (studentId: string, cards: FullCardItem[], type: CheckType) => void;
  onCard: (studentId: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const { notify } = useToast();
  const [sum, setSum] = useState<HomeworkSummary | null>(null);
  const [legacySchedule,setLegacySchedule]=useState<Pick<HomeworkSummary,'dailySchedule'|'repeated'>>();
  const needsSchedule=!!sum && !sum.startDay;
  useEffect(()=>{
    if (!needsSchedule) return;
    let active=true;
    void loadPublication(hw.id).then(p=>{
      if (active) setLegacySchedule({dailySchedule:p.dailySchedule,repeated:!!p.shortRepeat});
    }).catch(()=>{ /* Keep the existing report available when the schedule can't be read. */ });
    return ()=>{active=false;};
  },[hw.id,needsSchedule]);
  const [err, setErr] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [allWords, setAllWords] = useState(false);
  const block = useBlockRows(hw.id);
  const [expanded,setExpanded]=useState(new Set<string>());
  const playback = useSpeechPlayback();
  const [originals,setOriginals] = useState<Record<string, RecordingOriginal>>({});
  const [originalsFailed,setOriginalsFailed] = useState(false);
  const hasRecording = block.rows.some(row=>!!row.meta.recording || row.meta.speechSkipped);

  useEffect(()=>{
    setOriginals({});
    setOriginalsFailed(false);
    if (!hasRecording) return;
    let active = true;
    void recordingOriginals(hw.id).then(items=>{if(active)setOriginals(items);})
      .catch(()=>{if(active)setOriginalsFailed(true);});
    return ()=>{active=false;};
  },[hw.id,hasRecording]);

  const load = useCallback(async () => {
    try {
      setSum(await fetchHomeworkSummary(hw.id));
      setUpdatedAt(new Date());
      setErr(null);
    } catch (e) {
      setErr(t(teacherErrorKey(e)));
    }
  }, [hw.id, t]);

  useEffect(() => {
    void load();
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load();
    }, POLL_MS);
    return () => window.clearInterval(id);
  }, [load]);

  if (err) return <p className="border-t border-outline-variant/40 p-4 text-base text-error">{err}</p>;
  if (!sum) return <p className="border-t border-outline-variant/40 p-4 text-base text-on-surface-variant">{t('common.loading')}</p>;

  const schedule=sum.startDay ? sum : legacySchedule;
  const stripRows = block.rows.filter(row=>!(row.student_id && row.finished && (row.meta.recording || row.meta.speechSkipped)));
  const totalQ = sum.items.reduce((n, it) => n + it.count, 0);
  const done = sum.students.filter((s) => s.status === 'done');
  const notDone = sum.students.filter((s) => s.status !== 'done' && !s.archived);
  const classCards = sum.class_wrong_words.map((w, i) => cardFromSnapshot(w.word, w.card, i)).filter((c): c is FullCardItem => !!c);
  const cardsFor = (words: string[]) => {
    const set = new Set(words.map((w) => w.toLowerCase()));
    return classCards.filter((c) => set.has(c.word.toLowerCase()));
  };
  // 제출을 마친 학생들의 평균 정답률
  const gradedQuestions = done.reduce((n, s) => n + (s.submitted_total ?? totalQ), 0);
  const avgPct = gradedQuestions > 0 ? Math.round((100 * done.reduce((n, s) => n + s.correct, 0)) / gradedQuestions) : null;

  const reminder = t('studentHw.reminderMessage', {
    names: notDone.map((s) => s.name).join(', '),
    title: hw.title || t('studentHw.defaultTitle'),
    url: homeworkUrl(hw.code),
  });

  const pill = (status: string) =>
    status === 'done' ? 'bg-emerald-100 text-emerald-800' : status === 'doing' ? 'bg-amber-100 text-amber-800' : 'bg-surface-container-high text-on-surface-variant';
  const small = 'flex min-h-11 items-center gap-1 rounded-full px-3 text-sm font-bold';
  const stat = 'rounded-xl bg-white px-4 py-2 text-center';

  return (
    <div data-tour="report" data-assignment={hw.id} className="space-y-4 border-t border-outline-variant/40 p-4">
      {/* 1. 반 전체 피드백 */}
      <section className="space-y-3 rounded-2xl bg-primary/5 p-4" aria-label="반 전체 피드백">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-bold text-deep-navy">반 전체 피드백</h3>
            {schedule && <ScheduleLabel en={i18n.language.startsWith('en')} mode={schedule.dailySchedule} repeated={schedule.repeated}/>}
          </div>
          {updatedAt && (
            <span className="flex items-center gap-1 text-sm text-on-surface-variant" aria-live="polite">
              <span className="material-symbols-outlined text-[16px]">sync</span>
              {t('studentHw.autoRefresh', { time: updatedAt.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) })}
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <div className={stat}>
            <div className="text-xl font-bold tabular-nums">{done.length}/{sum.target_count}</div>
            <div className="text-xs text-on-surface-variant">완료</div>
          </div>
          <div className={stat}>
            <div className="text-xl font-bold tabular-nums">{avgPct === null ? '–' : `${avgPct}%`}</div>
            <div className="text-xs text-on-surface-variant">일반 학습 평균 정답률</div>
          </div>
          <div className={stat}>
            <div className="text-xl font-bold tabular-nums">{hw.material_workload
              ? materialWorkloadLabel(hw.material_workload, i18n.language.startsWith('en'))
              : <>{sum.items.length}<span className="text-sm font-normal text-on-surface-variant"> / {totalQ}문제</span></>}</div>
            <div className="text-xs text-on-surface-variant">활동</div>
          </div>
        </div>

        <button type="button" className={small+' border border-blue-200 bg-white text-primary'} onClick={onCalendar}>
          <span className="material-symbols-outlined" aria-hidden>calendar_month</span>
          {i18n.language.startsWith('en')?'Open homework calendar':'숙제 달력 보기'}
        </button>
        {sum.startDay && <SubmissionCalendar key={hw.id} summary={sum} en={i18n.language.startsWith('en')}/>}
        <ClassMethods rows={stripRows} material={!!hw.material_workload} />
        {block.error && <p role="status" className="text-sm text-error">{block.error}</p>}

        {sum.class_wrong_words.length > 0 && (
          <div className="space-y-1">
            <div className="text-sm font-bold text-on-surface-variant">{t('studentHw.classWrongWords')}</div>
            <div className="flex flex-wrap gap-1.5">
              {sum.class_wrong_words.slice(0, allWords ? 40 : 8).map((w) => (
                <span key={w.word} className="rounded-full bg-error-container/60 px-3 py-1 text-base text-on-error-container">
                  {w.word} <b>×{w.count}</b>
                </span>
              ))}
              {sum.class_wrong_words.length > 8 && (
                <button type="button" onClick={() => setAllWords((v) => !v)} className="rounded-full border border-outline-variant px-3 py-1 text-sm font-bold text-on-surface-variant">
                  {allWords ? '접기' : `+${Math.min(sum.class_wrong_words.length, 40) - 8} 더 보기`}
                </button>
              )}
            </div>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {classCards.length >= 2 && (
            <button type="button" className={`${small} bg-primary px-4 text-on-primary`} onClick={() => onMakeHomework({ cards: classCards.slice(0, 20), title: t('studentHw.classReviewTitle') })}>
              <span className="material-symbols-outlined text-[18px]">group_work</span>
              {t('studentHw.makeClassReview')}
            </button>
          )}
          <button
            type="button"
            className={`${small} border border-outline-variant bg-white px-4 text-on-surface`}
            onClick={() => onRecommend(sum.students.filter((s) => !s.archived && s.status !== 'none').map((s) => s.student_id))}
          >
            <span className="material-symbols-outlined text-[18px]">auto_awesome</span>
            {t('studentHw.checkRecommend')}
          </button>
          {notDone.length > 0 && !hw.closed_at && (
            <button
              type="button"
              className={`${small} border border-outline-variant bg-white px-4 text-on-surface`}
              onClick={() =>
                void navigator.clipboard.writeText(reminder).then(
                  () => notify(t('studentHw.copiedReminder', { count: notDone.length })),
                  () => notify(t('studentHw.copyFailed'), 'error'),
                )
              }
            >
              <span className="material-symbols-outlined text-[18px]">notifications</span>
              {t('studentHw.copyReminder', { count: notDone.length })}
            </button>
          )}
        </div>
      </section>

      {playback.player}
      {playback.error && <p role="alert" className="text-error">{playback.error}</p>}
      <HomeworkRewardPanel assignmentId={hw.id} summary={sum} onGiven={() => void load()} />
      <WatchResults assignmentId={hw.id} itemTitles={new Map(sum.items.map((it) => [it.id, it.title]))} />

      {/* 2. 학생별 결과·피드백 */}
      <section className="space-y-2" aria-label="학생별 결과">
        <h3 className="text-lg font-bold text-deep-navy">학생별 결과</h3>
        {sum.students.map(s=>{
          const rows=block.rows.filter(r=>r.student_id===s.student_id);
          const {completed,total,activities,recordings}=resultGroups(rows);
          const counts=speechCounts(recordings);
          const ready=recordings.some(r=>r.finished && r.meta.recording);
          const open=expanded.has(s.student_id);
          const toggle=()=>{
            if(open && recordings.some(r=>r.meta.recording && [playback.playing,playback.loading].includes(r.meta.recording))) playback.pause();
            setExpanded(previous=>{
              const next=new Set(previous);
              if(next.has(s.student_id)) next.delete(s.student_id); else next.add(s.student_id);
              return next;
            });
          };
          const questions=s.submitted_total ?? totalQ;
          const feedback=rows.filter(r=>r.check_type).map(row=>row.meta.speech?.manual
            ? {...row,meta:{...row.meta,review:'reviewed'}} : row);
          return <article key={s.student_id} className="min-w-0 space-y-3 rounded-2xl border border-blue-100 bg-white p-3 text-deep-navy sm:p-4">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <button type="button" className="text-lg font-bold hover:text-primary disabled:cursor-default"
                disabled={!total} aria-expanded={open} onClick={toggle}>{s.name}</button>
              {s.archived && <span className="text-xs">({t('studentHw.archived')})</span>}
              <span className={'rounded-full px-2.5 py-1 text-sm font-bold '+pill(s.status)}>{s.status==='none' && !i18n.language.startsWith('en')?'미제출':t('studentHw.status_'+s.status)}</span>
              <span className="text-sm text-on-surface-variant">{s.rewarded?t('studentHw.rewarded'):s.rewarded===false?'포인트 미지급':'포인트 —'}</span>
              {total>0 && <button type="button" aria-expanded={open} aria-label={s.name+(open?' 학생 접기':' 학생 보기')}
                className="ml-auto inline-flex items-center gap-1 rounded-xl border border-blue-200 px-3 py-2 text-sm font-bold text-primary hover:bg-primary hover:text-white aria-expanded:bg-primary aria-expanded:text-white"
                onClick={toggle}>{open?'접기':'학생 보기'}<span className="material-symbols-outlined" aria-hidden>{open?'expand_less':'chevron_right'}</span></button>}
            </div>
            {s.vocabulary && <VocabularyProgress progress={s.vocabulary} ended={s.vocabularyEnded} en={i18n.language.startsWith('en')}/>}
            {s.status==='done' && !open && (questions>0 || ready) && <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm font-bold">
              {questions>0 && <span>일반 학습 정답률　{Math.round(100*s.correct/questions)}%</span>}
              {ready && <><span>말하기 정답률　{counts.rate}</span><SpeechBadges counts={counts}/></>}
            </div>}
            {open && <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-bold">학습 결과</h4>
                <span className="text-sm"><b className="text-primary">{completed} / {total}개</b> 활동 완료</span>
              </div>
              <div className="divide-y divide-sky-100">
                <div className="grid grid-cols-[minmax(0,1fr)_30%_1.5rem] gap-1 rounded-lg bg-blue-50 px-3 py-1.5 text-sm font-bold"><span>활동</span><span>결과</span></div>
                {activities.map(group=><ActivityResult key={group[0].item_id} group={group}
                  showSource={activities.some(g=>g!==group && g[0].title===group[0].title)}
                  onReviewed={()=>void block.load()} onError={m=>notify(m,'error')}/>)}
                {recordings.length>0 && <SpeechResults name={s.name} originals={originals} originalsFailed={originalsFailed} playback={playback}
                  rows={recordings} reload={block.load}/>}
              </div>
              {feedback.length>0 && <GuidedHomeworkFeedback rows={feedback} done={s.status==='done'} onPrepare={(cards,type)=>onPrepareGuided(s.student_id,cards,type)}/>}
            </div>}
            <div className="flex flex-wrap gap-1">
              {s.wrong_words.length > 0 && !s.archived && (
                <button
                  type="button"
                  className={`${small} bg-secondary-container/60 text-on-surface hover:bg-secondary-container`}
                  onClick={() => onMakeHomework({ studentIds: [s.student_id], cards: cardsFor(s.wrong_words), title: t('studentHw.wrongTitleFor', { name: s.name }) })}
                >
                  <span className="material-symbols-outlined text-[18px]">replay</span>
                  {t('studentHw.makeFromWrong')}
                </button>
              )}
              <button type="button" className={`${small} border border-outline-variant text-on-surface hover:bg-surface-container-low`} onClick={() => onCard(s.student_id)}>
                <span className="material-symbols-outlined text-[18px]">badge</span>
                {t('studentHw.learningCard')}
              </button>
            </div>
          </article>;
        })}
      </section>

      {!hw.closed_at && <p className="text-sm text-on-surface-variant">{i18n.language.startsWith('en')
        ? 'Closing marks unfinished homework as missing and notifies those students and their parents with alerts enabled.'
        : '마감하면 미제출 학생에게 오늘 날짜로 미완료 도장이 찍히고, 알림을 켠 학생과 학부모에게 푸시가 갑니다.'}</p>}
      <div className="flex flex-wrap items-center gap-2 border-t border-outline-variant/30 pt-3">
        <button
          type="button"
          className={`${small} border border-outline-variant px-4 text-on-surface-variant`}
          onClick={() =>
            void closeHomework(hw.id, !hw.closed_at).then(
              () => {
                notify(t(hw.closed_at ? 'studentHw.reopened' : 'studentHw.closedToast'));
                onChanged();
              },
              (e) => notify(t(teacherErrorKey(e)), 'error'),
            )
          }
        >
          <span className="material-symbols-outlined text-[18px]">{hw.closed_at ? 'lock_open' : 'lock'}</span>
          {t(hw.closed_at ? 'studentHw.reopen' : 'studentHw.close')}
        </button>
        {confirmDelete ? (
          <span className="flex flex-wrap items-center gap-2 rounded-xl bg-error-container/40 px-3 py-1.5" role="alert">
            <span className="text-base text-on-error-container">{t(hw.closed_at ? 'studentHw.deleteClosedConfirm' : 'studentHw.deleteConfirm')}</span>
            <button
              type="button"
              className={`${small} bg-error px-4 text-on-error`}
              onClick={() =>
                void deleteHomework(hw.id).then(
                  () => {
                    notify(t('studentHw.deleted'));
                    onChanged();
                  },
                  (e) => notify(t(teacherErrorKey(e)), 'error'),
                )
              }
            >
              {t('studentHw.delete')}
            </button>
            <button type="button" className={`${small} border border-outline-variant px-4`} onClick={() => setConfirmDelete(false)}>
              {t('common.cancel')}
            </button>
          </span>
        ) : (
          <button type="button" className={`${small} px-4 text-error hover:bg-error-container/40`} onClick={() => setConfirmDelete(true)}>
            <span className="material-symbols-outlined text-[18px]">delete</span>
            {t('studentHw.delete')}
          </button>
        )}
      </div>
    </div>
  );
}
