import {lazy,Suspense,useMemo,useState} from 'react';
import {useTranslation} from 'react-i18next';
import type {WordBankEntry} from '../../lib/types';
import {dictionaryScene,sceneTargets} from '../../lib/dictionaryScenes';
import './dictionary-scenes.css';
const DictionarySceneGame=lazy(()=>import('./DictionarySceneGame'));
export default function DictionarySceneLauncher({category,entries}:{category:string;entries:WordBankEntry[]}){
 const {t}=useTranslation();const [mode,setMode]=useState<'learn'|'quiz'|null>(null);
 const scene=dictionaryScene(category);const targets=useMemo(()=>scene?sceneTargets(scene,entries):[],[scene,entries]);
 if(!scene)return null;
 const tr=(key:string,args?:Record<string,unknown>)=>t('dictionaryScene.'+key,args);
 return <section className="dsg-launcher" aria-label={tr('title')}>
  <img src={scene.image} alt="" loading="lazy"/>
  <div><p className="dsg-eyebrow">{tr('title')}</p><h3>{tr(scene.id+'Title')}</h3><p>{targets.length?tr('launcher',{count:targets.length}):tr('empty')}</p><small>{tr('coverage',{count:targets.length})}</small></div>
  <div className="dsg-launch-actions"><button type="button" disabled={!targets.length} onClick={()=>setMode('learn')}>{tr('learn')} →</button><button type="button" disabled={targets.length<2} title={targets.length<2?tr('unavailable'):undefined} onClick={()=>setMode('quiz')}>{tr('quiz')} →</button></div>
  {mode&&<Suspense fallback={<p role="status">{tr('loading')}</p>}><DictionarySceneGame key={scene.id} scene={scene} targets={targets} initialMode={mode} onClose={()=>setMode(null)}/></Suspense>}
 </section>;
}
