import {useGameHistorySnapshot, useGameHistoryEffect, useGameHistoryState} from '../context/GameHistoryContext';
import { usePictureWordTurn } from './PictureWordTurn';
import {useNativeGameTurn} from '../context/GameTurnContext';
import {forwardRef, useImperativeHandle, useLayoutEffect, useRef} from 'react';
import { useTranslation } from 'react-i18next';
import './tic-board.css';
import { useGamePlay } from './GameThemeFrame';
import { playMusic } from '../lib/gameMusic';
import { colorFor } from '../lib/wheel';
import type { GameItem, MusicSelection, UndoHandle } from '../lib/types';

interface Props {
  items: GameItem[];
  /** true면 오른쪽에 항목 개수 조절 + 이름 수정 목록 패널을 보여준다(선생님용 실제 플레이 화면에서만). */
  editable?: boolean;
  onEditItem?: (id: string, label: string) => void;
  /** 상단 이름 표시/수정 + 항목 개수 +/- 툴바. GameThemeFrame 안(전체화면 포함)에서도
   * 보이도록 TicTacToe 자체에 둔다. */
  templateName?: string;
  onRenameTemplate?: (name: string) => void;
  onAddItem?: () => void;
  onRemoveItem?: (itemId?: string) => void;
  /** 칸에 말을 놓을 때마다 울리는 효과음. */
  placeSound?: MusicSelection | null;
}

type Team = 'blue' | 'red';
type Mark = Team | null;

const BOARD_SRC = '/skins/tic-board.png';
const LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

/** 항목이 9개보다 많으면 무작위 9개만, 적으면 부족한 만큼 반복해서 판을 채운다. */
function pickBoardItems(items: GameItem[]): GameItem[] {
  if (items.length === 0) return [];
  const pool = [...items];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return Array.from({ length: 9 }, (_, i) => pool[i % pool.length]);
}

function winningLine(marks: Mark[]) {
  for (const line of LINES) {
    const [a,b,c] = line;
    if (marks[a] && marks[a] === marks[b] && marks[b] === marks[c]) return line;
  }
  return null;
}

/**
 * 틱택토. 등록한 단어를 3×3 판에 올려 두고, 두 팀이 번갈아 칸을 차지한다.
 */
