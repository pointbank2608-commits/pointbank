import {PartyLobby,type PartyLibrary} from './PartyLobby'
import {usePartyPause} from './PartyPause'
import {lazy,Suspense,useEffect} from 'react'
import {villageTurn,type HostQuestion} from '../lib/partyVillage'
import {linkedSeat} from '../lib/villageRemote'
import type {Guest} from './arcade/Village'
import {useItemBoard} from '../lib/itemRaceLive'
import {marker,finishMs} from '../lib/itemRace'
import {armEffects} from './BayPocket'
import PartyRace from './PartyRace'
import PartyFormation from './PartyFormation'
import {gameOf,gameNames,gateComplete,raceClock,clockText,nextPartyStep,teamStandings,type PartyMatch} from '../lib/liveParty'
import './quiz-show.css';
import {useGameHistory,useGameHistorySnapshot,useGameHistoryEffect,useGameHistoryClock} from '../context/GameHistoryContext';
import {useCallback, useMemo, useRef, useState} from 'react';
import { useTranslation } from 'react-i18next';
import QRCode from 'qrcode';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import {
  liveChoiceLabel,
  liveChannelName,
  liveErrorKey,
  liveFetchAnswers,
  liveFetchPlayers,
  liveHostCreate,
  liveHostSet,
  liveJoinUrl,
  liveJudge,
  liveKick,
  liveRanking,
  type LiveAnswer,
  type LivePhase,
  type LivePlayer,
  type LiveSession,
} from '../lib/liveQuiz';
import type { LiveQuestion } from '../lib/types';
import { speak } from '../lib/speech';
import { playSfx, useBgm, useGameSfx, useGameSoundOn } from '../lib/gameSfx';

import { useGameWorkspace } from '../context/GameWorkspaceContext';

/**
 * 대회 퀴즈쇼 — 전자칠판(선생님) 화면. 대기실(QR·입장 번호) → 라운드 소개 → 문제 → 정답 공개 → 순위 → … → 시상대.
 * 칠판은 학생들이 같이 보는 화면이라 주관식·부저 정답은 문제가 열려 있는 동안 나오지 않는다
 * (선생님은 "정답 살짝 보기"를 누르고 있는 동안만 본다).
 */



const norm = (s: string) => s.normalize('NFKC').trim().toLocaleLowerCase().replace(/\s+/g, ' ');

interface Props {
  library?: PartyLibrary;
  quizConfig?: import('../lib/types').GameTemplateConfig;
  title: string;
  questions: LiveQuestion[];
  classId: string | null;
  templateId: string | null;
  speedBonus: boolean;
  /**
   * 미리보기는 입장 번호·DB 기록 없이 선생님 칠판 화면만 확인한다.
   */
  preview?: boolean;
}

const liveClock = {
  setTimeout: (fn: () => void, ms: number) => window.setTimeout(fn, ms),
  clearTimeout: (id: number) => window.clearTimeout(id),
  setInterval: (fn: () => void, ms: number) => window.setInterval(fn, ms),
  clearInterval: (id: number) => window.clearInterval(id),
};

const LinkedVillage=lazy(()=>import('./arcade/Village'))

