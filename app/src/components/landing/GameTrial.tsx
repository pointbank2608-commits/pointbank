import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { recordLandingGame } from '../../lib/traffic';
import { trialSignupLink, type TrialGame } from '../../lib/trialGame';
import { checkGuestRows, examples, maxRows, pastedRows, readGuestDraft, stageGuestDraft, suggestMeaning, type GuestRow } from '../../lib/guestWords';
import Icon from '../DiscoveryIcon';
import GuestSheet from './GuestSheet';
import './game-trial.css';

const TrialBoard = lazy(() => import('./TrialBoard'));
type Activity = TrialGame | 'sheet';
const blank = () => ({word:'',meaning:''});

export function TrialCallout() {
  const en = useTranslation().i18n.language.startsWith('en');
  return <section className="trial-callout">
    <h2>{en ? 'Ready for your next class?' : '다음 수업도 오늘 만든 단어로'}</h2>
    <a className="trial-action" href="#try">{en ? 'Back to my words' : '내 단어장으로 돌아가기'} <Icon name="right"/></a>
    <p>{en ? 'Sign up to save your words · 14 days free' : '가입하면 내 단어장을 저장하고 14일간 무료로 이용할 수 있어요.'}</p>
  </section>;
}

function Panel({activity, title, rows, close, save}:{
  activity:Activity; title:string; rows:GuestRow[]; close:()=>void; save:React.ReactNode;
}) {
  const en = useTranslation().i18n.language.startsWith('en');
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  const [pairs] = useState(()=>rows.map(({word,meaning},i)=>({id:'guest-'+i, left:word, right:meaning})));
  return <dialog ref={dialog} className="trial-dialog" data-trial={activity} onCancel={close} aria-label={title}>
    <div className="trial-toolbar"><strong>{title}</strong>
      <button type="button" onClick={close}>{en ? 'Close' : '닫기'} <span aria-hidden="true">×</span></button>
    </div>
    {activity==='sheet' ? <GuestSheet rows={rows} en={en}/> :
      <Suspense fallback={<p className="p-8 text-center">{en ? 'Loading…' : '게임을 불러오고 있어요…'}</p>}>
        <TrialBoard game={activity} words={pairs}/>
      </Suspense>}
    <div className="trial-bottom">{save}</div>
  </dialog>;
}

