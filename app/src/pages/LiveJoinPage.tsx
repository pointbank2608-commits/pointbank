import {usePauseClock} from '../components/PartyPause'
import {lastLiveRoom,rememberLiveToken} from '../lib/liveQuiz'
import {useDriverItems} from '../lib/itemRaceLive'
import {marker} from '../lib/itemRace'
import {gameOf} from '../lib/liveParty';
import {linkedSeat} from '../lib/villageRemote'
import {villageTurn} from '../lib/partyVillage'
import VillageJoinPage from './VillageJoinPage'
import DriverRace from '../components/DriverRace';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { flushSync } from 'react-dom';
import { useNavigate, useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import {
  forgetLiveToken,
  liveChannelName,
  liveErrorKey,
  liveJoin,
  liveState,
  liveSubmit,
  readLiveNickname,
  readLiveToken,
  type LiveStudentState,
} from '../lib/liveQuiz';
import { liveChoiceLabel } from '../lib/liveQuiz';

/**
 * 대회 퀴즈쇼 — 학생 휴대폰 화면(/join, /join/:code). 로그인 없이 입장 번호 + 닉네임만.
 * 화면은 선생님 칠판을 따라간다: 방송(broadcast) 신호가 오면 바로 서버에 묻는다. 신호를 놓칠 때를 대비한
 * 예비 폴링은 방송 연결이 살아 있으면 10초, 끊겼거나 다시 붙는 중이면 2초(동시 대회가 많아도 서버가 버티게).
 * 창이 꺼져도 같은 휴대폰이면 저장해 둔 열쇠로, 다른 브라우저면 선생님 승인으로 점수가 이어진다.
 * 이름은 닉네임만 받는다(개인정보를 남기지 않게) — 선생님이 칠판에서 부적절한 닉네임을 내보낼 수 있다.
 */
export default function LiveJoinPage() {
  const { t } = useTranslation();
  const { code: codeParam } = useParams();
  const navigate = useNavigate();
  const [code, setCode] = useState(codeParam ?? '');
  const [nickname, setNickname] = useState(() => readLiveNickname());
  const [rejoined, setRejoined] = useState(()=>!!codeParam&&!!readLiveToken(codeParam));
  const [token, setToken] = useState<string | null>(() => (codeParam ? readLiveToken(codeParam) : null));
  const [state, setState] = useState<LiveStudentState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState('');
  const [pending, setPending] = useState<number | 'text' | 'buzz' | null>(null);
  const pausedRef=useRef(false)
  const offsetRef = useRef(0);
  const lastResponse = useRef(0);
  const request = useRef(0);
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(async () => {
    if (!token||document.hidden) return;
    const id=++request.current;
    try {
      const s = await liveState(token);
      // A slower poll must not undo a committed pick or rewind the next gate.
      if(id<lastResponse.current)return;
      lastResponse.current=id;
      if (s.error === 'no_player') {
        // 선생님이 내보냈거나 대회가 새로 열림
        if(readLiveToken(code)===token)forgetLiveToken(code);
        setReturning(true)
        setToken(null);
        setState(null);
        setError(t('liveQuiz.err_no_player'));
        return;
      }
      const received=Date.now();
      offsetRef.current = Date.parse(s.server_now) - received;
      setNow(received);
      pausedRef.current=!!s.paused_at
      setState(s);
    } catch {
      /* 잠깐 끊김 — 다음 번에 */
    }
  }, [token, code, t]);

  useEffect(() => {
    if (!token) return;
    void load();
    let poll: number | undefined;
    const setPoll = (ms: number) => {
      window.clearInterval(poll);
      poll = window.setInterval(() => void load(), ms);
    };
    setPoll(FALLBACK_POLL_MS);
    const ch = supabase
      .channel(liveChannelName(code))
      .on('broadcast', { event: 'state' }, () => void load())
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          // 방송이 (다시) 연결됐다 — 끊긴 사이 놓친 화면을 바로 받고, 예비 폴링은 느리게
          void load();
          setPoll(HEALTHY_POLL_MS);
        } else {
          setPoll(FALLBACK_POLL_MS);
        }
      });
    let alive=true
    const heartbeat=()=>{
      if(document.hidden)return
      void supabase.rpc('live_ping',{p_token:token}).then(({data,error})=>{
        if(alive&&!error&&data!==pausedRef.current)void load()
      })
    }
    heartbeat()
    const beat=setInterval(heartbeat,4000)
    const onVisible = () => {heartbeat();void load()};
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onVisible);
    return () => {
      alive=false
      clearInterval(beat)
      lastResponse.current=++request.current;
      window.clearInterval(poll);
      void supabase.removeChannel(ch);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onVisible);
    };
  }, [token, code, load]);

  useEffect(() => {
    if (!rejoined) return;
    const id = window.setTimeout(() => setRejoined(false), 4000);
    return () => window.clearTimeout(id);
  }, [rejoined]);

  // 문제가 바뀌면 입력칸 비우기
  const itemMode=!!state?.question?.round?.includes(marker)&&gameOf(state.question)==='race'&&state.phase!=='ended'
  const kart=useDriverItems(token,itemMode)
  const waitingVillage=!!state&&villageTurn(state.phase,state.q_index,state.question)
  const [ticket,setTicket]=useState('')
  useEffect(()=>{
    let live=true
    if(token&&waitingVillage)void linkedSeat(token).then(id=>{if(live)setTicket(id)})
    else setTicket('')
    return ()=>{live=false}
  },[token,waitingVillage])

  const qKey = `${state?.phase}:${state?.q_index}`;
  const activeQuestion=useRef(qKey);
  useEffect(() => {
    activeQuestion.current=qKey;
    setText('');
    setPending(null);
    if(token)setError(null);
  }, [qKey,token]);

  useEffect(() => {
    if (state?.phase !== 'question') return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [state?.phase]);

  const {frozen,count}=usePauseClock(state,offsetRef.current)
  const [returning,setReturning]=useState(false)
  const [claim,setClaim]=useState<{key:string;pin:string;code:string;name:string}|null>(null)
  const [cancel,setCancel]=useState(false)
  const cancelling=useRef(false)
  const last=lastLiveRoom()

  const enter=useCallback((c:string,key:string,back:boolean)=>{
    setCode(c)
    setToken(key)
    setRejoined(back)
    setError(null)
    if(codeParam!==c)navigate('/join/'+c,{replace:true})
  },[codeParam,navigate])

  useEffect(()=>{
    if(!claim)return
    let disposed=false,running=false
    async function check(){
      if(!claim||running||disposed)return
      running=true
      try{
        const {data,error}=await supabase.rpc('live_return_claim',{p_key:claim.key,p_cancel:cancelling.current})
        if(disposed)return
        if(error)throw error
        setError(null)
        if(data.status==='waiting')return
        setClaim(null)
        const cancelled=cancelling.current
        cancelling.current=false
        setCancel(false)
        if(data.status==='approved'){
          rememberLiveToken(claim.code,claim.name,data.token)
          enter(claim.code,data.token,true)
        }else if(!cancelled)setError('요청이 거절되었거나 만료됐어요. 선생님께 확인해 주세요.')
      }catch{if(!disposed)setError('다시 연결하고 있어요…')}
      finally{running=false}
    }
    const timer=setInterval(check,1500)
    return ()=>{disposed=true;clearInterval(timer)}
  },[claim,enter])

  async function join() {
    const c=code.replace(/\D/g,'')
    const name=nickname.trim()
    if(c.length!==6||busy||claim)return
    setBusy(true)
    setError(null)
    try{
      if(returning){
        const saved=readLiveToken(c)
        if(saved){enter(c,saved,true);return}
        if(!name)return
        const {data,error}=await supabase.rpc('live_return_request',{p_code:c,p_nickname:name})
        if(error)throw error
        setClaim({code:c,name,key:data.key,pin:data.pin})
      }else{
        if(!name)return
        const prior=readLiveToken(c)
        if(prior){
          const seat=await liveState(prior)
          if(!seat.error&&seat.phase!=='ended'){
            setReturning(true)
            setError('이 기기로 이미 입장했어요. '+seat.nickname+' 자리로 돌아갈 수 있어요.')
            return
          }
        }
        const res=await liveJoin(c,name)
        enter(c,res.token,false)
      }
    }catch(e){
      const msg=String((e as {message?:string}).message)
      setError(msg.includes('nickname_taken')?'이미 사용 중인 닉네임이에요. 기존 참가자는 재입장을 선택하세요.':
        msg.includes('unknown_seat')?'입장 번호와 기존 닉네임을 확인해 주세요.':
        msg.includes('requests_pending')?'대기 중인 요청이 있어요. 선생님께 확인해 주세요.':
        msg.includes('finished')?'새로 입장이 끝났어요. 기존 참가자는 재입장을 선택하세요.':t(liveErrorKey(e)))
    }finally{setBusy(false)}
  }

  async function submit(choice: number | null, answerText: string | null, kind: 'choice' | 'text' | 'buzz') {
    if (frozen || !token || !state || pending!=null) return;
    setPending(kind === 'choice' ? choice : kind);
    setError(null);
    try {
      await liveSubmit(token, state.q_index, choice, answerText);
      if (activeQuestion.current!==qKey) return;
      if ('vibrate' in navigator) navigator.vibrate?.(60);
      await load();
    } catch (e) {
      if (activeQuestion.current!==qKey) return;
      if(!(e as {message?:string}).message?.includes('paused'))setError(t(liveErrorKey(e)));
      setPending(null);
      void load();
    }
  }

  function leave() {
    forgetLiveToken(code);
    setToken(null);
    setState(null);
  }

  const shell = 'flex min-h-[100dvh] flex-col bg-[#16213e] text-white';
  const topBar = state && state.phase!=='ended' && (
    <>
    {rejoined && (
      <div className="bg-[#2e9e5b] px-4 py-2 text-center text-sm font-bold">{t('liveQuiz.rejoined')}</div>
    )}
    <div className="flex items-center gap-2 px-4 py-3 text-sm text-white/80">
      <span className="font-bold text-white">{state.nickname}</span>
      {state.team&&<strong className="text-warm-yellow">{state.team.number}팀 · {state.team.score}점 · {state.team.rank}위</strong>}
      <span className="ml-auto tabular-nums">
        {t('liveQuiz.myScore')} <b className="text-warm-yellow">{state.score.toLocaleString()}</b>
      </span>
    </div>
    </>
  );

  /* ---------- 입장 ---------- */
  if (!token || !state) {
    const saved=returning&&!!readLiveToken(code)
    const ready = code.replace(/\D/g, '').length === 6 && (saved||nickname.trim().length > 0);
    return (
      <div className={`${shell} items-center justify-center p-6`} style={{backgroundImage:"url(/live-party/party-plaza.webp)",backgroundSize:"cover",backgroundPosition:"center"}}>
        <form
          className="w-full max-w-sm space-y-4 rounded-3xl bg-white p-6 text-deep-navy shadow-xl"
          onSubmit={(e) => {
            e.preventDefault();
            void join();
          }}
        >
          <div className="flex items-center justify-center gap-2">
            <span className="material-symbols-outlined text-primary" style={{ fontSize: '32px' }}>emoji_events</span>
            <h1 className="text-2xl font-bold">{t('liveQuiz.joinTitle')}</h1>
          </div>
          {token?<div className="text-center"><p>게임 연결 중…</p>
            <button type="button" className="mt-3 font-bold text-primary" onClick={()=>{setToken(null);setReturning(true)}}>입장 화면으로</button></div>
          :claim?<div className="text-center" role="status">
            <b>{claim.name} · 재입장 승인 대기</b>
            <div className="my-4 rounded-xl bg-blue-50 py-4 text-5xl font-bold tracking-widest text-primary">{claim.pin}</div>
            <p>선생님께 이 확인 번호를 보여 주세요.<br/>2분 안에 승인하면 바로 돌아가요.</p>
            <button type="button" disabled={cancel} onClick={()=>{cancelling.current=true;setCancel(true)}} className="mt-4 rounded-xl border px-6 py-3 font-bold">요청 취소</button>
          </div>:<>
          <div className="grid grid-cols-2 rounded-xl bg-blue-50 p-1">
            {['새로 입장','재입장'].map((label,i)=><button key={label} type="button" disabled={busy}
              aria-pressed={!!i===returning} className={'rounded-lg py-3 font-bold '+(!!i===returning?'bg-primary text-white':'text-primary')}
              onClick={()=>{setReturning(!!i);setError(null)}}>{label}</button>)}
          </div>
          {!codeParam&&last&&readLiveToken(last)&&(!code||last===code)&&<button type="button" disabled={busy}
            className="w-full rounded-xl bg-teal-50 p-3 font-bold text-teal-800" onClick={()=>enter(last,readLiveToken(last)!,true)}>마지막 게임 {last} 바로 복귀 →</button>}
          <p className="text-center text-sm">{returning?(saved?'저장된 자리와 점수로 돌아가요.':'기존 닉네임을 입력하고 선생님 승인을 받으세요.'):'처음 참여하는 학생은 대기실에서 입장해요.'}</p>
          <label className="block">
            <span className="mb-1 block text-sm font-bold text-on-surface-variant">{t('liveQuiz.codeLabel')}</span>
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              inputMode="numeric"
              autoComplete="off"
              placeholder="123456"
              className="w-full rounded-xl border-2 border-outline-variant px-4 py-3 text-center text-3xl font-bold tracking-[0.3em] outline-none focus:border-primary"
            />
          </label>
          {!saved&&<label className="block">
            <span className="mb-1 block text-sm font-bold text-on-surface-variant">{t('liveQuiz.nicknameLabel')}</span>
            <input
              value={nickname}
              onChange={(e) => setNickname(e.target.value.slice(0, 12))}
              autoComplete="off"
              autoFocus={!!codeParam}
              placeholder={t('liveQuiz.nicknamePlaceholder')}
              className="w-full rounded-xl border-2 border-outline-variant px-4 py-3 text-center text-xl font-bold outline-none focus:border-primary"
            />
          </label>}
          <button
            type="submit"
            disabled={!ready || busy}
            className="w-full rounded-full bg-primary py-3.5 text-lg font-bold text-on-primary shadow-md disabled:opacity-40"
          >
            {busy?t('common.loading'):saved?'바로 재입장':returning?'재입장 요청':'새로 입장'}
          </button>
          <p className="text-center text-xs text-on-surface-variant">{t('liveQuiz.privacyNote')}</p>
          </>}
          {error&&<p role="alert" className="rounded-xl bg-red-50 p-3 text-center text-sm text-red-800">{error}</p>}
        </form>
      </div>
    );
  }

  const q = state.question;
  const mine = state.my_answer;
  const center = 'flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center';

  if (state.phase === 'ended') {
    return (
      <div className={shell}>
        <div className={center}>
          <span className="material-symbols-outlined text-warm-yellow" style={{ fontSize: '64px' }}>flag</span>
          <h2 className="text-2xl font-bold">{t('liveQuiz.endedTitle')}</h2>
          <button type="button" onClick={leave} className="rounded-full bg-white/15 px-6 py-3 font-bold">
            {t('liveQuiz.leave')}
          </button>
        </div>
      </div>
    );
  }

  if(frozen)return <div className={shell}>{topBar}<div className={center} role="status">
    <h2 className="text-3xl font-bold">{count?'곧 다시 시작해요':'게임 일시정지'}</h2>
    {count?<strong className="text-8xl text-warm-yellow">{count}</strong>:<p>연결됐어요. 이 화면에서 기다려 주세요.</p>}
  </div></div>

  if(waitingVillage&&!q){
    const waiting=<div className={shell}><p className={center}>곧 영어 마을로 이동해요. 이 화면에서 기다려 주세요.</p></div>
    return ticket?<VillageJoinPage ticket={ticket} waiting={waiting}/>:waiting
  }

  if (state.phase === 'lobby' || !q) {
    return (
      <div className={shell}>
        {topBar}
        <div className={center}>
          <span className="material-symbols-outlined animate-bounce text-warm-yellow" style={{ fontSize: '64px' }}>sentiment_very_satisfied</span>
          <h2 className="text-3xl font-bold">{t('liveQuiz.youreIn', { name: state.nickname })}</h2>
          <p className="text-white/70">{t('liveQuiz.lookAtBoard')}</p>
        </div>
      </div>
    );
  }

  if (state.phase === 'leaderboard' || state.phase === 'final') {
    const ranking = (
      <div className={shell}>
        {topBar}
        <div className={center}>
          <span className="material-symbols-outlined" style={{ fontSize: '72px',  color: state.rank <= 3 ? '#FFD54F' : '#ffffffaa' }}>
            {state.phase === 'final' && state.rank === 1 ? 'trophy' : state.rank <= 3 ? 'workspace_premium' : 'military_tech'}
          </span>
          <div className="text-lg text-white/80">{state.phase === 'final'&&!waitingVillage ? t('liveQuiz.finalRank') : t('liveQuiz.nowRank')}</div>
          <div className="text-6xl font-black text-warm-yellow">{itemMode?'퀴즈 점수 ':state.team?'개인 ':''}{t('liveQuiz.rankN', { n: state.rank })}</div>
          <div className="text-white/70">{t('liveQuiz.ofPlayers', { count: state.players })}</div>
          {waitingVillage&&<p>곧 영어 마을로 이동해요. 이 화면에서 기다려 주세요.</p>}
          {kart.view&&<p className="text-2xl text-warm-yellow">아이템전 {state.team?'팀 ':''}{kart.view.cars.find(c=>c.i===kart.view!.me)?.rank}위 · 정답 {kart.view.correct}개</p>}
          {state.phase==='leaderboard'&&gameOf(q)&&<p>이 화면에서 다음 게임이 시작돼요.</p>}
        </div>
      </div>
    );
    return waitingVillage&&ticket?<VillageJoinPage ticket={ticket} waiting={ranking}/>:ranking
  }

  // Keep the track mounted across gates.
  if (gameOf(q)==='race' && q.kind==='choice' && q.choices?.length) {
    return <DriverRace kart={itemMode?kart:undefined} state={state} now={now + offsetRef.current} error={error}
      pending={qKey===activeQuestion.current&&typeof pending==='number'?pending:null}
      onPick={i=>void submit(i,null,'choice')}/>
  }

  // 정답 공개
  if (state.phase === 'reveal') {
    const ok = mine?.correct === true;
    const judged = mine && mine.correct != null;
    return (
      <div className={shell} style={{ background: !mine ? '#16213e' : ok ? '#2e9e5b' : judged ? '#c0393e' : '#16213e' }}>
        {topBar}
        <div className={center}>
          <span className="material-symbols-outlined" style={{ fontSize: '88px' }}>{!mine ? 'hourglass_disabled' : ok ? 'check_circle' : judged ? 'cancel' : 'help'}</span>
          <h2 className="text-4xl font-black">
            {!mine ? t('liveQuiz.noAnswerMine') : ok ? t('liveQuiz.correct') : judged ? t('liveQuiz.wrong') : t('liveQuiz.notJudged')}
          </h2>
          {q.kind==='choice' && q.correctIndex!=null && q.choices?.[q.correctIndex] && <p className="text-xl">{t('liveQuiz.answerIs')} <b>{q.choices[q.correctIndex]}</b></p>}
          {ok && mine?.points != null && <div className="text-2xl font-bold">+{mine.points.toLocaleString()}</div>}
          {(q.kind === 'text' || q.kind === 'buzzer') && q.answer && (
            <div className="text-white/85">
              {t('liveQuiz.answerIs')} <b className="text-xl">{q.answer}</b>
            </div>
          )}
        </div>
      </div>
    );
  }

  // 문제 — 이미 냈으면 기다리기
  if (mine) {
    return (
      <div className={shell}>
        {topBar}
        <div className={center}>
          {q.kind === 'buzzer' ? (
            <>
              <div className="text-7xl font-black text-warm-yellow">{mine.buzz_order ?? '?'}</div>
              <h2 className="text-2xl font-bold">{t('liveQuiz.buzzedOrder', { n: mine.buzz_order ?? '?' })}</h2>
              <p className="text-white/75">
                {mine.correct === true ? t('liveQuiz.correct') : mine.correct === false ? t('liveQuiz.wrong') : t('liveQuiz.sayAnswer')}
              </p>
            </>
          ) : (
            <>
              <span className="material-symbols-outlined animate-pulse text-warm-yellow" style={{ fontSize: '72px' }}>schedule</span>
              <h2 className="text-2xl font-bold">{t('liveQuiz.submitted')}</h2>
              {mine.text && <div className="rounded-xl bg-white/10 px-4 py-2 text-xl font-bold">{mine.text}</div>}
              <p className="text-white/70">{t('liveQuiz.waitReveal')}</p>
            </>
          )}
        </div>
      </div>
    );
  }

  const secs = q.seconds ?? 20;
  const remaining =
    q.kind !== 'buzzer' && state.started_at
      ? Math.min(secs, Math.max(0, Math.ceil(secs - (now + offsetRef.current - Date.parse(state.started_at)) / 1000)))
      : null;
  const timeUp = remaining === 0;

  return (
    <div className={shell}>
      {topBar}
      <div className="flex items-center gap-3 px-4">
        <span className="text-sm text-white/70">{gameOf(q) ? q.round : t('liveQuiz.questionOf', { n: state.q_index + 1, total: state.q_count })}</span>
        {remaining != null && (
          <span className={`ml-auto rounded-full px-3 py-1 text-lg font-bold tabular-nums ${remaining <= 5 ? 'bg-error' : 'bg-white/15'}`}>
            {remaining}{t('liveQuiz.timeUnit')}
          </span>
        )}
      </div>
      <div className="whitespace-pre-line px-4 py-3 text-center text-2xl font-bold leading-snug">{q.prompt}</div>
      {error && <p className="mx-4 rounded-lg bg-error px-3 py-2 text-center text-sm">{error}</p>}

      {q.kind === 'choice' && (
        <div className="grid flex-1 grid-cols-1 gap-3 p-4 min-[400px]:grid-cols-2">
          {(q.choices ?? []).map((c, i) => {
            return (
              <button
                key={i}
                type="button"
                disabled={pending != null || timeUp}
                onClick={() => void submit(i, null, 'choice')}
                className={`flex min-h-[84px] items-center gap-3 rounded-2xl px-4 text-left text-xl font-bold shadow-lg active:scale-95 disabled:opacity-60 ${pending === i ? 'ring-4 ring-white' : ''}`}
                style={{ background: 'white', color: '#102952' }}
              >
                {q.style === 'picture' && <small className="text-blue-700">{liveChoiceLabel(i)}</small>}
                <span className="min-w-0 flex-1 break-words">{c}</span>
              </button>
            );
          })}
        </div>
      )}

      {q.kind === 'ox' && (
        <div className="grid flex-1 grid-cols-2 gap-3 p-4">
          {['O', 'X'].map((mark, i) => (
            <button
              key={mark}
              type="button"
              disabled={pending != null || timeUp}
              onClick={() => void submit(i, null, 'choice')}
              className={`rounded-3xl text-[96px] font-black shadow-lg active:scale-95 disabled:opacity-60 ${pending === i ? 'ring-4 ring-white' : ''}`}
              style={{ background: i === 0 ? '#2f6fdb' : '#e5484d' }}
            >
              {mark}
            </button>
          ))}
        </div>
      )}

      {q.kind === 'text' && (
        <TextAnswer
          text={text}
          setText={setText}
          disabled={pending != null || timeUp}
          onSubmit={() => {
            if (text.trim()) void submit(null, text.trim(), 'text');
          }}
        />
      )}

      {q.kind === 'buzzer' && (
        <div className="flex flex-1 items-center justify-center p-6">
          <button
            type="button"
            disabled={pending != null}
            onClick={() => void submit(null, null, 'buzz')}
            className="flex aspect-square w-[min(78vw,340px)] items-center justify-center rounded-full border-[10px] border-[#8f1d21] bg-[#e5484d] text-4xl font-black shadow-[0_14px_0_#8f1d21] active:translate-y-2 active:shadow-[0_6px_0_#8f1d21] disabled:opacity-70"
          >
            {t('liveQuiz.buzz')}
          </button>
        </div>
      )}
      {timeUp && <p className="pb-6 text-center font-bold text-white/80">{t('liveQuiz.timeUp')}</p>}
    </div>
  );
}

