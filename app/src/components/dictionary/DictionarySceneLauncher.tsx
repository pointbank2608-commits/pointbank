import {worldFor} from '../../lib/wordWorlds';
import {lazy,Suspense,useMemo,useState} from 'react';
import {useTranslation} from 'react-i18next';
import type {WordBankEntry} from '../../lib/types';
import {dictionaryScene,categoryTargets} from '../../lib/dictionaryScenes';
import './dictionary-scenes.css';
const DictionarySceneGame=lazy(()=>import('./DictionarySceneGame'));
export default function DictionarySceneLauncher({category,entries}:{category:string;entries:WordBankEntry[]}){
 const {t,i18n}=useTranslation();const [mode,setMode]=useState<'learn'|'quiz'|null>(null);
 const scene=useMemo(()=>dictionaryScene(category),[category]);const targets=useMemo(()=>categoryTargets(scene,entries),[scene,entries]);
 const pictures=targets.filter(s=>s.kind==='picture').length;
 const rooms=new Set(targets.flatMap(s=>s.kind==='picture'&&s.lab?[s.lab.room]:[]));
 const world=worldFor(category);const cover=pictures?scene.image:null;
 const tr=(key:string,args?:Record<string,unknown>)=>t('dictionaryScene.'+key,args);
 return <section className="dsg-launcher" aria-label={tr('title')}>
  {cover?<img src={cover} alt="" loading="lazy" onError={event=>{event.currentTarget.hidden=true}}/>:<div className="dsg-cover" aria-hidden="true" style={world.background}/>}
  <div><p className="dsg-eyebrow">{tr('title')}</p><h3>{scene.id==='cards'?category+' · '+(i18n.language.startsWith('ko')?world.ko:world.en):tr(scene.id+'Title')}</h3><p>{targets.length?tr('launcher',{count:targets.length}):tr('empty')}</p><small>{rooms.size>0&&pictures===targets.length?tr('labCount',{rooms:rooms.size,count:pictures}):pictures?tr('coverage',{pictures,cards:targets.length-pictures}):tr('cardsOnly')}</small></div>
  <div className="dsg-launch-actions"><button type="button" disabled={!targets.length} onClick={()=>setMode('learn')}>{tr('learn')} →</button><button type="button" disabled={!targets.length} onClick={()=>setMode('quiz')}>{tr('quiz')} →</button></div>
  {mode&&<Suspense fallback={<p role="status">{tr('loading')}</p>}><DictionarySceneGame key={scene.id} scene={scene} targets={targets} initialMode={mode} onClose={()=>setMode(null)}/></Suspense>}
 </section>;
}
