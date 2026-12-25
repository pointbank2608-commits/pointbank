import './ox-play.css';
import {useGameHistorySnapshot, useGameHistoryEffect, useGameHistoryState} from '../context/GameHistoryContext';
import { usePictureWordDeck } from './PictureWordTurn';
import {useMemo} from 'react';
import { useTranslation } from 'react-i18next';
import GameFitText from './GameFitText';
import type { TrueFalseStatement } from '../lib/types';
import { playSfx, useGameSfx, useStepSounds } from '../lib/gameSfx';

interface Props {
  onContinue?: () => void;
  statements: TrueFalseStatement[];
}

const woodShadow = 'var(--game-wood-shadow, 0 4px 0 #c6a982)';
const pill =
  'game-clay-action px-10 py-3 rounded-full bg-secondary hover:bg-on-secondary-container text-on-secondary font-title-md text-title-md shadow-sm transition-colors';

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export default function TrueFalse({ statements: sourceStatements, onContinue }: Props) {
 /* game-history-adapter */
 useGameHistorySnapshot('src/components/TrueFalse.tsx:TrueFalse',()=>({state:{order,pos,selected,score},refs:{}}),(snapshot,elapsed)=>{setOrder(()=>snapshot.state.order);setPos(()=>snapshot.state.pos);setSelected(()=>snapshot.state.selected);setScore(()=>snapshot.state.score);void elapsed;});

  const { t, i18n } = useTranslation();
  const deck = usePictureWordDeck();
  const questions = useMemo(() => deck.map(row => ({ ...row, decoy: (row.correctIndex + 1) % row.choices.length })), [deck]);
  const statements = useMemo(() => questions.length ? questions.map((row, index) => ({ id: row.id, text: '', isTrue: index % 2 === 0, explanation: row.choices[row.correctIndex] })) : sourceStatements, [questions, sourceStatements]);
  const [order, setOrder] = useGameHistoryState<number[]>("app/src/components/TrueFalse.tsx:TrueFalse:order",() => shuffle(statements.map((_, i) => i)));
  const [pos, setPos] = useGameHistoryState("app/src/components/TrueFalse.tsx:TrueFalse:pos",0);
  const [selected, setSelected] = useGameHistoryState<boolean | null>("app/src/components/TrueFalse.tsx:TrueFalse:selected",null);
  const [score, setScore] = useGameHistoryState("app/src/components/TrueFalse.tsx:TrueFalse:score",0);
  const statementKey = statements.map((s) => s.id).join(',');

  useGameHistoryEffect(() => {
    setOrder(shuffle(statements.map((_, i) => i)));
    setPos(0);
    setSelected(null);
    setScore(0);
  }, [statementKey], false, "app/src/components/TrueFalse.tsx:effect1");

  const sfx = useGameSfx('truefalse');
  useStepSounds(pos, statements.length > 0 && pos >= order.length, undefined, sfx.finish);

  if (statements.length === 0) {
    return (
      <div className="rounded-xl border-2 border-dashed border-outline-variant px-5 py-12 text-center text-on-surface-variant">
        <span className="tf-mark tf-mark-o mx-auto mb-3" />
        <div className="font-body-md text-body-md">{t('gameTrueFalse.needStatements')}</div>
      </div>
    );
  }

  if (order.length === 0) {
    return null;
  }

  const finished = pos >= order.length;

  function restart() {
    setOrder(shuffle(statements.map((_, i) => i)));
    setPos(0);
    setSelected(null);
    setScore(0);
  }

  function selectAnswer(answer: boolean) {
    if (selected !== null || finished) return;
    const current = statements[order[pos]];
    if (!current) return;
    setSelected(answer);
    playSfx(answer === current.isTrue ? sfx.correct : sfx.wrong);
    if (answer === current.isTrue) setScore((s) => s + 1);
  }

  function next() {
    setPos((p) => p + 1);
    setSelected(null);
  }

  if (finished) {
    return (
      <div className="flex flex-col items-center pt-3 pb-2">
        <div
          className="mb-6 w-[min(360px,92%)] px-2 py-2 text-center"
          style={{
            borderRadius: 22,
            background: 'var(--game-wood, linear-gradient(115deg, #f3e3c8, #e9d0ac))',
            boxShadow: woodShadow,
          }}
        >
          <div
            className="px-4 py-5"
            style={{
              borderRadius: 16,
              background: 'var(--game-paper, #fffdf6)',
              boxShadow: 'var(--game-paper-shadow, inset 0 1px 0 #fff)',
            }}
          >
            <div className="mb-2 font-title-md text-title-md text-deep-navy">{t('gameTrueFalse.finishedTitle')}</div>
            <div className="font-display-lg text-[40px] tabular-nums text-deep-navy">
              {t('gameTrueFalse.scoreLabel', { score, total: order.length })}
            </div>
          </div>
        </div>
        <button onClick={onContinue ?? restart} className={pill}>
          {t(onContinue ? 'solo.next' : 'gameTrueFalse.restartButton')}
        </button>
      </div>
    );
  }

  const current = statements[order[pos]];
  // 편집 화면에서 문장을 지운 직후 한 프레임 동안은 order 가 아직 옛 길이 기준이라
  // 범위를 벗어날 수 있다 — 위 useEffect 가 재동기화하기 전까지 이 프레임만 건너뛴다.
  if (!current) return null;
  const picture = questions[order[pos]];
  const correctWord = picture?.choices[picture.correctIndex];
  const decoy = picture?.choices[picture.decoy];
  const revealed = selected !== null;
  const gotItRight = selected === current.isTrue;

  if (!onContinue && !picture) {
    const ko = i18n.language.startsWith('ko');
    const answer = current.isTrue ? 'O' : 'X';
    return (
      <div className="ox-play" data-game-contained>
        <div className="ox-pos">{pos + 1} / {order.length}</div>
        <div className="ox-question" data-skin-stage="board">
          <GameFitText text={current.text} maxSize={80} wrapLongWord />
        </div>
        <div className="ox-feedback" role="status">
          {revealed && <strong data-correct={gotItRight}>
            {gotItRight ? t('gameTrueFalse.correctFeedback')
              : ko ? `아쉬워요! 정답은 ${answer}예요.` : `Not quite! The answer is ${answer}.`}
          </strong>}
        </div>
        <div className="ox-choices">
          {[true, false].map(value => (
            <button key={String(value)} type="button" disabled={revealed}
              className={`tf-token ${tokenState(value)}`} data-skin-object="choice"
              onClick={() => selectAnswer(value)}>
              <span className={value ? 'tf-mark tf-mark-o' : 'tf-mark tf-mark-x'} />
              <span className="tf-chip">{t(value ? 'gameTrueFalse.trueLabel' : 'gameTrueFalse.falseLabel')}</span>
              {revealed && value === current.isTrue && (
                <b className="ox-answer">✓{!gotItRight && (ko ? ' 정답' : ' Answer')}</b>
              )}
              {revealed && !gotItRight && value === selected && (
                <b className="ox-pick">{ko ? '내 선택' : 'My choice'}</b>
              )}
            </button>
          ))}
        </div>
        <div className="ox-footer">
          {revealed && !gotItRight && current.explanation?.trim() && (
            <div><b>{t('gameTrueFalse.explanationTitle')}</b> {current.explanation.trim()}</div>
          )}
          {revealed && <button onClick={next} className={pill}>{t('gameTrueFalse.nextButton')}</button>}
        </div>
      </div>
    );
  }

  function tokenState(value: boolean) {
    if (!revealed) return '';
    const isCorrect = value === current.isTrue;
    const isPicked = value === selected;
    if (isCorrect) return 'is-ok';
    if (isPicked) return 'is-no';
    return 'is-dim';
  }

  return (
    <div className="flex flex-col items-center pt-1.5 pb-2">
      <div className="mb-4 rounded-full bg-secondary px-4 py-1 font-title-md text-[14px] font-bold tabular-nums text-on-secondary">
        {pos + 1} / {order.length}
      </div>

      <div
        data-skin-stage="board"
        className="mb-6 w-full max-w-[520px] px-2 py-2"
        style={{
          borderRadius: 22,
          background: 'var(--game-wood, linear-gradient(115deg, #f3e3c8, #e9d0ac))',
          boxShadow: woodShadow,
        }}
      >
        <div
          className="flex min-h-[96px] items-center justify-center px-4 py-4"
          style={{
            borderRadius: 16,
            background: 'var(--game-paper, #fffdf6)',
            boxShadow: 'var(--game-paper-shadow, inset 0 1px 0 #fff)',
          }}
        >
          <div className="w-full min-h-[3em]">
            {picture ? <img data-picture-word src={picture.imageUrl} alt={t('gameWordHoops.askWord')} className="mx-auto max-h-44 max-w-full object-contain" /> : <GameFitText text={current.text} fit="block" />}
          </div>
        </div>
      </div>

      <div className="mb-5 grid w-full max-w-[480px] grid-cols-2 gap-4 sm:gap-8">
        <button
          type="button"
          disabled={revealed}
          onClick={() => selectAnswer(true)}
          data-skin-object="choice"
          className={`tf-token ${tokenState(true)}`}
        >
          {!picture && <span className="tf-mark tf-mark-o" />}
          <span className="tf-chip">{picture ? (current.isTrue ? correctWord : decoy) : t('gameTrueFalse.trueLabel')}</span>
        </button>
        <button
          type="button"
          disabled={revealed}
          onClick={() => selectAnswer(false)}
          data-skin-object="choice"
          className={`tf-token ${tokenState(false)}`}
        >
          {!picture && <span className="tf-mark tf-mark-x" />}
          <span className="tf-chip">{picture ? (current.isTrue ? decoy : correctWord) : t('gameTrueFalse.falseLabel')}</span>
        </button>
      </div>

      {revealed && (
        <div className="result-pop flex flex-col items-center gap-4">
          <div
            className="rounded-full px-6 py-2.5 font-title-md text-title-md font-bold text-white shadow-sm"
            style={{ backgroundColor: gotItRight ? '#3dbea8' : '#f28b73', boxShadow: woodShadow }}
          >
            {gotItRight ? t('gameTrueFalse.correctFeedback') : t('gameTrueFalse.wrongFeedback')}
          </div>
          {!gotItRight && current.explanation?.trim() ? (
            <div className="tf-why w-full max-w-[480px] px-2 py-2">
              <div className="tf-why-inner">
                <div className="mb-1 font-caption text-caption font-bold text-on-surface-variant">
                  {t('gameTrueFalse.explanationTitle')}
                </div>
                <div className="text-center font-body-md text-body-md leading-snug text-deep-navy [word-break:keep-all]">
                  {current.explanation.trim()}
                </div>
              </div>
            </div>
          ) : null}
          <button onClick={next} className={pill}>
            {t('gameTrueFalse.nextButton')}
          </button>
        </div>
      )}
    </div>
  );
}