/** 방송이 살아 있을 때 예비 폴링 간격 / 끊겼을 때 */
const HEALTHY_POLL_MS = 10_000;
const FALLBACK_POLL_MS = 2_000;

const KEY_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
const KBD_PREF_KEY = 'classbank.live.keyboard';

function readKbdPref(fallback: 'screen' | 'device'): 'screen' | 'device' {
  try {
    const saved = localStorage.getItem(KBD_PREF_KEY);
    return saved === 'device' || saved === 'screen' ? saved : fallback;
  } catch {
    return fallback;
  }
}

/**
 * 철자 쓰기(주관식) 답 칸 — 기본은 화면 자판(2026-09-28). 아이패드·아이폰 사파리는 입력칸을 코드로 눌러 줘도
 * 기기 자판이 안 뜨고, 아이가 칸을 한 번 더 눌러야 해서 순발력 대회에서 불리했다. 화면 자판은 문제가 뜨자마자
 * 바로 누를 수 있고 모든 기기에서 같다(자동 고침·대문자 자동 변환도 없음). 연결된 실물 키보드로도 칠 수 있다.
 * 한글 답처럼 화면 자판에 없는 글자가 필요하면 "기기 자판으로 쓰기"로 바꾼다(선택은 이 휴대폰에 기억).
 */