export default function GameTrial() {
  const en = useTranslation().i18n.language.startsWith('en');
  const [rows,setRows] = useState<GuestRow[]>(()=>{
    const draft = readGuestDraft();
    return draft.length ? draft.map(({word,meaning})=>({word,meaning})) : examples();
  });
  const [active,setActive] = useState<{id:Activity; rows:GuestRow[]}>();
  const [lastGame,setLastGame] = useState<TrialGame>();
  const [error,setError] = useState('');
  const [undo,setUndo] = useState<GuestRow[]>();
  const grid = useRef<HTMLDivElement>(null);
  const count = rows.filter(r=>r.word.trim() && r.meaning.trim()).length;
  const titles = en ? {hoops:'Word basketball',race:'3D racing',sheet:'Worksheet'} : {hoops:'단어 농구',race:'3D 레이싱',sheet:'워크시트'};
  function focus(i:number,field='word') {
    requestAnimationFrame(()=>grid.current?.querySelector<HTMLInputElement>('[data-cell="'+i+'-'+field+'"]')?.focus());
  }
  function replace(next:GuestRow[], index:number) {
    setUndo(rows);
    setRows(next.length ? next : [blank()]);
    setError('');
    focus(Math.max(0,Math.min(index,next.length-1)));
  }
  function edit(i:number,field:keyof GuestRow,value:string) {
    setError('');
    setUndo(undefined);
    const row = rows[i];
    const updated = {...row,[field]:value};
    if (field==='word' && (!row.meaning || row.meaning===suggestMeaning(row.word))) updated.meaning=suggestMeaning(value);
    setRows(rows.map((r,j)=>j===i?updated:r));
  }
  function paste(event:React.ClipboardEvent<HTMLInputElement>,i:number,field:keyof GuestRow) {
    const raw=event.clipboardData.getData('text');
    if (!raw.trim()) return;
    const incoming = field==='meaning' ? raw.trimEnd().split(/\r?\n/).map((meaning,k)=>({word:rows[i+k]?.word??'',meaning:meaning.trim()})) : pastedRows(raw);
    if (incoming.length===1 && (field==='meaning' || !/[\t|,가-힣]/.test(raw))) return;
    event.preventDefault();
    if (i+incoming.length>maxRows) return setError(en?'Paste up to 10 rows starting in the first cell.':'첫 칸부터 최대 10줄까지 붙여넣을 수 있어요.');
    const isExample = JSON.stringify(rows)===JSON.stringify(examples());
    const next = field==='word' && i===0 && isExample && incoming.length>1 ? [] : rows.slice();
    next.splice(i,incoming.length,...incoming);
    replace(next,i);
  }
  function validate(forGame:boolean) {
    const result=checkGuestRows(rows,en,forGame);
    if (result.message) {
      setError(result.message);
      focus(result.index<0?rows.length-1:result.index,result.field);
      return;
    }
    setError('');
    return result.cards.map(({word,meaning})=>({word,meaning}));
  }
  function open(id:Activity) {
    const ready=validate(id!=='sheet');
    if (!ready) return;
    if (id!=='sheet') {
      recordLandingGame();
      setLastGame(id);
    }
    setActive({id,rows:ready});
  }
  const save=<a className="guest-save" href={trialSignupLink(lastGame)+'&draft=1'} onClick={event=>{
    const ready=active?.rows ?? validate(false);
    if (!ready) {event.preventDefault();return;}
    if (!stageGuestDraft(ready)) {
      event.preventDefault();
      setActive(undefined);
      setError(en?'Browser storage is disabled. Copy your words before signing up.':'브라우저 저장이 꺼져 있어요. 가입 전에 단어를 따로 복사해 주세요.');
    }
  }}><Icon name="book" size={18}/>{en?'Sign up to save these words':'가입하고 내 단어장에 저장'}<Icon name="right" size={16}/></a>;
  const filled=rows.filter(r=>r.word.trim()).slice(0,3);
  return <div className="word-trial" id="try">
    <section className="guest-intro">
      <h1>{en?<>Turn your words into <em>games and worksheets</em></>:<>내 단어로 만드는 <em>게임과 워크시트</em></>}</h1>
      <p>{en?'Edit the sample words and start a game or print a worksheet. No signup needed.':<>예시 단어를 바꿔 보세요. <br/>가입 없이 바로 게임하고 인쇄할 수 있어요.</>}</p>
    </section>
    <div className="guest-workbench">
      <section className="guest-editor">
        <div className="guest-head"><h2><Icon name="book" size={23}/>{en?'My words':'내 단어장'}</h2>
          <div>{undo && <button onClick={()=>{setRows(undo);setUndo(undefined);setError('');}}>{en?'Undo':'되돌리기'}</button>}
          <button onClick={()=>replace(examples(),0)}>{en?'Sample':'예시 넣기'}</button>
          <button onClick={()=>{replace([blank(),blank(),blank(),blank()],0);stageGuestDraft([]);}}>{en?'Clear':'전체 지우기'}</button></div>
        </div>
        <p className="guest-tip">{en?'Paste two columns from Excel or type in each cell.':'기본 단어 뜻 자동 완성 · 엑셀 두 열 붙여넣기 가능'}</p>
        <div className="guest-table" ref={grid}>
          <div className="guest-row guest-label"><span>#</span><span>{en?'English':'영어 단어'}</span><span>{en?'Meaning':'뜻'}</span></div>
          {rows.map((r,i)=><div className="guest-row" key={i}>
            <span>{i+1}</span>
            {(['word','meaning'] as const).map(field=><input key={field} data-cell={i+'-'+field} value={r[field]}
              placeholder={field==='word'?(en?'Word':'영어 입력'):(en?'Meaning':'뜻 입력')}
              autoComplete="off" autoCapitalize="none" spellCheck={false}
              aria-label={(i+1)+(field==='word'?(en?' Word':'번 영어 단어'):(en?' Meaning':'번 뜻'))}
              onFocus={e=>e.target.select()} onChange={e=>edit(i,field,e.target.value)}
              onPaste={e=>paste(e,i,field)} onKeyDown={e=>{
                if(e.key!=='Enter'||e.nativeEvent.isComposing)return;
                e.preventDefault();
                if(field==='word') focus(i,'meaning');
                else if(i+1<maxRows) {
                  if(i===rows.length-1)setRows([...rows,blank()]);
                  focus(i+1);
                }else e.currentTarget.blur();
              }}/>)}
            <button aria-label={(i+1)+(en?' Remove row':'번 삭제')} onClick={()=>replace(rows.filter((_,j)=>i!==j),i)}><Icon name="close" size={16}/></button>
          </div>)}
        </div>
        <div className="guest-add">
          <button disabled={rows.length===maxRows} onClick={()=>{setRows([...rows,blank()]);focus(rows.length);}}>＋ {en?'Add word':'단어 추가'}</button>
          <span>{en?'Games need 3+ pairs':'게임은 3개 이상'} · <b>{count}</b> / {maxRows}</span>
        </div>
        {error&&<p role="alert" className="guest-error">{error}</p>}
      </section>
      <section className="guest-activities">
        {(['hoops','race','sheet'] as const).map(id=><button key={id} type="button" className={'guest-tile guest-'+id} onClick={()=>open(id)}>
          {id==='sheet'?<span className="guest-stationery" aria-hidden="true"><span className="guest-paper"><b>Word Quiz</b>{filled.map((r,i)=><span key={i}>{i+1}. {r.word}</span>)}</span><img src="/landing2/p-pencil.webp" alt=""/></span>:
            <span className="guest-cover"><img src={id==='hoops'?'/home/hoops-court.svg':'/landing2/preview-race.jpg'} alt=""/></span>}
          <span className="guest-caption"><strong>{titles[id]}</strong>
            {id==='sheet' && <small>{en?'Words · Meanings':'뜻 쓰기 · 영어 쓰기'}</small>}
          </span>
          <span className="guest-go"><Icon name={id==='sheet'?'materials':'play'} size={17}/>{id==='sheet'?(en?'Preview & print':'미리보기 · 인쇄'):(en?'Play':'게임 시작')}</span>
        </button>)}
      </section>
    </div>
    <div className="guest-foot">{save}<span>{en?'14 days free · No card required':'카드 등록 없이 14일 무료 체험'}</span></div>
    {active && <Panel activity={active.id} title={titles[active.id]} rows={active.rows} close={()=>setActive(undefined)} save={save}/>}
  </div>;
}
