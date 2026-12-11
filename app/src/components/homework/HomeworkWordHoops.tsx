import { useId, useState, type CSSProperties } from 'react';
import { Ball, HoopBack, HoopFront, css } from '../WordHoopsCourt';
import { pointsForTry } from '../../lib/wordHoops';
import type { HwQuestion } from '../../lib/homework/types';
import type { AnswerResult } from './runnerTypes';

export default function HomeworkWordHoops({ question, round, total, baskets, en, disabled, result, onAnswer }: {
  question: HwQuestion; round: number; total: number; baskets: number; en: boolean;
  disabled: boolean; result: AnswerResult | null; onAnswer: (answer: string) => void;
}) {
  const [picked, setPicked] = useState<number>();
  const id = useId();
  const choices = question.choices ?? [];
  const numbered = choices.some(word => [...word].length > 8);
  const hit = result?.correct == null ? null : result.correct ? 'good' : 'miss';
  const shoot = (index: number) => { if (!disabled) { setPicked(index); onAnswer(String(index)); } };
  return <section className="mx-auto flex w-full min-w-0 max-w-lg flex-col gap-2 px-3 py-3 text-deep-navy">
    <style>{css}</style>
    <div className="flex items-center justify-between rounded-xl bg-deep-navy px-4 py-2 font-bold text-white">
      <span>{en ? 'Shot' : '슛'} {round} / {total}</span>
      <span>{baskets * pointsForTry(1)}{en ? ' pts' : '점'}</span>
    </div>
    <p className="text-center">{en ? 'Tap the ball with the matching word.' : '뜻에 맞는 단어의 공을 눌러 슛하세요.'}</p>
    <h2 className="text-center text-2xl font-bold [overflow-wrap:anywhere]">{question.prompt}</h2>
    <div className="mx-auto w-full max-w-[min(31rem,80svh)] overflow-hidden rounded-2xl border-2 border-amber-700 [container-type:inline-size]">
      <div className="relative h-[79cqw] overflow-hidden bg-[linear-gradient(to_bottom,#a9cfb2_0%_48%,#eacb90_48%_50%,#d6a65c_50%)]">
        <div className="absolute inset-x-0 -top-[31cqw]" style={{ '--u': '1cqw' } as CSSProperties}>
          <HoopBack /><HoopFront hit={hit} k={round} />
          {choices.map((word, index) => <Ball key={index} label={numbered ? String(index+1) : word}
            accessibleLabel={word} index={index} count={choices.length} removed={false} disabled={disabled}
            anim={index===picked && hit ? hit==='good' ? 'hit' : 'miss' : null}
            onPick={()=>shoot(index)} gradId={id+'-ball-'+index} />)}
        </div>
      </div>
    </div>
    {numbered && <div className="grid gap-2">{choices.map((word,index)=><button type="button" key={index}
      disabled={disabled} onClick={()=>shoot(index)}
      className="flex min-h-12 items-center gap-3 rounded-xl border bg-white px-4 py-2 text-left font-bold">
      <span className="rounded-full bg-orange-100 px-2">{index+1}</span><span className="min-w-0 [overflow-wrap:anywhere]">{word}</span>
    </button>)}</div>}
  </section>;
}