const TicTacToe = forwardRef<UndoHandle, Props>(function TicTacToe(
  { items, editable, onEditItem, templateName, onRenameTemplate, onAddItem, onRemoveItem, placeSound },
  ref,
) {
 /* game-history-adapter */
 useGameHistorySnapshot('src/components/TicTacToe.tsx:TicTacToe',()=>({state:{board,marks,turn,prevSnapshot},refs:{}}),(snapshot,elapsed)=>{setBoard(()=>snapshot.state.board);setMarks(()=>snapshot.state.marks);setTurn(()=>snapshot.state.turn);setPrevSnapshot(()=>snapshot.state.prevSnapshot);void elapsed;});

  const pictureTurn = usePictureWordTurn();
  const { t,i18n } = useTranslation();
  const { itemsHidden } = useGamePlay();
  const [board, setBoard] = useGameHistoryState<GameItem[]>("app/src/components/TicTacToe.tsx:TicTacToe:board",() => pickBoardItems(items));
  const [marks, setMarks] = useGameHistoryState<Mark[]>("app/src/components/TicTacToe.tsx:TicTacToe:marks",() => Array(9).fill(null));
  const [turn, setTurn] = useGameHistoryState<Team>("app/src/components/TicTacToe.tsx:TicTacToe:turn",'blue');
  const [prevSnapshot, setPrevSnapshot] = useGameHistoryState<{ marks: Mark[]; turn: Team } | null>("app/src/components/TicTacToe.tsx:TicTacToe:prevSnapshot",null);
  const [itemDrafts, setItemDrafts] = useGameHistoryState<Record<string, string>>("app/src/components/TicTacToe.tsx:TicTacToe:itemDrafts",{});
  const [editingTemplateName, setEditingTemplateName] = useGameHistoryState("app/src/components/TicTacToe.tsx:TicTacToe:editingTemplateName",false);
  const [templateNameDraft, setTemplateNameDraft] = useGameHistoryState("app/src/components/TicTacToe.tsx:TicTacToe:templateNameDraft",'');
  const line = winningLine(marks);
  const winner = line ? marks[line[0]] : null;
  const grid = useRef<HTMLDivElement>(null);
  // Measure all labels in the smaller space available under a mark, even before claiming.
  useLayoutEffect(()=>{
    const el=grid.current;
    if(!el) return;
    const labels=Array.from(el.querySelectorAll<HTMLElement>('.tic-text'));
    const fit=()=>{
      let low=1, high=el.clientWidth*.082;
      for(let step=0;step<10;step++){
        const mid=(low+high)/2;
        el.style.setProperty('--tic-size',mid+'px');
        if(labels.some(label=>label.scrollHeight>label.clientHeight+1||label.scrollWidth>label.clientWidth+1)) high=mid;
        else low=mid;
      }
      el.style.setProperty('--tic-size',low+'px');
    };
    fit();
    const observer=new ResizeObserver(fit);
    observer.observe(el);
    document.fonts.addEventListener('loadingdone',fit);
    return ()=>{observer.disconnect();document.fonts.removeEventListener('loadingdone',fit)};
  },[board,items.length]);
  const isDraw = !winner && marks.every((m) => m !== null);
  const teamLabel = (team: Team) => t('gameTicTacToe.' + (team === 'blue' ? 'teamBlue' : 'teamRed'));
  const english=i18n.language.startsWith('en');
  useNativeGameTurn({current:teamLabel(winner||turn),next:winner?(english?'Game over':'게임 종료'):teamLabel(turn==='blue'?'red':'blue'),
    title:winner?(english?'Winning team':'승리 팀'):undefined,index:turn==='blue'?0:1,total:2,enabled:items.length>0&&!isDraw});

  useGameHistoryEffect(() => {
    setItemDrafts(Object.fromEntries(items.map((i) => [i.id, i.label])));
  }, [items], false, "app/src/components/TicTacToe.tsx:effect1");

  function handleItemDraftChange(id: string, value: string) {
    setItemDrafts((prev) => ({ ...prev, [id]: value }));
  }

  function commitItemDraft(id: string) {
    const value = (itemDrafts[id] ?? '').trim();
    if (value) onEditItem?.(id, value);
  }

  function startEditTemplateName() {
    setTemplateNameDraft(templateName ?? '');
    setEditingTemplateName(true);
  }

  function commitTemplateNameEdit() {
    const trimmed = templateNameDraft.trim();
    setEditingTemplateName(false);
    if (trimmed && trimmed !== templateName) onRenameTemplate?.(trimmed);
  }

  function newRound() {
    setBoard(pickBoardItems(items));
    setMarks(Array(9).fill(null));
    setTurn('blue');
    setPrevSnapshot(null);
  }

  function claim(index: number) {
    if (winner || isDraw || marks[index]) return;
    setPrevSnapshot({ marks, turn });
    const next = [...marks];
    next[index] = turn;
    setMarks(next);
    setTurn(turn === 'blue' ? 'red' : 'blue');
    playMusic(placeSound);
  }

  useImperativeHandle(ref, () => ({
    undo() {
      if (!prevSnapshot) return;
      setMarks(prevSnapshot.marks);
      setTurn(prevSnapshot.turn);
      setPrevSnapshot(null);
    },
  }));

  const pill =
    'px-10 py-3 rounded-full bg-secondary hover:bg-on-secondary-container text-on-secondary font-title-md text-title-md shadow-sm transition-colors';

  if (items.length === 0) {
    return (
      <div className="rounded-xl border-2 border-dashed border-outline-variant px-5 py-12 text-center text-on-surface-variant">
        <img src={BOARD_SRC} alt="" className="mx-auto mb-3 h-20 w-auto" />
        <div className="font-body-md text-body-md">{t('gameTicTacToe.needParticipants')}</div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center pt-1.5 pb-2">
      <div
        className={`flex w-full flex-col items-center gap-6 ${editable ? 'md:flex-row md:items-start md:justify-center' : ''}`}
      >
        <div className={`flex flex-col items-center ${editable && !itemsHidden ? '' : 'w-full'}`}>
          {editable && !itemsHidden && (editingTemplateName ? (
              <input
                autoFocus
                value={templateNameDraft}
                onChange={(e) => setTemplateNameDraft(e.target.value)}
                onBlur={commitTemplateNameEdit}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitTemplateNameEdit();
                  if (e.key === 'Escape') setEditingTemplateName(false);
                }}
                className="mb-2 w-full max-w-[420px] font-headline-lg-mobile text-headline-lg-mobile text-deep-navy bg-surface-container-lowest border border-primary rounded-lg px-2 outline-none text-center"
              />
            ) : (
              <button
                type="button"
                onClick={startEditTemplateName}
                title={t('gameAdmin.renameInlineHint')}
                className="mb-2 max-w-[420px] truncate font-headline-lg-mobile text-headline-lg-mobile text-deep-navy hover:bg-surface-container-lowest rounded-lg px-2 transition-colors"
              >
                {templateName}
              </button>
            ))}
          {editable && !itemsHidden && (
            <div className="mb-3 max-w-[420px] text-center font-caption text-caption text-on-surface-variant">
              {t('gameAdmin.editHintItems')}
            </div>
          )}

      <div className="tic-match" data-game-contained data-won={winner||undefined}>
        <div className="tic-status" data-team={winner||turn} role="status">
          {winner ? t('gameTicTacToe.winMessage',{team:teamLabel(winner)})
            : isDraw ? t('gameTicTacToe.drawMessage') : t('gameTicTacToe.turnLabel',{team:teamLabel(turn)})}
        </div>
        <div ref={grid} className="tic-grid" data-skin-stage="board">
          {board.map((item,i)=><button key={item.id+i} type="button" data-skin-object="cell"
              data-team={marks[i]||undefined} disabled={!!marks[i]||!!winner||isDraw}
              onClick={()=>pictureTurn(()=>claim(i))}>
            {marks[i]&&<span className="tic-mark">{marks[i]==='blue'?'X':'O'}</span>}
            <span className="tic-text"><span>{item.label}</span></span>
          </button>)}
          {line&&<svg className="tic-win" viewBox="0 0 300 300" aria-hidden="true">
            <line x1={line[0]%3*100+50} y1={Math.floor(line[0]/3)*100+30}
              x2={line[2]%3*100+50} y2={Math.floor(line[2]/3)*100+30}/>
          </svg>}
        </div>
        <div className="tic-footer">
          {winner||isDraw ? <button onClick={newRound} className={pill}>{t('gameTicTacToe.playAgainButton')}</button>
            : t('gameTicTacToe.boardHint')}
        </div>
      </div>
        </div>

        {editable && !itemsHidden && (
          <div className="w-full md:w-[260px] md:shrink-0 space-y-3">
            <div className="flex items-center justify-between gap-2 rounded-full bg-surface-container-lowest px-2 py-1.5 shadow-sm">
              <span className="font-label-md text-label-md text-on-surface-variant tabular-nums whitespace-nowrap">
                {t('gameAdmin.itemCountLabel', { count: items.length })}
              </span>
              <button
                type="button"
                onClick={onAddItem}
                aria-label={t('gameAdmin.addItemQuick')}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-on-primary hover:bg-primary-container transition-colors"
              >
                <span className="material-symbols-outlined text-[20px]">add</span>
              </button>
            </div>
            <div className="max-h-[420px] space-y-1.5 overflow-y-auto pr-1">
              {items.map((item, i) => (
                <div key={item.id} className="flex items-center gap-1">
                  <input
                  value={itemDrafts[item.id] ?? item.label}
                  onChange={(e) => handleItemDraftChange(item.id, e.target.value)}
                  onBlur={() => commitItemDraft(item.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                  }}
                  style={{ color: colorFor(i) }}
                  className="min-w-0 flex-1 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 font-body-md text-sm font-bold outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                />
                  <button
                    type="button"
                    onClick={() => onRemoveItem?.(item.id)}
                    disabled={items.length <= 1}
                    title={t('gameAdmin.removeThisItem')}
                    aria-label={t('gameAdmin.removeThisItem')}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-error/10 hover:text-error disabled:cursor-not-allowed disabled:opacity-30"
                  >
                    <span className="material-symbols-outlined text-[18px]">remove_circle</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
});

export default TicTacToe;
