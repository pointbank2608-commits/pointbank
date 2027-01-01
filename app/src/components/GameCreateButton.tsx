import { instantStart } from '../lib/gamePreparation';
import { classroomGameRequirement, prepareClassroomGame } from '../lib/gameWorkspace';
import { parseTeacherWords, rememberWords } from '../lib/teacherWords';
import { historyKey } from '../lib/gameDiscovery';
import { WordPreview } from './WordEntry';
import { sampleActivityCards } from '../lib/quickActivity';
import NumberRangeFill from './NumberRangeFill';
import GameSourcePicker from './GameSourcePicker';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import { guideCatalogue, type GuideKind } from '../lib/gameGuide';
import { isFreeTierGame } from '../lib/gameCatalog';
import { useRecoverableField } from '../lib/useRecoverableField';
import type { FullCardItem } from '../lib/types';
import AccessibleDialog from './AccessibleDialog';

export const guideButton = 'min-h-12 rounded-xl border border-outline-variant bg-white px-5 py-3 text-base font-bold text-deep-navy focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-40';
const lines=(v:string)=>v.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
export default function GameCreateButton() {
  const {t,i18n}=useTranslation();const {session,academy,profile,hasFullAccess,isStaff}=useAuth();const navigate=useNavigate();
  const [open,setOpen]=useState(false);const [kind,setKind]=useState<GuideKind|null>(null);const [ready,setReady]=useState(false);
  const [listId,setListId]=useState<string>();
  const [text,setText]=useRecoverableField(kind==='word'?'teacher-word-input':`game-create:${kind||'word'}`);const [cards,setCards]=useState<FullCardItem[]>([]);
  useEffect(()=>{setOpen(false);setKind(null);setCards([]);},[session?.user.id,academy?.id]);
  if(!isStaff)return null;
  const close=()=>{setOpen(false);setKind(null);setReady(false);setCards([]);};
  const parse=()=>kind==='word'?parseTeacherWords(text):text.split(/\r?\n/).filter(s=>s.trim()).map((line,i)=>{const [word,...meaning]=line.split(/\t|\s*\|\s*/);return{id:`input-${i}`,word:word.trim(),meaning:meaning.join(' | ').trim(),imageUrl:null};});
  return <><button data-tour="create-game" className={`${guideButton} bg-primary! text-white!`} onClick={()=>setOpen(true)}>{t('guide.create')}</button>{open&&<AccessibleDialog label={t('guide.title')} onClose={close}>
    <div className="space-y-5 p-5 sm:p-8" data-game-create>
      <header className="flex items-start justify-between gap-3"><div className="min-w-0"><h2 className="text-2xl font-black">{t(!kind?'guide.title':ready||kind==='sample'?'guide.chooseGame':'guide.chooseContent')}</h2><p className="mt-2 text-on-surface-variant">{t('guide.intro')}</p></div><button className={`${guideButton} shrink-0 whitespace-nowrap`} onClick={close}>{t('guide.close')}</button></header>
      {!kind?<div className="grid gap-4 sm:grid-cols-2">{(['sample','word','sentence','names','numbers'] as const).map((k,i)=><button key={k} data-tour={`kind-${k}`} className={`${guideButton} min-h-36 text-left ${k==='sample'?'border-primary bg-sky-50!':''}`} onClick={()=>{setKind(k);setCards([]);}}><span aria-hidden className="mb-2 block text-3xl">{['▶','Aa','💬','👥','🔢'][i]}</span><span className="block text-xl">{t(`guide.${k}`)}</span><span className="mt-2 block font-normal text-on-surface-variant">{t(`guide.${k}Hint`)}</span></button>)}</div>:!ready&&kind!=='sample'?<>
        {kind==='numbers'?<NumberRangeFill existingLabels={lines(text)} onFill={(labels,replace)=>setText((replace?labels:[...lines(text),...labels]).join('\n'))} />:<GameSourcePicker kind={kind} onPick={(selected,list)=>{setListId(list?.id);setCards(selected);setReady(true);}} />}
        <label className="block font-bold">{t(kind==='names'?'guide.nameColumn':kind==='numbers'?'guide.numberColumn':'guide.paste')}<textarea data-tour="game-text" className="mt-2 min-h-44 w-full rounded-xl border p-3 font-normal" value={text} onChange={e=>setText(e.target.value)} placeholder={kind==='word'?'apple | 사과\nbanana | 바나나':kind==='sentence'?'I like apples.\nShe has a cat.':t('flow.participant',{n:1})+'\n'+t('flow.participant',{n:2})}/></label>{kind==='word'?<><p>{i18n.language.startsWith('en')?'Paste two columns or separate each pair with | or a comma.':'직접 입력 · 엑셀 붙여넣기 (예시 ice cream 아이스크림)'}</p><WordPreview cards={parse()}/></>:<p>{t('guide.pasteHint')}</p>}
        <button className={`${guideButton} bg-primary! text-white!`} data-tour="game-next" disabled={!text.trim()} onClick={()=>{setListId(undefined);setCards(parse());setReady(true);}}>{t('guide.next')}</button>

      </>:<><p>{t(`guide.${kind}`)}{cards.length?` · ${cards.length}`:''}</p><div className="grid max-h-[55dvh] gap-3 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">{guideCatalogue(kind).map(g=>{const locked=!hasFullAccess&&!isFreeTierGame(g.type, profile?.free_game_choices);const requirement = kind==='word' && instantStart(g.type) && !prepareClassroomGame(g.type,cards) ? classroomGameRequirement(g.type) : null;
        return <button key={g.type} data-kind={kind} data-tour={g.type==='wheel'?'wheel':undefined} className={`${guideButton} text-left`} disabled={locked || !!requirement} onClick={()=>{const owner = {ownerId:session?.user.id,academyId:academy?.id};
        if(kind==='word' && !listId) rememberWords(historyKey(owner.ownerId,owner.academyId),cards);
        // Instant-start games skip the setup guide and read their draft directly.
        const quickSource = (kind === 'word' && instantStart(g.type)) || (kind === 'sample' && g.type === 'wheel') ? {
          ...owner, id:kind==='sample'?'sample':listId||'temporary', kind:'word', name:kind === 'word' ? cards[0]?.word : t('quick.sampleTitle'),
          cards:kind === 'word' ? cards : sampleActivityCards('word'),
        } : undefined;
        navigate(g.path,{state:{guideLaunch:{kind,cards,...owner},quickSource}});close();}}>{g.cover&&<img className="mb-2 h-24 w-full rounded-lg object-cover" src={g.cover} alt="" loading="lazy"/>}<span className="block text-lg">{t(g.nameKey)}</span><span className="block font-normal">{t(g.descKey)}</span>{locked?<span>{t('guide.locked')}</span>:requirement&&<span className="text-error">{t(requirement.key,{count:requirement.count})}</span>}</button>;})}</div></>}
      {kind&&<button data-tour="game-back" className={guideButton} onClick={()=>{if(ready){setReady(false);setCards([]);}else setKind(null);}}>{t('guide.back')}</button>}
      <p className="text-sm text-on-surface-variant">{t('guide.temporary')}</p>
    </div>
  </AccessibleDialog>}</>;
}
