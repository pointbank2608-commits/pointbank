import {useGameHistorySnapshot,useGameHistoryEffect,useGameHistoryClock,captureGameRef,restoreGameRef,useGameHistoryState,useGameHistoryRef} from '../context/GameHistoryContext';
import { usePictureWordTurn } from './PictureWordTurn';

import { useGameSoundOn } from '../lib/gameSfx';
import { useTranslation } from 'react-i18next';
import LotteryMachine, { LOTTERY_FLY_MS } from './LotteryMachine';
import { playMusic } from '../lib/gameMusic';
import type { GameItem, MusicSelection } from '../lib/types';

interface Props {
  pool: GameItem[];
  music?: MusicSelection | null;
  resultSound?: MusicSelection | null;
}

type Phase = 'idle' | 'mixing';

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * 실제 로또·빙고 기계처럼: "섞기"를 누르면 공이 계속 돌아가고, 그 사이 언제든 "뽑기"를
 * 눌러 하나씩 꺼낼 수 있다(기계는 뽑는 동안에도 계속 섞인다) — 뽑힌 것들은 아래에 당첨
 * 번호처럼 계속 쌓인다. 다 뽑으면 기계가 멈추고 버튼이 다시 "섞기"로 바뀌어 새 라운드를
 * 시작할 수 있다. 몇 개만 뽑고 멈춰도 되므로 로또 놀이·빙고 숫자 부르기·상품 추첨 등
 * 어디에든 쓸 수 있다.
 */
export default function OrderPicker({ pool, music, resultSound }: Props) {
 /* game-history-adapter */
 const historyClock=useGameHistoryClock();
 useGameHistorySnapshot('src/components/OrderPicker.tsx:OrderPicker',()=>({state:{phase,order,drawnCount,flying},refs:{timersRef:captureGameRef(timersRef.current)}}),(snapshot,elapsed)=>{setPhase(()=>snapshot.state.phase);setOrder(()=>snapshot.state.order);setDrawnCount(()=>snapshot.state.drawnCount);setFlying(()=>snapshot.state.flying);restoreGameRef(timersRef,snapshot.refs.timersRef,elapsed,false);});

  const pictureTurn = usePictureWordTurn();
  const { t } = useTranslation();
  const [phase, setPhase] = useGameHistoryState<Phase>("app/src/components/OrderPicker.tsx:OrderPicker:phase",'idle');
  const [order, setOrder] = useGameHistoryState<GameItem[] | null>("app/src/components/OrderPicker.tsx:OrderPicker:order",null);
  const [drawnCount, setDrawnCount] = useGameHistoryState("app/src/components/OrderPicker.tsx:OrderPicker:drawnCount",0);
  const [flying, setFlying] = useGameHistoryState("app/src/components/OrderPicker.tsx:OrderPicker:flying",false);
  const timersRef = useGameHistoryRef<ReturnType<typeof historyClock.setTimeout>[]>("app/src/components/OrderPicker.tsx:OrderPicker:timersRef",[]);

  const canMix = pool.length >= 2;
  const drawnList = order ? order.slice(0, drawnCount) : [];
  const remaining = order ? order.length - drawnCount : pool.length;

  // 두 반복음 모두 게임 시계에 연결해 일시정지와 설정 변경을 함께 따른다.
  const soundOn = useGameSoundOn();
  useGameHistoryEffect(() => {
    if (phase !== 'mixing' || !soundOn) return;
    const options = { loop: true, pauseWithGame: true };
    const stopMusic = playMusic(music, options);
    const stopBalls = playMusic({
      kind: 'upload', path: 'lottery-mix.wav', name: 'lottery-mix', url: '/sounds/lottery-mix.wav?v=1',
    }, options);
    return () => { stopBalls(); stopMusic(); };
  }, [phase, soundOn, music], false, "app/src/components/OrderPicker.tsx:effect1");

  function mix() {
    if (!canMix || phase === 'mixing') return;
    timersRef.current.forEach(historyClock.clearTimeout);
    timersRef.current = [];
    setOrder(shuffle(pool));
    setDrawnCount(0);
    setPhase('mixing');
  }

  function drawOne() {
    if (phase !== 'mixing' || flying || !order || drawnCount >= order.length) return;
    const nextCount = drawnCount + 1;
    setFlying(true);
    setDrawnCount(nextCount);
    if (nextCount >= order.length) setPhase('idle');
    playMusic(resultSound);
    const timer = historyClock.setTimeout(() => setFlying(false), LOTTERY_FLY_MS);
    timersRef.current.push(timer);
  }

  if (!canMix) {
    return (
      <div className="border-2 border-dashed border-outline-variant rounded-xl py-12 px-5 text-center text-on-surface-variant">
        <div className="text-4xl mb-2">🎱</div>
        <div className="font-body-md text-body-md">{t('gameOrder.needTwoParticipants')}</div>
      </div>
    );
  }

  const drawReady = phase === 'mixing' && remaining > 0;
  const buttonLabel = drawReady ? t('gameOrder.drawButton') : t('gameOrder.mixButton');

  return (
    <div className="flex w-full flex-col items-center pt-1.5 pb-2">
      <LotteryMachine pool={pool} drawnList={drawnList} flying={flying} active={phase === 'mixing'} />

      <button
        onClick={() => drawReady ? pictureTurn(drawOne) : mix()}
        disabled={flying}
        className="mt-1 px-12 py-3.5 rounded-full bg-secondary hover:bg-on-secondary-container disabled:opacity-60 text-on-secondary font-title-md text-title-md shadow-sm transition-colors"
      >
        {buttonLabel}
      </button>
    </div>
  );
}