export function TextAnswer({
  text,
  setText,
  disabled,
  onSubmit,
  light = false,
  sentence = false,
  skyKeyboard = false,
}: {
  text: string;
  setText: (v: string | ((prev: string) => string)) => void;
  disabled: boolean;
  onSubmit: () => void;
  light?: boolean;
  sentence?: boolean;
  skyKeyboard?: boolean;
}) {
  const { t } = useTranslation();
  const maxLength = sentence ? 300 : 60;
  const [mode, setMode] = useState(() => readKbdPref(sentence ? 'device' : 'screen'));
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const [pressed, setPressed] = useState('');
  const release = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(release.current), []);
  const type = useCallback((ch:string) => {
    setText(prev => (prev + ch).slice(0,maxLength));
    if (skyKeyboard) {
      clearTimeout(release.current);
      setPressed(ch);
      release.current = setTimeout(() => setPressed(''),300);
    }
  },[setText,maxLength,skyKeyboard]);
  const back = useCallback(() => setText((prev) => prev.slice(0, -1)), [setText]);

  // 실물 키보드(블루투스 키보드·노트북)
  useEffect(() => {
    if (mode !== 'screen' || disabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Backspace') back();
      else if (e.key === 'Enter') onSubmit();
      else if (e.key.length === 1 && (sentence || /[a-zA-Z '\-.]/.test(e.key))) type(e.key.toLowerCase());
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, disabled, back, type, onSubmit, sentence]);

  function switchMode(next: 'screen' | 'device') {
    try {
      localStorage.setItem(KBD_PREF_KEY, next);
    } catch {
      /* 무시 */
    }
    // 아이패드는 누른 그 순간(같은 터치 안)에 입력칸을 눌러 줘야 자판이 뜬다 — 바로 그리고 바로 누른다
    flushSync(() => setMode(next));
    if (next === 'device') inputRef.current?.focus();
  }

  const key = `flex h-14 min-w-0 flex-1 items-center justify-center rounded-xl ${light ? 'bg-[#f3ecd9] ring-1 ring-[#d9d3c3]' : 'bg-white'} text-2xl font-bold text-deep-navy shadow-[0_3px_0_#9aa3b5] active:translate-y-0.5 active:shadow-none disabled:opacity-50 [touch-action:manipulation]`;

  if (mode === 'device') {
    const fieldProps = {
      value: text, maxLength,
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setText(e.target.value.slice(0, maxLength)),
      ref: (node: HTMLInputElement | HTMLTextAreaElement | null) => { inputRef.current = node; },
      autoFocus: !sentence, autoCapitalize: 'none', autoCorrect: 'off', spellCheck: false, autoComplete: 'off',
      enterKeyHint: 'send' as const, placeholder: t('liveQuiz.typeHere'),
      'aria-label': t('liveQuiz.typeHere'),
      className: `w-full scroll-my-4 rounded-2xl border-2 ${light ? 'border-[#d9d3c3]' : 'border-white/30'} bg-white px-4 py-4 text-center text-2xl font-bold text-deep-navy outline-none focus:border-warm-yellow`,
    };
    return (
      <form
        data-spelling-keyboard={skyKeyboard || undefined} className="flex flex-1 flex-col gap-3 p-4"
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
      >
        {sentence ? <textarea {...fieldProps} rows={2} onKeyDown={event => {
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault();
            onSubmit();
          }
        }} /> : <input {...fieldProps} />}
        <button
          type="submit"
          disabled={!text.trim() || disabled}
          className="rounded-full bg-warm-yellow py-4 text-xl font-bold text-deep-navy shadow-lg disabled:opacity-50"
        >
          {t('liveQuiz.submit')}
        </button>
        <button type="button" onClick={() => switchMode('screen')} className={`mx-auto text-sm ${light ? 'text-[#5b6580]' : 'text-white/70'} underline`}>
          {t('liveQuiz.useScreenKeyboard')}
        </button>
      </form>
    );
  }

  return (
    <div data-spelling-keyboard={skyKeyboard || undefined} className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-3 p-3">
      <div
        className={`flex min-h-[64px] items-center justify-center break-all rounded-2xl border-2 bg-white px-4 py-3 text-center text-3xl font-bold text-deep-navy ${text ? 'border-warm-yellow' : light ? 'border-[#d9d3c3]' : 'border-white/30'}`}
        aria-live="polite"
      >
        {text ? (
          <span>
            {text}
            <span className="ml-0.5 inline-block h-8 w-[3px] animate-pulse bg-deep-navy align-middle" />
          </span>
        ) : (
          <span className="text-xl text-on-surface-variant">{t('liveQuiz.typeHere')}</span>
        )}
      </div>
      <div className="flex flex-col gap-2 select-none">
        {KEY_ROWS.map((row, r) => (
          <div key={row} className="flex gap-1.5" style={{ paddingInline: r === 1 ? '4%' : r === 2 ? '0' : undefined }}>
            {r === 2 && (
              <button type="button" disabled={disabled} onClick={() => type("'")} className={key} aria-label="apostrophe">
                &#39;
              </button>
            )}
            {[...row].map((ch) => (
              <button key={ch} type="button" disabled={disabled} onClick={() => type(ch)} data-letter={ch} data-pressed={skyKeyboard && pressed === ch || undefined} className={key}>
                {ch}
              </button>
            ))}
            {r === 2 && (
              <button type="button" disabled={disabled || !text} onClick={back} className={`${key} flex-[1.6] bg-white/80`} aria-label={t('liveQuiz.backspace')}>
                <span aria-hidden>⌫</span>
              </button>
            )}
          </div>
        ))}
        <div className="flex gap-1.5">
          <button type="button" disabled={disabled} onClick={() => type('-')} className={key}>
            -
          </button>
          <button type="button" disabled={disabled} onClick={() => type(' ')} className={`${key} flex-[5] text-base`}>
            {t('liveQuiz.space')}
          </button>
          <button
            type="button"
            disabled={disabled || !text.trim()}
            data-key-submit
            onClick={onSubmit}
            className="flex h-14 min-w-0 flex-[3] items-center justify-center rounded-xl bg-warm-yellow text-xl font-bold text-deep-navy shadow-lg active:translate-y-0.5 disabled:opacity-50 [touch-action:manipulation]"
          >
            {t('liveQuiz.submit')}
          </button>
        </div>
      </div>
      <button type="button" onClick={() => switchMode('device')} className={`mx-auto mt-1 text-sm ${light ? 'text-[#5b6580]' : 'text-white/70'} underline`}>
        {t('liveQuiz.useDeviceKeyboard')}
      </button>
    </div>
  );
}
