import {useGameWorkspace} from '../context/GameWorkspaceContext';
import { useGameEmbed } from '../context/GameEmbedContext';
import { useRef, useState } from 'react';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import { useGameTemplates } from '../lib/useGameTemplates';
import { createGameTemplate, renameGameTemplate } from '../lib/api';
import { sampleAdventure, adventureErrors, ADVENTURE_NAMES, hasAdventureRoundSettings, wordKey, type AdventureConfig, type AdventureRound, type AdventureType } from '../lib/adventureGames';
import { shuffled } from '../lib/storybook';
import { pictureQuizDeck } from '../lib/pictureWordQuestions';
import type { GameTemplate } from '../lib/types';
import GameThemeFrame from '../components/GameThemeFrame';
import AddActivityToLesson from '../components/AddActivityToLesson';
import AdventureGame from '../components/adventure/AdventureGame';
import AdventureEditor from '../components/adventure/AdventureEditor';

export default function AdventureGamePage({ type }: { type: AdventureType }) {
  const workspace=useGameWorkspace();
  const embed = useGameEmbed();
  const gameArea = useRef<HTMLDivElement>(null);
  const g=useGameTemplates({gameType:type,defaultItems:()=>[],defaultConfig:()=>({adventure:sampleAdventure(type)}),listKind:'all',hasPendingSettings:()=>pending});
  const {notify}=useToast();
  const {profile}=useAuth();
  const [fallback,setFallback]=useState(()=>({adventure:sampleAdventure(type)}));
  const [revision,setRevision]=useState(0);
  const [startRevision,setStartRevision]=useState<number>();
  const [busy,setBusy]=useState(false);
  const applying=useRef(false);
  const [pending,setPending]=useState(false);
  const [name,setName]=useState('');
  const [addLesson,setAddLesson]=useState(false);
  const selected=g.selected;
  const config=selected?.config.adventure || fallback.adventure;
  const validationOptions={pictureMode:!!selected?.config.pictureWordMode};
  const pictureDeck = selected?.config.pictureWordMode && hasAdventureRoundSettings(type)
    ? pictureQuizDeck(selected.config, [], config.choices) : undefined;
  const pictureRounds: AdventureRound[] | undefined = pictureDeck
    ? (type === 'wordclaw' && config.shuffle ? shuffled(pictureDeck) : pictureDeck).slice(0, config.count).map(row => {
      const choices = row.choices.map((word, index) => ({ id: `${row.id}-${index}`, word, meaning: '', tags: [] }));
      const word = choices[row.correctIndex];
      if (type === 'wordclaw' && row.imageUrl) return { kind: 'draw', id: row.id, picture: { imageUrl: row.imageUrl, answer: word.word, words: choices } };
      return { kind: 'vocab', id: row.id, word, choices, accepted: [wordKey(word.word)], imageUrl: row.imageUrl };
    })
    : undefined;
  async function apply(value: AdventureConfig, start=false) {
    if (adventureErrors(type,value,validationOptions).length || busy || applying.current) return;
    applying.current=true;
    setBusy(true);
    try {
      const next={...selected?.config,adventure:structuredClone(value)};
      // Teacher-authored rules now own the content; stale source adapters must not override it.
      delete next.classroomSource;
      const applied=await g.persistConfig(next,name.trim()||ADVENTURE_NAMES[type][0]);
      if(!applied)setFallback({adventure:structuredClone(value)});
      setPending(false);setRevision(n=>n+1);
      if(start&&workspace&&applied)workspace.startAppliedGame(applied.id);
      else {
        if(start&&!workspace){
          setStartRevision(revision+1);
          if (embed) requestAnimationFrame(() => gameArea.current?.scrollIntoView({ block: 'start' }));
        }
        notify('게임 설정을 적용했어요.');
      }
    } catch(e){notify(e instanceof Error?e.message:String(e),'error');throw e;}
    finally{applying.current=false;setBusy(false);}
  }
  async function save(copy: boolean) {
    if(!g.academy || !profile || busy || adventureErrors(type,config,validationOptions).length)return;
    setBusy(true);
    try {
      const title=name.trim() || `${ADVENTURE_NAMES[type][0]} · ${new Date().toLocaleDateString('ko-KR',{timeZone:'Asia/Seoul'})}`;
      if(!copy && selected){await renameGameTemplate(selected.id,title);g.setTemplates(old=>old.map(t=>t.id===selected.id?{...t,name:title}:t));}
      else {
        // The existing API enforces authentication and academy RLS.
        const saved=await createGameTemplate({academyId:g.academy.id,classId:g.classId,teacherId:profile.id,gameType:type,name:title,items:[],config:{...selected?.config,adventure:structuredClone(config)}});
        g.setTemplates(old=>[...old,saved]);g.setSelectedId(saved.id);
      }
      setName('');notify('게임을 저장했어요.');
    } catch(e){notify(e instanceof Error?e.message:String(e),'error');}finally{setBusy(false);}
  }
  const activity:GameTemplate=selected || {id:'adventure-preview',game_type:type,academy_id:g.academy?.id || '',class_id:g.classId,created_by:null,created_at:'',updated_at:'',items:[],name:ADVENTURE_NAMES[type][0],config:{adventure:config}};
  return <div ref={gameArea} className="space-y-4">
    {!g.loading && <GameThemeFrame gameType={type} onRestart={()=>setRevision(n=>n+1)}><AdventureGame key={`${type}:${selected?.id}:${revision}:${JSON.stringify(config)}`} type={type} config={config} preparedRounds={pictureRounds} autoStart={!workspace&&startRevision===revision} onRestart={()=>setRevision(n=>n+1)}/></GameThemeFrame>}
    {g.isStaff && !g.presenting && <>
      {!workspace&&<section className="ad-editor"><h2>{ADVENTURE_NAMES[type][0]} · 게임 준비</h2><p>콘텐츠를 적용하고 미리 본 다음 저장하세요. 제목을 비우면 자동으로 이름이 붙어요.</p><div className="ad-edit-row"><label>저장된 게임<select value={g.selectedId || ''} onChange={e=>{setPending(false);g.setSelectedId(e.target.value || null);}}><option value="">샘플 미리보기</option>{g.templates.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label><label>게임 제목 (선택)<input value={name} placeholder={selected?.name || ADVENTURE_NAMES[type][0]} onChange={e=>setName(e.target.value)}/></label></div><div className="ad-edit-row"><button className="ad-apply" disabled={busy || pending || !!adventureErrors(type,config,validationOptions).length} onClick={()=>void save(true)}>새 게임으로 저장</button>{selected && <button disabled={busy} onClick={()=>void save(false)}>제목 변경</button>}<button disabled={busy || pending || !!adventureErrors(type,config,validationOptions).length} onClick={()=>setAddLesson(true)}>수업에 삽입</button></div></section>}
      <AdventureEditor key={`${selected?.id}:${revision}:${JSON.stringify(config)}`} type={type} value={config} lists={g.wordLists} loading={g.wordListsLoading} busy={busy || g.loading} onApply={apply} onDirty={setPending} pictureMode={validationOptions.pictureMode}/>
    </>}
    {addLesson && <AddActivityToLesson activity={activity} onClose={()=>setAddLesson(false)}/>}
  </div>;
}

export function BalloonPopPage(){return <AdventureGamePage type="balloonpop"/>;}
export function WordTrainPage(){return <AdventureGamePage type="wordtrain"/>;}
export function WordFishingPage(){return <AdventureGamePage type="wordfishing"/>;}
export function SentenceRocketPage(){return <AdventureGamePage type="sentencerocket"/>;}
export function GrammarDetectivePage(){return <AdventureGamePage type="grammardetective"/>;}
export function TreasureHuntPage(){return <AdventureGamePage type="treasurehunt"/>;}
export function WordClawPage(){return <AdventureGamePage type="wordclaw"/>;}
