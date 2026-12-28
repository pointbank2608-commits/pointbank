import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import WordHoops from '../WordHoops';
import DriverRace from '../DriverRace';
import type { MatchPair } from '../../lib/types';
import type { LiveStudentState } from '../../lib/liveQuiz';
import { materialQuestions, prepareSeries } from '../../lib/liveParty';

type Props = { game: 'hoops' | 'race'; words: MatchPair[] };

// A local round for the existing driver view. No live room, RPCs or saved answers.
function RaceTrial({ words, replay }: Pick<Props, 'words'> & { replay: () => void }) {
  const en = useTranslation().i18n.language.startsWith('en');
  const [questions] = useState(() => prepareSeries(
    [{ game: 'race', source: 'demo', count: words.length, seconds: 20 }],
    new Map([['demo', materialQuestions({
      category: 'word', label: 'demo', id: 'demo', count: words.length,
      rows: words.map(w => [w.left, w.right]),
    })]]),
  ));
  const [round, setRound] = useState(() => ({ index: 0, started: Date.now(), score: 0, streak: 0 }));
  const [now, setNow] = useState(round.started);
  const [answer, setAnswer] = useState<{ choice: number | null; time: number } | null>(null);
  const q = questions[round.index];
  const deadline = round.started + (q.seconds ?? 20) * 1000;
  const correct = answer?.choice === q.correctIndex;
  const score = round.score + (correct ? q.points! : 0);
  const streak = correct ? round.streak + 1 : 0;
  const last = round.index === questions.length - 1;
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    if (answer) {
      const advance = window.setTimeout(() => {
        if (last) {
          setFinished(true);
          return;
        }
        const start = Date.now();
        setRound({ index: round.index + 1, started: start, score, streak });
        setNow(start);
        setAnswer(null);
      }, 2500);
      return () => clearTimeout(advance);
    }
    const timer = window.setInterval(() => {
      const time = Date.now();
      setNow(time);
      if (time >= deadline) setAnswer(prev => prev ?? { choice: null, time: deadline });
    }, 200);
    return () => clearInterval(timer);
  }, [round.index, deadline, answer, score, streak, last]);

  if (finished) return <div className="trial-finish" role="status">
    <strong>{en ? 'Race complete!' : '레이싱 완료!'}</strong>
    <p>{score} / 1,000{en ? ' points' : '점'}</p>
    <button type="button" onClick={replay}>{en ? 'Play again' : '다시 하기'}</button>
  </div>;

  const state: LiveStudentState = {
    title: '3D 레이싱', nickname: en ? 'Teacher' : '선생님', phase: answer ? 'reveal' : 'question',
    q_index: round.index, q_count: questions.length, question: q,
    started_at: new Date(round.started).toISOString(), server_now: new Date(now).toISOString(),
    players: 1, rank: 1, score,
    race: {
      grid: [{ slot: 0, me: true, rank: 1, score }], streak,
      pickedMs: answer ? answer.time - round.started : null,
    },
    my_answer: answer && answer.choice !== null ? {
      choice: answer.choice, text: null, correct, points: score - round.score, buzz_order: null,
    } : null,
  };
  return <DriverRace state={state} now={now} pending={null} error={null} onPick={choice => {
    const time = Date.now();
    setAnswer(prev => prev ?? { choice: time < deadline ? choice : null, time });
  }}/>;
}

export default function TrialBoard({ game, words }: Props) {
  const [run, setRun] = useState(0);
  const replay = () => setRun(n => n + 1);
  return game === 'hoops'
    ? <WordHoops key={run} pairs={words} shots={words.length} mode="meaning" rule="race" teams={1} seconds={60} onContinue={replay}/>
    : <RaceTrial key={run} words={words} replay={replay} />;
}
