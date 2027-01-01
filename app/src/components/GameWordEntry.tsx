import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import { useGameWorkspace } from '../context/GameWorkspaceContext';
import { historyKey } from '../lib/gameDiscovery';
import { rememberWords, selectMaterial } from '../lib/teacherWords';
import { materialForGame } from '../lib/unifiedGameSettings';
import { starterCards } from '../lib/quickActivity';
import { isNativeGameReady } from '../lib/gamePreparation';
import type { FullCardItem, GameType } from '../lib/types';
import WordEntry from './WordEntry';

// Games requiring pictures, categories or custom question formats keep their own editors.
export function acceptsWordText(type:GameType) {
  return ['wheel','order','hangman','spellword','anagram','wordfishing','wordhoops','tugofwar','matchup','balloonpop','whackamole','flashcards','quiz','truefalse','typeanswer','findmissing','popcorn','passball','bomb','lastbox','mysterybox','shufflefind','telepathy'].includes(type);
}

export default function GameWordEntry({onClose, direct=false}: {onClose:()=>void;direct?:boolean}) {
  const en = useTranslation().i18n.language.startsWith('en');
  const { session, academy } = useAuth();
  const workspace = useGameWorkspace();
  const info = workspace?.info;
  const [editing,setEditing] = useState(direct);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  if (!workspace || !info?.selected || !session || !academy) return null;
  const simple = ['wheel','order','hangman','spellword','anagram','wordfishing'].includes(info.gameType);
  const apply = async (cards:FullCardItem[], sample=false) => {
    if (!info.selected || busy) return;
    const key = historyKey(session.user.id,academy.id);
    const name = sample ? (en?'Sample words':'샘플 단어') : (en?'My words':'내 단어');
    setBusy(true);
    setError('');
    try {
      const content = materialForGame(info.gameType, {id:sample?'sample':'temporary',academy_id:academy.id,created_by:session.user.id,
        name,kind:'word',class_id:null,updated_at:'',created_at:'',
        items:cards.map(c=>({...c,image_url:c.imageUrl,category:c.category??null}))}, info.selected.config);
      if (!content || !isNativeGameReady({game_type:info.gameType,...content})) {
        setError(en?'Check the number of words, meanings and required images.':'이 게임에 필요한 단어 수와 뜻, 그림을 확인해 주세요.');
        return;
      }
      if (content.config.setupKind==='names' || content.config.setupKind==='numbers') content.config.setupKind='word';
      if (info.gameType==='bomb') content.items=info.selected.items;
      await workspace.applyGuideAndPlay(content);
      if (sample) selectMaterial(key,'sample');
      else rememberWords(key,cards);
      onClose();
    } catch { setError(en?'Could not apply these words.':'단어를 적용하지 못했어요. 내용을 확인해 주세요.'); }
    finally {setBusy(false);}
  };
  return <>
    {editing ? <WordEntry paired={!simple} label={en?'Play with these words':'이 단어로 시작'} onApply={cards=>void apply(cards)}
      busy={busy} onCancel={()=>{setError('');if(direct) onClose();else setEditing(false);}}/> :
      <div className="quick-word-choices">
        <button type="button" onClick={()=>setEditing(true)}>{en?'Type or paste from Excel':'직접 입력 · 엑셀 붙여넣기'}</button>
        <button type="button" disabled={busy} onClick={()=>void apply(starterCards,true)}>{en?'Use sample':'샘플 단어로 시작'}</button>
      </div>}
    {error && <p role="alert" className="text-error">{error}</p>}
  </>;
}