export default function QuizShowHost({ library, quizConfig, title, questions, classId, templateId, speedBonus, preview = false }: Props) {
 /* game-history-adapter */
 const historyClock=useGameHistoryClock();
 const history=useGameHistory();
 // Live answers belong to students. History moves the host phase through the existing RPC;
 // it never overwrites participants, submitted answers, or server grading.
 useGameHistorySnapshot('quizshow-host',()=>preview
   ? {kind:'preview' as const,session,roundIntro,peek,startLocal,now,players,answers}
   : {kind:'live' as const,session:session?{id:session.id,phase:session.phase,q_index:session.q_index}:null,roundIntro,
      grades:answers.filter(answer=>['text','buzzer'].includes(session?.questions[answer.q_index]?.kind??'')).map(({id,correct,points})=>({id,correct,points}))},
 async snapshot=>{
   if(snapshot.kind==='preview'){
     setSession(snapshot.session);setRoundIntro(snapshot.roundIntro);setPeek(snapshot.peek);
     setStartLocal(snapshot.startLocal);setNow(snapshot.now);setPlayers(snapshot.players);setAnswers(snapshot.answers);
     return;
   }
   if(!snapshot.session||!session||snapshot.session.id!==session.id)return;
   for(const grade of snapshot.grades){
     const current=answers.find(answer=>answer.id===grade.id);
     if(!current||(current.correct===grade.correct&&current.points===grade.points))continue;
     const {error}=await supabase.from('live_answers').update({correct:grade.correct,points:grade.points}).eq('id',grade.id);
     if(error)throw error;
   }
   const row=session.phase===snapshot.session.phase&&session.q_index===snapshot.session.q_index?session
     :await liveHostSet(snapshot.session.id,snapshot.session.phase,snapshot.session.q_index);
   setAnswers(current=>current.map(answer=>{const grade=snapshot.grades.find(item=>item.id===answer.id);return grade?{...answer,...grade}:answer;}));
   setSession(row);setRoundIntro(snapshot.roundIntro);setPeek(false);
   if(row.phase==='question'){setStartLocal(Date.parse(row.q_started_at??'')||Date.now());setNow(Date.now());}
   ping();
   void refresh(row.id);
 });

  const { t } = useTranslation();
  const setPauseLocked = useGameWorkspace()?.setPauseLocked;
  const [formation,setFormation]=useState<number|null>(null)
  const [villageRoom,setVillageRoom]=useState<{id:string;guests:Guest[]}|null>(null)
  const [session, setSession] = useState<LiveSession | null>(null);
  const [players, setPlayers] = useState<LivePlayer[]>([]);
  const [answers, setAnswers] = useState<LiveAnswer[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  // 라운드 소개 화면(서버 단계와 별개로 칠판에만 잠깐 보인다)
  const [roundIntro, setRoundIntro] = useState<number | null>(null);
  const [peek, setPeek] = useState(false);
  const [skippedGate,setSkippedGate]=useState('')
  const [startLocal, setStartLocal] = useState<number | null>(null);
  const [now, setNow] = useState(() => preview ? historyClock.dateNow() : Date.now());
  const clock = preview ? historyClock : liveClock;
  const channelRef = useRef<RealtimeChannel | null>(null);
  const phase: LivePhase | null = session?.phase ?? null;
  const pauseLocked = !preview && (phase === 'question' || !!villageRoom || busy);
  useGameHistoryEffect(() => {
    if (!pauseLocked || !setPauseLocked) return;
    setPauseLocked(true);
    return () => setPauseLocked(false);
  }, [pauseLocked, setPauseLocked], true, "app/src/components/QuizShowHost.tsx:effect2");
  const qIndex = session?.q_index ?? -1;
  const qs = session?.questions ?? questions;
  const current = qIndex >= 0 ? qs[qIndex] : null;
  const currentAnswers = useMemo(() => answers.filter((a) => a.q_index === qIndex), [answers, qIndex]);
  const ranking = useMemo(() => liveRanking(players, answers), [players, answers]);
  const nameOf = useCallback((pid: string) => players.find((p) => p.id === pid)?.nickname ?? '?', [players]);

  // 발표 중 슬라이드를 오가거나 새로고침해도 열려 있던 대회(같은 템플릿, 3시간 안)를 그대로 이어서 진행한다.
  useGameHistoryEffect(() => {
    if (!templateId || preview) return;
    let cancelled = false;
    void supabase
      .from('live_sessions')
      .select('*')
      .eq('template_id', templateId)
      .is('ended_at', null)
      .gt('created_at', new Date(Date.now() - 3 * 3600 * 1000).toISOString())
      .order('created_at', { ascending: false })
      .limit(1)
      .then(({ data }) => {
        const row = data?.[0] as LiveSession | undefined;
        if (!cancelled && row) {
          setSession((cur) => cur ?? row);
          if (row.phase === 'question') setStartLocal(Date.parse(row.q_started_at ?? '') || Date.now());
        }
      });
    return () => {
      cancelled = true;
    };
  }, [templateId,preview], false, "app/src/components/QuizShowHost.tsx:effect3");

  /* ---------- 불러오기·실시간 ---------- */
  const refresh = useCallback(async (sid: string) => {
    try {
      const [p, a] = await Promise.all([liveFetchPlayers(sid), liveFetchAnswers(sid)]);
      setPlayers(p);
      setAnswers(a);
    } catch {
      /* 다음 번에 다시 */
    }
  }, []);

  useGameHistoryEffect(() => {
    if (!session || preview) return;
    const sid = session.id;
    void refresh(sid);
    let timer: number | undefined;
    const soon = () => {
      historyClock.clearTimeout(timer);
      timer = historyClock.setTimeout(() => void refresh(sid), 150);
    };
    const db = supabase
      .channel(`live-host-${sid}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'live_players', filter: `session_id=eq.${sid}` }, soon)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'live_answers', filter: `session_id=eq.${sid}` }, soon)
      .subscribe();
    const bc = supabase.channel(liveChannelName(session.code));
    bc.subscribe();
    channelRef.current = bc;
    // 실시간이 끊겨도 늦게라도 맞게
    const poll = historyClock.setInterval(() => void refresh(sid), 3000);
    return () => {
      historyClock.clearTimeout(timer);
      historyClock.clearInterval(poll);
      void supabase.removeChannel(db);
      void supabase.removeChannel(bc);
      channelRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.id], false, "app/src/components/QuizShowHost.tsx:effect4");

  useGameHistoryEffect(() => {
    if (!session || preview) return;
    let active=true;
    void QRCode.toDataURL(liveJoinUrl(session.code), { margin: 2, width: 480, errorCorrectionLevel: 'M' }).then(result=>{if(active)setQr(result)});
    return ()=>{active=false};
  }, [session?.code,preview], false, "app/src/components/QuizShowHost.tsx:effect5");

  const inVillage=!!villageRoom&&villageRoom.id===session?.id
  const {controls,frozen,working}=usePartyPause({
    room:preview?null:session,players,qr,busy,
    playing:formation==null&&(phase==='question'||phase==='reveal'||inVillage),
    apply(row,serverTime){
      setSession(row)
      if(row.phase==='question'){
        const at=Date.now()
        setStartLocal(at+Date.parse(row.q_started_at!)-serverTime)
        setNow(at)
      }
      ping()
      void refresh(row.id)
    }
  })
  // A teacher-approved transfer rotates the live ticket, keeping the same
  // seat order and board. Only the per-device channels need to reconnect.
  useEffect(()=>{
    if(!session||!inVillage||!session.seat_version)return
    let disposed=false
    let retry:ReturnType<typeof setTimeout>
    async function relink(id:string){
      const {data,error}=await supabase.from('live_players').select('id,token').eq('session_id',id)
      if(disposed)return
      if(error||!data){
        retry=setTimeout(()=>void relink(id),2000)
        return
      }
      const tickets=new Map(await Promise.all(data.map(async p=>[p.id,await linkedSeat(p.token)] as const)))
      if(!disposed)setVillageRoom(room=>room&&room.id===id?{id,guests:room.guests.map(g=>({...g,ticket:tickets.get(g.id)??g.ticket}))}:room)
    }
    void relink(session.id)
    return ()=>{disposed=true;clearTimeout(retry)}
  },[session?.id,session?.seat_version,inVillage])

  // 문제 타이머
  useGameHistoryEffect(() => {
    if (phase !== 'question'||frozen) return;
    const id = clock.setInterval(() => setNow(preview ? historyClock.dateNow() : Date.now()), 250);
    return () => clock.clearInterval(id);
  }, [phase, clock, preview,frozen], false, "app/src/components/QuizShowHost.tsx:effect6");

  function ping() {
    void channelRef.current?.send({ type: 'broadcast', event: 'state', payload: {} });
  }

  async function go(nextPhase: LivePhase | 'ended', nextIndex: number) {
    if (!session) return;
    if (preview) {
      // 미리보기: 서버 없이 화면 안에서만 단계를 넘긴다
      if (nextPhase === 'ended') {
        if(!preview)history?.clear();
        setSession(null);
        setPlayers([]);
        setAnswers([]);
        setRoundIntro(null);
        return;
      }
      if (nextPhase === 'question') {
        const startedAt = historyClock.dateNow();
        setStartLocal(startedAt);
        setNow(startedAt);
      }
      const questions=[...session.questions]
      if(nextPhase==='question'&&current?.raceSeconds&&current.raceEndsAt&&phase==='question'){
        const n=current.raceGate??1
        const pool=questions[qIndex+1-n].racePool!
        questions.splice(nextIndex,0,{...pool[n%pool.length],round:current.round,raceSeconds:current.raceSeconds,raceGate:n+1,raceEndsAt:current.raceEndsAt})
      }else if(nextPhase==='question'&&questions[nextIndex]?.raceSeconds){
        questions[nextIndex]={...questions[nextIndex],raceEndsAt:historyClock.dateNow()+questions[nextIndex].raceSeconds!*1000}
      }
      setSession({ ...session, questions, phase: nextPhase, q_index: nextIndex, q_started_at: nextPhase === 'question' ? new Date(historyClock.dateNow()).toISOString() : session.q_started_at });
      setPeek(false);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const row = await liveHostSet(session.id, nextPhase, nextIndex);
      if (nextPhase === 'ended') {
        ping();
        setSession(null);
        setPlayers([]);
        setAnswers([]);
        setRoundIntro(null);
        return;
      }
      if (row.phase === 'question') {
        const started = Date.now();
        setStartLocal(started);
        setNow(started);
      }
      setSession(row);
      if(row.phase!=='question') void refresh(row.id);
      setPeek(false);
      ping();
    } catch (e) {
      setError(t(liveErrorKey(e)));
    } finally {
      setBusy(false);
    }
  }

  async function start(questions: LiveQuestion[], replace=false) {
    const quiz=(questions[0] as HostQuestion)?.partyPlan?.find(p=>p.game==='quiz')
    const bonus=quiz?(quiz.bonus??speedBonus):true
    if (preview) {
      const now = new Date(historyClock.dateNow()).toISOString();
      setSession({ id: 'preview', code: '------', title, questions, speed_bonus: bonus, phase: 'lobby', q_index: -1, q_started_at: null, created_at: now, ended_at: null });
      setPlayers([]);
      setAnswers([]);
      return true;
    }
    setBusy(true);
    setError(null);
    try {
      if(session&&!replace){
        // Change only the unstarted room. Joined students retain the same code and token.
        const {data,error}=await supabase.from('live_sessions').update({questions,speed_bonus:bonus})
          .eq('id',session.id).eq('phase','lobby').is('ended_at',null).select().single()
        if(error)throw error
        setSession(data as LiveSession)
        history?.clear()
        ping()
        return true
      }
      if(session){
        await liveHostSet(session.id,'ended',-1)
        ping()
        setSession(null)
        setPlayers([])
        setAnswers([])
      }
      setQr(null)
      const row = await liveHostCreate({ title, questions, classId, templateId, speedBonus:bonus });
      setSession(row);
      setRoundIntro(null);
      history?.clear();
      return true;
    } catch (e) {
      setError(t(liveErrorKey(e)));
      return false;
    } finally {
      setBusy(false);
    }
  }

  /** "다음" 한 버튼으로 흐름을 넘긴다 — 라운드가 바뀌면 라운드 소개를 먼저. */
  async function startMatch(match:PartyMatch){
    if(!session||busy||formation==null)return
    if(session.questions[formation]?.round?.includes(marker))armEffects()
    setBusy(true)
    setError(null)
    try{
      const {data,error}=await supabase.rpc('live_start_match',{p_session_id:session.id,p_q_index:formation,p_match:match})
      if(error){
        void refresh(session.id)
        setError(error.message.includes('roster_changed')?'참가자가 변경됐어요. 명단을 다시 확인해 주세요.':
          error.code==='PGRST202'?'팀전 서버 업데이트가 필요해요.':'시작하지 못했어요. 인원과 연결을 확인해 주세요.')
        return
      }
      setSession(data as LiveSession)
      const started=Date.now()
      setStartLocal(started)
      setNow(started)
      setFormation(null)
      setVillageRoom(null)
      setPeek(false)
      history?.clear()
      ping()
    }catch{setError('연결을 확인하고 다시 시작해 주세요.')}
    finally{setBusy(false)}
  }

  function next() {
    if (!session||frozen||working) return;
    if (gameOf(qs[0])) {
      const step=nextPartyStep(qs,qIndex,session.phase,raceOver)
      if(!preview&&step.phase==='question'&&(phase==='lobby'||phase==='leaderboard')){
        setError(null)
        return setFormation(step.index)
      }
      return void go(step.phase,step.index)
    }
    if (roundIntro != null) {
      const i = roundIntro;
      setRoundIntro(null);
      void go('question', i);
      return;
    }
    if (phase === 'question') return void go('reveal', qIndex);
    if (phase === 'reveal') return void go('leaderboard', qIndex);
    // lobby / leaderboard → 다음 문제
    const ni = qIndex + 1;
    if (ni >= qs.length) return void go('final', qIndex);
    const round = qs[ni].round?.trim();
    if (round && round !== qs[qIndex]?.round?.trim()) {
      setRoundIntro(ni);
      return;
    }
    void go('question', ni);
  }

  const secs = current?.seconds ?? 20;
  const racing=gameOf(current)==='race'
  const serverStart=Date.parse(session?.q_started_at??'')
  const deadline=current?.raceEndsAt==null?undefined:
    current.raceEndsAt+(Number.isFinite(serverStart)&&startLocal!=null?startLocal-serverStart:0)
  const raceTime=raceClock({seconds:secs,raceEndsAt:deadline},startLocal??now,now)
  const raceOver=racing&&raceTime.left===0
  const gateKey=session?.id+'-'+qIndex
  const remaining =
    phase === 'question' && startLocal != null && current?.kind !== 'buzzer'
      ? Math.min(secs, Math.max(0, Math.ceil(secs - (now - startLocal) / 1000)))
      : null;
  const passed = racing && (phase==='reveal' ||
    (phase==='question' && (raceOver||skippedGate===gateKey||gateComplete(players,currentAnswers,raceTime.gate))))
  const finishGate = racing && !current?.raceSeconds && gameOf(qs[qIndex+1])!=='race'
  const enableAudio=useGameSoundOn()
  const itemMode=racing&&current?.round?.includes(marker)
  const board=useItemBoard(session,players,answers,!!(itemMode&&passed&&finishGate),!!preview,deadline,frozen)
  useGameHistoryEffect(()=>{
    if(!passed || busy || error || !session || frozen || working) return
    // Give the last kart time to cross. Stable dependencies keep polling
    // and clock ticks from repeatedly postponing the same transition.
    const timer=clock.setTimeout(next,raceOver?0:finishGate?(itemMode?finishMs+400:1250):650)
    return ()=>clock.clearTimeout(timer)
  },[passed,busy,error,session?.id,qIndex,phase,finishGate,raceOver,clock,frozen,working],false,'quizshow-race-gate')
  // 듣기 라운드: 문제가 열릴 때 한 번 읽어 준다(다시 듣기 버튼도 있음)
  useGameHistoryEffect(() => {
    if (phase === 'question' && current?.style === 'listen' && current.speak) {
      const id = clock.setTimeout(() => speak(current.speak ?? ''), 600);
      return () => clock.clearTimeout(id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, qIndex], false, "app/src/components/QuizShowHost.tsx:effect8");

  // ---- 소리(칠판에서만 — 학생 휴대폰에는 안 난다) ----
  const sfx = useGameSfx('quizshow');
  useBgm(sfx.lobby, phase === 'lobby' && roundIntro == null, 0.3);
  useBgm(sfx.bgm, !frozen && !racing && phase === 'question', 0.18);
  useBgm('/live-party/turbo-bay.mp3', !frozen && racing && (phase === 'question' || phase === 'reveal'), 0.2);
  const playerCount = players.length;
  const prevPlayers = useRef(playerCount);
  useGameHistoryEffect(() => {
    if (phase === 'lobby' && playerCount > prevPlayers.current) playSfx(sfx.join, 0.7);
    prevPlayers.current = playerCount;
  }, [playerCount, phase, sfx.join], false, "app/src/components/QuizShowHost.tsx:effect9");
  // 부저 문제: 새로 누른 학생이 생길 때마다 삑
  const answerCount = currentAnswers.length;
  const prevAnswers = useRef(answerCount);
  useGameHistoryEffect(() => {
    if (phase === 'question' && current?.kind === 'buzzer' && answerCount > prevAnswers.current) playSfx(sfx.buzz);
    prevAnswers.current = answerCount;
  }, [answerCount, phase, current?.kind, sfx.buzz], false, "app/src/components/QuizShowHost.tsx:effect10");
  const timeUpFor = useRef(-1);
  useGameHistoryEffect(() => {
    if (!racing && remaining === 0 && timeUpFor.current !== qIndex) {
      timeUpFor.current = qIndex;
      playSfx(sfx.timeUp);
    }
  }, [remaining, qIndex, sfx.timeUp,racing], false, "app/src/components/QuizShowHost.tsx:effect11");
  const prevPhase = useRef(phase);
  useGameHistoryEffect(() => {
    if (phase !== prevPhase.current) {
      if (phase === 'reveal') playSfx(sfx.reveal);
      if (phase === 'final') playSfx(sfx.champion);
    }
    prevPhase.current = phase;
  }, [phase, sfx.reveal, sfx.champion], false, "app/src/components/QuizShowHost.tsx:effect12");
  // 라운드 소개: 뒤에 다른 라운드가 더 없으면 "Final round", 아니면 "Round"
  useGameHistoryEffect(() => {
    if (roundIntro == null) return;
    const name = qs[roundIntro]?.round?.trim();
    const later = qs.slice(roundIntro + 1).some((q) => q.round?.trim() && q.round.trim() !== name);
    playSfx(later ? sfx.round : sfx.finalRound);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roundIntro], false, "app/src/components/QuizShowHost.tsx:effect13");

  async function judge(a: LiveAnswer, correct: boolean) {
    setAnswers((prev) => prev.map((x) => (x.id === a.id ? { ...x, correct, points: correct ? x.potential : 0 } : x)));
    if (preview) return;
    try {
      await liveJudge(a, correct);
    } catch (e) {
      setError(t(liveErrorKey(e)));
      if (session) void refresh(session.id);
    }
  }

  async function kick(p: LivePlayer) {
    if (!confirm(t('liveQuiz.kickConfirm', { name: p.nickname }))) return;
    setPlayers((prev) => prev.filter((x) => x.id !== p.id));
    try {
      await liveKick(p.id);
      history?.clear();
    } catch (e) {
      setError(t(liveErrorKey(e)));
    }
  }

  const village=(qs[0] as HostQuestion|undefined)?.villagePlan
  const villageFirst=!!village&&(qs[0] as HostQuestion).partyPlan?.[0].villageAt===0
  const villageDue=!!village&&!preview&&villageTurn(phase,qIndex,current)
  const upcoming=gameOf(qs[qIndex+1])
  async function openVillage(){
    if(!session||busy||!village)return
    if(!players.length||players.length>32)return
    setBusy(true)
    setError(null)
    try{
      // Close entry before reading the roster. Index -1 leaves question 0 for
      // live_start_match and keeps every phone on its existing join token.
      if(phase==='lobby'){
        const waiting=await liveHostSet(session.id,'leaderboard',-1)
        setSession(waiting)
        ping()
        void refresh(session.id)
      }
      const {data,error}=await supabase.from('live_players').select('id,token,nickname').eq('session_id',session.id).order('joined_at').order('id')
      if(error||!data?.length||data.length>32||data.some(row=>!row.token))throw Error()
      const lastGame=gameOf(current)
      const last=lastGame&&session.party_matches?.[lastGame]
      const guests=await Promise.all(data.map(async row=>({
        id:row.id,nickname:row.nickname,ticket:await linkedSeat(row.token),team:last?.teams[row.id]
      })))
      setVillageRoom({id:session.id,guests})
    }catch{setError('마을 입장 정보를 불러오지 못했어요. 참가자 1~32명과 연결 상태를 확인하고 다시 눌러 주세요.')}
    finally{setBusy(false)}
  }
  function endContest() {
    if (!preview && !confirm(t('liveQuiz.endConfirm'))) return;
    void go('ended', qIndex);
  }

  /* ---------- 화면 ---------- */
  const stage = 'relative flex min-h-[62vh] flex-col overflow-hidden rounded-[24px] voca-host [container-type:inline-size]';
  const bigBtn =
    'flex items-center gap-2 rounded-full bg-warm-yellow px-7 py-3 text-[clamp(16px,1.6cqw,26px)] font-bold text-deep-navy shadow-lg transition-transform hover:scale-[1.03] disabled:opacity-50';

  const forming=formation==null?undefined:gameOf(qs[formation])
  const formationPanel=session&&forming&&(phase==='lobby'||phase==='leaderboard')?<PartyFormation
    itemRace={forming==='race'&&formation!=null&&qs[formation]?.round?.includes(marker)}
    key={session.id+forming} game={forming} players={players} busy={busy} error={error}
    previous={session.party_matches?.[forming==='quiz'?'race':'quiz']}
    cancel={()=>{setFormation(null);setError(null)}} start={startMatch}/>:null
  if(formationPanel&&!villageRoom)return <>{controls}{formationPanel}</>
  if (!session || (phase==='lobby' && roundIntro==null)) return (
    <PartyLobby controls={controls} library={library} quizConfig={quizConfig} questions={questions} title={title} busy={busy} preview={preview}
      speedBonus={speedBonus} error={error} start={start} session={session} players={players}
      qr={qr} next={villageFirst?openVillage:next} end={endContest} kick={kick}/>
  )
  if(villageDue&&qIndex===-1&&!villageRoom){
    return <div className="party"><section className="party-panel">
      <h2>영어 마을 대작전</h2>
      {error&&<p role="alert">{error}</p>}
      <button className="party-start" disabled={busy||!players.length} onClick={openVillage}>{busy?'마을 준비 중…':'마을 입장'}</button>
      <button disabled={busy} onClick={endContest}>{t('liveQuiz.end')}</button>
    </section></div>
  }
  if(village&&villageRoom?.id===session.id&&villageDue){
    const guests=villageRoom.guests
    return <>{formationPanel}<div style={{height:'90dvh',display:formationPanel?'none':'flex',flexDirection:'column'}}>
      <div className="flex items-center justify-between bg-deep-navy px-4 py-2 text-white">
        <b>영어 마을 대작전 · {village.name} · {guests.length}명</b>
        {controls}
        {error&&<span role="alert">{error}</span>}
        {upcoming&&<button className="rounded-full bg-warm-yellow px-4 py-2 font-bold text-deep-navy"
          disabled={busy} onClick={next}>다음 게임 · {gameNames[upcoming]} →</button>}
        <button disabled={busy} onClick={endContest}>대회 끝내기</button>
      </div>
      <Suspense fallback={<p>마을 준비 중…</p>}><LinkedVillage frozen={frozen} plan={{...village,humans:guests.length}} game="villageQr" guests={guests} present/></Suspense>
    </div></>
  }
  const party=gameOf(qs[0])
  const afterReveal=party?(!upcoming?'종합 순위 보기':upcoming===gameOf(current)?'다음 문제':'중간 순위 보기'):t('liveQuiz.showRanking')

  const header = (
    <div className="flex flex-wrap items-center gap-3 px-5 pt-4 text-[clamp(12px,1.2cqw,18px)] text-white/80">
      <span className="voca-code">
        {preview ? t('liveQuiz.previewOpen') : <>{t('liveQuiz.codeLabel')} <strong>{session.code}</strong></>}
      </span>
      {roundIntro != null && <span>{t('liveQuiz.roundReady', { round: qs[roundIntro].round?.split(' · ')[0] })}</span>}
      {roundIntro == null && current && phase !== 'lobby' && (
        <span>
          {current.raceGate?<>{current.round} · {current.raceGate}번째 관문</>:<>
            {t('liveQuiz.questionOf', { n: qIndex + 1, total: qs.length })}
            {current.round ? ' · '+current.round : ''}
          </>}
        </span>
      )}
      <span className="ml-auto flex items-center gap-1">
        <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>group</span>
        {t('liveQuiz.participating', { count: players.length })}
      </span>
      {controls}
      {racing&&phase==='question'&&raceTime.left!=null&&<b>경기 {clockText(raceTime.left)}</b>}
      {racing&&phase==='question'&&!secs&&!passed&&<button disabled={busy} onClick={()=>setSkippedGate(gateKey)}
        className="rounded-full bg-white px-4 py-2 font-bold text-deep-navy">{finishGate?'결승으로':'다음 관문'} →</button>}
      <button type="button" disabled={busy} onClick={endContest} className="rounded-full px-3 py-1 text-white/60 hover:bg-white/10 hover:text-white">
        {t('liveQuiz.end')}
      </button>
    </div>
  );

  const footer = (label: string, icon = 'arrow_forward', disabled = false) => (
    <div className="flex items-center justify-end gap-3 px-5 pb-5">
      {error && <span className="mr-auto rounded-lg bg-error px-3 py-1.5 text-on-error">{error}</span>}
      <button type="button" className={bigBtn} disabled={busy || disabled} onClick={next}>
        {label}
        <span className="material-symbols-outlined">{icon}</span>
      </button>
    </div>
  );

  // 라운드 소개
  if (roundIntro != null) {
    const q = qs[roundIntro];
    return (
      <div className={stage}>
        {header}
        <div className="voca-intro flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
          {q.style === 'picture' ? <div aria-hidden="true" className="voca-landscape"><i /></div> : q.kind === 'buzzer' ? <div aria-hidden="true" className="voca-phone"><i /><span>👆</span></div> : <span className="material-symbols-outlined" style={{ fontSize: 'clamp(44px,6cqw,96px)' }}>{KIND_ICON[q.style ?? q.kind]}</span>}
          <h2 className="text-[clamp(30px,5cqw,80px)] font-bold">{q.round}</h2>
          <p className="max-w-3xl text-[clamp(15px,1.8cqw,28px)] text-white/80">{t(`liveQuiz.howTo_${q.style ?? q.kind}`)}</p>
        </div>
        {footer(t('liveQuiz.openQuestion'), 'play_arrow')}
      </div>
    );
  }

  // 순위
  if (phase === 'leaderboard' || phase === 'final') {
    if(party){
      const games=[...new Set(qs.map(gameOf))].filter(g=>g!=null)
      const subtotals=games.map(g=>new Map(liveRanking(players,answers.filter(a=>gameOf(qs[a.q_index])===g)).map(row=>[row.player.id,row.score])))
      return <div className="party">
        <h2>{board&&games.length===1?'아이템전 결과':phase==='final'&&!villageDue?'종합 순위':'중간 순위'}</h2>
        <section className="party-panel">
          {controls}
          <div style={{maxHeight:'44vh',overflow:'auto'}}>
            {board&&<table className="party-results">
              <caption>아이템전 · 최종 주행 순위</caption>
              <thead><tr><th>순위</th><th>카트</th><th>주행 거리</th></tr></thead>
              <tbody>{board.cars.map(c=><tr key={c.i}><td>{c.rank}위</td>
                <td>{session.party_matches?.race?.mode==='solo'?players[c.i]?.nickname:(c.i+1)+'팀'}</td>
                <td>{c.distance.toFixed(1)} m</td></tr>)}</tbody>
            </table>}
            {board&&<details><summary>학습 결과 · 정답률과 복습할 문제</summary>
              {players.map(p=>{
                const rows=qs.flatMap((q,i)=>gameOf(q)==='race'?[{q,a:answers.find(a=>a.player_id===p.id&&a.q_index===i)}]:[])
                const correct=rows.filter(r=>r.a?.correct).length
                return <p key={p.id}>{p.nickname} · {correct}/{rows.length} ({Math.round(100*correct/rows.length)}%)　
                  {rows.filter(r=>!r.a?.correct).map(({q,a})=>q.prompt+(a?'':' (미응답)')).join(' / ')}</p>
              })}
            </details>}
            {games.map((g,i)=>{
              if(board&&g==='race')return null
              const rows=teamStandings(players,subtotals[i],session.party_matches?.[g])
              return rows.length>0&&<table className="party-results" key={g}>
                <caption>{gameNames[g]} 팀 순위</caption>
                <thead><tr><th>순위</th><th>팀</th><th>참가자</th><th>평균</th></tr></thead>
                <tbody>{rows.map(r=><tr key={r.number}><td>{r.rank}위</td><td>{r.number}팀</td>
                  <td>{r.members.map(p=>p.nickname).join(', ')}</td><td>{r.score}점</td></tr>)}</tbody>
              </table>
            })}
            <table className="party-results">
              <caption>{board?'개인 퀴즈 점수 · 주행 순위와 별도':'개인 순위'}</caption>
              <thead><tr><th>순위</th><th>참가자</th>{games.map(g=><th key={g}>{gameNames[g]}</th>)}<th>합계</th></tr></thead>
              <tbody>{ranking.map(r=><tr key={r.player.id}>
                <td>{ranking.findIndex(x=>x.score===r.score)+1}위</td><td>{r.player.nickname}</td>
                {subtotals.map((scores,i)=><td key={i}>{scores.get(r.player.id)}</td>)}<td><b>{r.score}점</b></td>
              </tr>)}</tbody>
            </table>
          </div>
          {preview&&<p>실제 경기에서는 참가자별 점수를 합산해요.</p>}
          {error&&<p role="alert">{error}</p>}
          {villageDue&&<button className="party-start" disabled={busy||!players.length||players.length>32} onClick={openVillage}>같은 참가자로 영어 마을 시작 →</button>}
          {phase==='final'||villageDue?<button className={villageDue?'':'party-start'} disabled={busy} onClick={endContest}>{t('liveQuiz.end')}</button>:
            <button className="party-start" disabled={busy} onClick={next}>{upcoming&&gameNames[upcoming]} 경기 방식 선택 →</button>}
        </section>
      </div>
    }
    const top = ranking.slice(0, phase === 'final' ? 3 : 8);
    const max = Math.max(1, ...ranking.map((r) => r.score));
    return (
      <div className={stage}>
        {header}
        <div className="flex flex-1 flex-col items-center gap-4 p-6">
          <h2 className="text-[clamp(24px,3.6cqw,56px)] font-bold">
            {phase === 'final' ? t('liveQuiz.finalTitle') : t('liveQuiz.leaderboardTitle')}
          </h2>
          {phase === 'final' ? (
            <div className="flex w-full max-w-4xl items-end justify-center gap-[2cqw]" style={{ height: "clamp(260px, 36cqw, 520px)" }}>
              {[1, 0, 2].map((i) => {
                const r = top[i];
                if (!r) return <div key={i} className="flex-1" />;
                const h = ['62%', '46%', '34%'][i];
                return (
                  <div key={r.player.id} className="flex flex-1 flex-col items-center justify-end" style={{ height: '100%' }}>
                    <span className="material-symbols-outlined" style={{ fontSize: 'clamp(28px,4cqw,64px)',  color: ['#FFD54F', '#cfd8dc', '#d7a26b'][i] }}>
                      {i === 0 ? 'trophy' : 'workspace_premium'}
                    </span>
                    <div className="mb-2 max-w-full truncate text-[clamp(16px,2.4cqw,40px)] font-bold">{r.player.nickname}</div>
                    <div className="mb-2 text-[clamp(13px,1.5cqw,24px)] tabular-nums text-white/80">{r.score.toLocaleString()}</div>
                    <div
                      className="flex w-full items-start justify-center rounded-t-2xl pt-3 text-[clamp(30px,5cqw,80px)] font-bold"
                      style={{ height: h, background: ['#FFD54F', '#b0bec5', '#c98b52'][i], color: '#16213e' }}
                    >
                      {i + 1}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <ol className="w-full max-w-3xl space-y-2">
              {top.map((r, i) => (
                <li key={r.player.id} className="flex items-center gap-3">
                  <span className="w-8 text-right text-[clamp(16px,2cqw,30px)] font-bold tabular-nums text-warm-yellow">{i + 1}</span>
                  <div className="relative h-[clamp(34px,4.4cqw,64px)] flex-1 overflow-hidden rounded-xl bg-white/10">
                    <div className="absolute inset-y-0 left-0 rounded-xl bg-[#2f6fdb] transition-all duration-700" style={{ width: `${Math.max(8, (r.score / max) * 100)}%` }} />
                    <div className="relative flex h-full items-center justify-between px-4 text-[clamp(15px,1.9cqw,30px)] font-bold">
                      <span className="truncate">{r.player.nickname}</span>
                      <span className="tabular-nums">{r.score.toLocaleString()}</span>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          )}
          {phase === 'final' && ranking.length > 3 && (
            <div className="flex max-w-4xl flex-wrap justify-center gap-2 text-[clamp(12px,1.3cqw,20px)] text-white/75">
              {ranking.slice(3).map((r, i) => (
                <span key={r.player.id} className="rounded-full bg-white/10 px-3 py-1">
                  {i + 4}. {r.player.nickname} · {r.score.toLocaleString()}
                </span>
              ))}
            </div>
          )}
        </div>
        {phase === 'final' ? (
          <div className="flex justify-end px-5 pb-5">
            <button type="button" className={bigBtn} onClick={endContest}>
              {t('liveQuiz.end')}
              <span className="material-symbols-outlined">flag</span>
            </button>
          </div>
        ) : (
          footer(qIndex + 1 >= qs.length ? t('liveQuiz.toFinal') : t('liveQuiz.nextQuestion'))
        )}
      </div>
    );
  }

  if (!current) return null;
  const revealed = phase === 'reveal';
  if(racing)return <div className={stage}>
    {header}
    <PartyRace frozen={frozen} board={board&&{...board,sound:board.sound&&enableAudio&&!frozen}} session={session} players={players} answers={answers} deadline={deadline} remaining={raceTime.gate} preview={preview} passed={passed}/>
    {error&&footer('다시 연결','refresh')}
  </div>
  const counts = (current.choices ?? ['O', 'X']).map((_, i) => currentAnswers.filter((a) => a.choice === i).length);

  return (
    <div className={stage}>
      {header}
      <div className="voca-body">
        <section className="voca-question">
        <div className="flex items-center gap-4">
          {current.kind !== 'buzzer' && (
            <div style={{visibility: remaining == null ? 'hidden' : 'visible'}}
              className={`flex h-[clamp(56px,7cqw,110px)] w-[clamp(56px,7cqw,110px)] shrink-0 items-center justify-center rounded-full text-[clamp(22px,3.2cqw,52px)] font-bold tabular-nums ${
                remaining != null && remaining <= 5 ? 'bg-error text-on-error' : 'bg-white/15'
              }`}
            >
              {remaining}{t('liveQuiz.timeUnit')}
            </div>
          )}
          <div className="min-w-0 flex-1 text-center">
            {current.style === 'scramble' ? (
              <div className="flex flex-wrap justify-center gap-[1cqw]">
                {current.prompt.split(/\s+/).filter(Boolean).map((ch, i) => (
                  <span
                    key={i}
                    className="flex h-[clamp(44px,6.4cqw,110px)] w-[clamp(44px,6.4cqw,110px)] items-center justify-center rounded-2xl bg-warm-yellow text-[clamp(26px,4.4cqw,76px)] font-black uppercase text-deep-navy shadow-lg"
                    style={{ transform: `rotate(${((i * 37) % 11) - 5}deg)` }}
                  >
                    {ch}
                  </span>
                ))}
              </div>
            ) : (
              <div className="whitespace-pre-line break-words text-[clamp(26px,4.6cqw,78px)] font-bold leading-tight">{current.prompt}</div>
            )}
            {current.style === 'listen' && (
              <div className="mt-3 flex flex-col items-center gap-2">
                <button
                  type="button"
                  onClick={() => speak(current.speak ?? '')}
                  className="flex items-center gap-2 rounded-full bg-white/15 px-6 py-2 text-[clamp(16px,2cqw,32px)] font-bold hover:bg-white/25"
                >
                  <span className="material-symbols-outlined" style={{ fontSize: '1.3em' }}>volume_up</span>
                  {t('liveQuiz.listenAgain')}
                </button>
                {revealed && <div className="text-[clamp(30px,5cqw,84px)] font-black text-warm-yellow">{current.speak}</div>}
              </div>
            )}
          </div>
          <div className="shrink-0 text-center text-[clamp(12px,1.3cqw,20px)] text-white/75">
            <div className="text-[clamp(22px,3cqw,48px)] font-bold tabular-nums text-white">{currentAnswers.length}</div>
            {current.kind === 'buzzer' ? t('liveQuiz.buzzes') : t('liveQuiz.answers')}
          </div>
        </div>
        {current.imageUrl && (
          <img src={current.imageUrl} alt="" className="mx-auto max-h-[28vh] rounded-2xl bg-white object-contain p-2" />
        )}
        {current.style === 'picture' && current.revealImage && (
          // 그림 보고 맞히기: 흐리게 시작해 제한 시간의 80% 동안 점점 선명해진다(정답 공개 땐 바로 선명)
          <div className="voca-picture mx-auto overflow-hidden rounded-2xl bg-white p-2">
            <img
              key={current.id}
              src={current.revealImage}
              alt=""
              className="max-h-[32vh] object-contain"
              style={{
                filter: revealed || remaining == null ? 'blur(0px)' : `blur(${Math.round(28 * Math.min(1, remaining / Math.max(1, (current.seconds ?? 20) * 0.8)))}px)`,
                transition: 'filter 0.4s linear',
              }}
            />
          </div>
        )}

        </section>
        {(current.kind === 'choice' || current.kind === 'ox') && (
          <div className={`voca-options ${current.kind === 'ox' ? 'voca-ox' : ''}`}>
            {(current.kind === 'ox' ? ['O','X'] : current.choices ?? []).map((choice, i) => {
              const correct = revealed && i === current.correctIndex;
              return <div key={i} className="voca-option" data-correct={correct ? (current.kind === 'ox' && i === 1 ? 'x' : 'yes') : undefined}>
                {correct && <strong className="voca-badge">{t('liveQuiz.rightBadge')}</strong>}
                <span className="voca-option-text">{current.style === 'picture' && <small>{liveChoiceLabel(i)} </small>}{choice}</span>
                <span className="voca-count" style={{ visibility: revealed ? 'visible' : 'hidden' }}>{t('liveQuiz.peopleCount', { count: counts[i] })}</span>
              </div>;
            })}
          </div>
        )}

        {(current.kind === 'text' || current.kind === 'buzzer') && !revealed && (
          <div className="flex flex-1 flex-col items-center justify-center gap-3">
            <p className="text-[clamp(15px,1.9cqw,30px)] text-white/80">{t(`liveQuiz.howTo_${current.style ?? current.kind}`)}</p>
            {current.kind === 'buzzer' && <BuzzList answers={currentAnswers} nameOf={nameOf} onJudge={judge} startedAt={session.q_started_at} />}
            <button
              type="button"
              onPointerDown={() => setPeek(true)}
              onPointerUp={() => setPeek(false)}
              onPointerLeave={() => setPeek(false)}
              onPointerCancel={() => setPeek(false)}
              onBlur={() => setPeek(false)}
              onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); setPeek(true); } }}
              onKeyUp={() => setPeek(false)}
              className="rounded-full border border-white/25 px-4 py-1.5 text-[clamp(12px,1.2cqw,18px)] text-white/70 hover:bg-white/10"
            >
              {peek ? `${t('liveQuiz.answerIs')} ${current.answer}` : t('liveQuiz.peek')}
            </button>
          </div>
        )}

        {current.kind === 'text' && revealed && (
          <TextAnswers answers={currentAnswers} correct={current.answer ?? ''} nameOf={nameOf} onJudge={judge} />
        )}

        {current.kind === 'buzzer' && revealed && (
          <div className="flex flex-1 flex-col items-center justify-center gap-3">
            <div className="text-[clamp(14px,1.6cqw,24px)] text-white/70">{t('liveQuiz.answerIs')}</div>
            <div className="text-[clamp(36px,6cqw,100px)] font-bold text-warm-yellow">{current.answer}</div>
            <div className="text-[clamp(15px,1.9cqw,30px)]">
              {currentAnswers.filter((a) => a.correct).map((a) => nameOf(a.player_id)).join(', ') || t('liveQuiz.nobody')}
            </div>
          </div>
        )}
      </div>
      {phase === 'question'
        ? footer(t('liveQuiz.reveal'), 'visibility')
        : footer(afterReveal, 'leaderboard')}
    </div>
  );
}

const KIND_ICON: Record<string, string> = {
  choice: 'grid_view',
  ox: 'rule',
  text: 'edit_note',
  buzzer: 'campaign',
  picture: 'image_search',
  listen: 'hearing',
  scramble: 'shuffle',
  blank: 'format_quote',
};

/** 부저를 누른 순서 — 맨 앞 판정 전 학생에게 정답/오답 버튼. */
function BuzzList({
  answers,
  nameOf,
  onJudge,
  startedAt,
}: {
  answers: LiveAnswer[];
  nameOf: (id: string) => string;
  onJudge: (a: LiveAnswer, ok: boolean) => void;
  startedAt: string | null;
}) {
  const { t } = useTranslation();
  const ordered = [...answers].sort((a, b) => a.answered_at.localeCompare(b.answered_at));
  const turn = ordered.find((a) => a.correct == null);
  const t0 = startedAt ? Date.parse(startedAt) : null;
  if (ordered.length === 0) {
    return <div className="animate-pulse text-[clamp(20px,3cqw,48px)] font-bold text-warm-yellow">{t('liveQuiz.waitBuzz')}</div>;
  }
  return (
    <ol className="w-full max-w-2xl space-y-2">
      {ordered.slice(0, 6).map((a, i) => (
        <li
          key={a.id}
          className={`flex items-center gap-3 rounded-2xl px-4 py-2 text-[clamp(16px,2.2cqw,36px)] font-bold ${
            a === turn ? 'bg-warm-yellow text-deep-navy' : a.correct ? 'bg-[#2e9e5b]' : a.correct === false ? 'bg-white/10 text-white/50 line-through' : 'bg-white/10'
          }`}
        >
          <span className="w-8 tabular-nums">{i + 1}</span>
          <span className="min-w-0 flex-1 truncate">{nameOf(a.player_id)}</span>
          {t0 != null && <span className="text-[0.55em] tabular-nums opacity-70">+{((Date.parse(a.answered_at) - t0) / 1000).toFixed(2)}s</span>}
          {a === turn && (
            <>
              <button type="button" onClick={() => onJudge(a, true)} className="rounded-full bg-[#2e9e5b] px-4 py-1 text-[0.6em] text-white">
                {t('liveQuiz.judgeRight')}
              </button>
              <button type="button" onClick={() => onJudge(a, false)} className="rounded-full bg-[#e5484d] px-4 py-1 text-[0.6em] text-white">
                {t('liveQuiz.judgeWrong')}
              </button>
            </>
          )}
        </li>
      ))}
    </ol>
  );
}

/** 주관식 답 모아 보기 — 같은 답끼리 묶고, 틀린 답도 선생님이 "정답 인정"할 수 있다. */
function TextAnswers({
  answers,
  correct,
  nameOf,
  onJudge,
}: {
  answers: LiveAnswer[];
  correct: string;
  nameOf: (id: string) => string;
  onJudge: (a: LiveAnswer, ok: boolean) => void;
}) {
  const { t } = useTranslation();
  const groups = new Map<string, { text: string; list: LiveAnswer[] }>();
  for (const a of answers) {
    const key = norm(a.answer ?? '');
    const g = groups.get(key) ?? { text: (a.answer ?? '').trim(), list: [] };
    g.list.push(a);
    groups.set(key, g);
  }
  const rows = [...groups.values()].sort((a, b) => Number(!!b.list[0].correct) - Number(!!a.list[0].correct) || b.list.length - a.list.length);
  return (
    <div className="flex flex-1 flex-col gap-3">
      <div className="text-center">
        <span className="text-[clamp(14px,1.6cqw,24px)] text-white/70">{t('liveQuiz.answerIs')} </span>
        <span className="text-[clamp(30px,4.6cqw,76px)] font-bold text-[#075acb]">{correct}</span>
      </div>
      {rows.length === 0 && <div className="text-center text-white/50">{t('liveQuiz.noAnswers')}</div>}
      <div className="grid gap-2 sm:grid-cols-2">
        {rows.map((g) => {
          const ok = !!g.list[0].correct;
          return (
            <div key={g.text} className={`flex items-center gap-3 rounded-2xl px-4 py-2 ${ok ? 'bg-[#2e9e5b]' : 'bg-white/10'}`}>
              <span className="material-symbols-outlined" style={{ fontSize: 'clamp(18px,2cqw,30px)' }}>{ok ? 'check_circle' : 'cancel'}</span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[clamp(18px,2.4cqw,38px)] font-bold">{g.text || '—'}</div>
                <div className="truncate text-[clamp(11px,1.1cqw,17px)] text-white/75">{g.list.map((a) => nameOf(a.player_id)).join(', ')}</div>
              </div>
              <span className="rounded-full bg-black/20 px-2.5 py-0.5 text-[clamp(13px,1.4cqw,22px)] font-bold tabular-nums">{g.list.length}</span>
              <button
                type="button"
                onClick={() => g.list.forEach((a) => onJudge(a, !ok))}
                className="shrink-0 rounded-full border border-white/40 px-3 py-1 text-[clamp(11px,1.1cqw,16px)] hover:bg-white/15"
              >
                {ok ? t('liveQuiz.unaccept') : t('liveQuiz.accept')}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
