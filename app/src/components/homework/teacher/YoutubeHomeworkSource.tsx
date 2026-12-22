import {useEffect,useRef,useState} from 'react';
import {supabase} from '../../../lib/supabase';
import {extractYoutubeId,loadYoutubeIframeApi,type YoutubePlayer} from '../../../lib/youtube';
import type {Material} from '../../../lib/homework/materialPlan';

type Clip={id:string;title:string;original?:string;seconds?:number;used?:string};
const watch=(id:string)=>'https://www.youtube.com/watch?v='+id;
const duration=(n?:number)=>n?Math.floor(n/60)+':'+String(n%60).padStart(2,'0'):'';
const validId=(s:string)=>{
  if(/^[\w-]{11}$/.test(s))return s;
  try{
    const url=new URL(/^https?:\/\//i.test(s)?s:'https://'+s);
    const host=url.hostname.replace(/^(www|m|music)\./,'');
    const id=host==='youtu.be'?url.pathname.slice(1):['youtube.com','youtube-nocookie.com'].includes(host)?
      url.pathname==='/watch'?url.searchParams.get('v'):url.pathname.match(/^\/(embed|shorts|live)\/([\w-]+)\/?$/)?.[2]:null;
    return id && /^[\w-]{11}$/.test(id)?id:null;
  }catch{return null}
};
export function asClips(sources:Material[]):Clip[]{
  return sources.flatMap(s=>(s.youtubeVideos??[]).flatMap(url=>{
    const id=extractYoutubeId(url);
    return id?[{id,title:s.name,...s.youtubeInfo}]:[];
  }));
}
async function titleOf(id:string) {
  try {
    const res=await fetch('https://www.youtube.com/oembed?format=json&url='+encodeURIComponent(watch(id)),{signal:AbortSignal.timeout(6000)});
    if(res.ok){const {title}=await res.json();return typeof title==='string'?title.trim():'';}
  }catch{/* Metadata can be unavailable for a playable link. */}
  return '';
}
function Preview({id,onDuration,blocked}:{id:string;onDuration:(n:number)=>void;blocked:()=>void}){
  const el=useRef<HTMLDivElement>(null);
  const callbacks=useRef({onDuration,blocked});callbacks.current={onDuration,blocked};
  useEffect(()=>{
    let stop=false,player:YoutubePlayer|undefined;
    void loadYoutubeIframeApi().then(()=>{
      if(stop||!el.current||!window.YT)return;
      const mount=document.createElement('div');mount.id='hw-preview-'+crypto.randomUUID();el.current.replaceChildren(mount);
      const update=()=>{const n=player?.getDuration?.();if(!stop&&n)callbacks.current.onDuration(Math.round(n))};
      player=new window.YT.Player(mount.id,{videoId:id,host:'https://www.youtube-nocookie.com',events:{
        onReady:update,onStateChange:update,onError:({data}:{data:number})=>{if(!stop&&[100,101,150].includes(data))callbacks.current.blocked()}
      }});
    }).catch(()=>{if(!stop&&el.current)el.current.textContent='미리보기를 불러오지 못했어요.'});
    return ()=>{stop=true;player?.destroy()};
  },[id]);
  return <div ref={el} className="hw-yt-preview"/>;
}
export default function YoutubeHomeworkSource({en,sources,onChange}:{en:boolean;sources:Material[];onChange:(next:Material[])=>void}){
  const [history,setHistory]=useState<Clip[]>();
  const [failed,setFailed]=useState(false);
  const [past,setPast]=useState(false),[query,setQuery]=useState(''),[sort,setSort]=useState('recent');
  const [input,setInput]=useState(''),[title,setTitle]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const [preview,setPreview]=useState(''),[drag,setDrag]=useState('');
  const alive=useRef(true);
  useEffect(()=>{alive.current=true;return ()=>{alive.current=false}},[]);
  const [retry,setRetry]=useState(0);
  const clips=asClips(sources);
  const l=(ko:string,eng:string)=>en?eng:ko;
  const duplicate=l('이미 이번 숙제에 추가한 영상이에요.','Already added.');
  const metadata=l('영상 정보를 불러오지 못했어요. 다시 시도해 주세요.','Could not load video information. Try again.');
  const blocked=l('수업뚝딱에서 재생할 수 없는 영상이에요.','This video cannot be played here.');
  useEffect(()=>{
    if(!past)return;
    let active=true;
    setFailed(false);
    void supabase.rpc('hw_youtube_history').then(({data,error})=>{
      if(!active)return;
      setFailed(!!error);setHistory(Array.isArray(data)?data:[]);
    });
    return ()=>{active=false};
  },[past,retry]);
  function save(list:Clip[]){
    onChange(list.map(({id,title,seconds,original},i)=>({kind:'scene',id:'youtube:'+id,name:title.trim()||original||id,
      youtubeVideos:[watch(id)],youtubeInfo:{seconds,original},playlistIndex:i,cards:[]})));
  }
  function update(id:string,patch:Partial<Clip>){save(clips.map(c=>c.id===id?{...c,...patch}:c))}
  function move(id:string,to:number){
    const from=clips.findIndex(c=>c.id===id);
    if(from<0||to<0||to>=clips.length||from===to)return;
    const next=[...clips];next.splice(to,0,...next.splice(from,1));save(next);
  }
  async function add(){
    if(busy)return;
    const lines=input.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
    if(!lines.length){setError(l('추가할 유튜브 링크를 입력해 주세요.','Enter a YouTube link.'));return}
    const bad:string[]=[],ids:string[]=[],issues=new Set<string>();
    for(const line of lines){
      const id=validId(line);
      if(!id||ids.includes(id)||clips.some(c=>c.id===id)||ids.length>=20){
        bad.push(line);issues.add(!id?l('올바른 유튜브 링크를 입력해 주세요.','Invalid link.'):ids.length>=20?l('한 번에 20개까지 추가할 수 있어요.','Add up to 20 at once.'):duplicate);
      }else ids.push(id);
    }
    setBusy(true);
    const added=await Promise.all(ids.map(async id=>{
      const original=await titleOf(id);
      if(!original)issues.add(metadata);
      return {id,original,title:((lines.length===1&&title.trim())||original||id).slice(0,120)};
    }));
    if(!alive.current)return;
    if(added.length){save([...clips,...added]);setTitle('')}
    setBusy(false);setInput(bad.join('\n'));setError([...issues].join(' '));
  }
  const historyRows=(history??[]).filter(c=>[c.title,c.original].some(t=>t?.toLowerCase().includes(query.trim().toLowerCase())))
    .sort((a,b)=>sort==='recent'?0:sort==='title'?a.title.localeCompare(b.title):!a.seconds||!b.seconds?Number(!a.seconds)-Number(!b.seconds):(sort==='short'?1:-1)*(a.seconds-b.seconds));
  function thumb(c:Clip){
    return <img width="76" loading="lazy" alt="" src={'https://i.ytimg.com/vi/'+c.id+'/mqdefault.jpg'} onError={e=>{e.currentTarget.hidden=true}}/>;
  }
  return <section className="hw-yt">
    <div className="hw-inline-tabs">{[l('새 영상 추가','New videos'),l('이전에 사용한 영상','Previously used')].map((name,i)=>
      <button key={name} type="button" aria-pressed={past===!!i} onClick={()=>setPast(!!i)}>{name}</button>)}</div>
    <div className="hw-yt-cols">
      <fieldset disabled={busy}>
        {past?<><div className="flex gap-2">
          <input type="search" className="min-w-0 flex-1" placeholder={l('영상 제목 검색','Search titles')} value={query} onChange={e=>setQuery(e.target.value)}/>
          <select aria-label={l('정렬','Sort')} value={sort} onChange={e=>setSort(e.target.value)}>
            {['recent','title','short','long'].map((k,i)=><option key={k} value={k}>{(en?['Recent','Title','Shortest','Longest']:['최근 사용순','제목순','재생 시간 짧은 순','재생 시간 긴 순'])[i]}</option>)}
          </select></div>
          {failed?<button type="button" onClick={()=>setRetry(x=>x+1)}>{l('이력을 불러오지 못했어요. 다시 시도','Retry loading history')}</button>:!history?l('불러오는 중…','Loading…'):!historyRows.length?l('표시할 영상이 없어요.','No videos.'):historyRows.map(c=>{
            const used=clips.some(v=>v.id===c.id);
            return <div key={c.id} className="hw-yt-line">{thumb(c)}<div className="grow"><b>{c.title}</b>
              <small className="block">{l('최근 사용 ','Last used ')}{new Date(c.used!).toLocaleDateString(en?'en':'ko',{month:'long',day:'numeric',timeZone:'Asia/Seoul'})}</small></div>
              {duration(c.seconds)}<button type="button" className="hw-back" disabled={used} onClick={()=>save([...clips,c])}>{used?l('추가됨','Added'):l('＋ 추가','+ Add')}</button></div>
          })}
        </>:<>
          <label>{l('유튜브 링크 붙여넣기','Paste YouTube links')}<textarea rows={3} maxLength={10000} value={input} placeholder="https://www.youtube.com/watch?v=…" onChange={e=>{setInput(e.target.value);setError('')}}/></label>
          <small>{l('여러 영상은 한 줄에 하나씩 입력해 주세요.','One video per line.')}</small>
          <label>{l('영상 제목 (선택)','Video title (optional)')}<input maxLength={120} value={title} placeholder={l('영상 제목을 입력해 주세요.','Enter a title')} onChange={e=>setTitle(e.target.value)}/></label>
          <button type="button" className="hw-forward" onClick={add}>{busy?l('영상 정보 조회 중…','Loading…'):l('＋ 이번 숙제에 추가','+ Add to this homework')}</button>
        </>}
        {error&&<p className="hw-issue-error" role="alert">{error}</p>}
      </fieldset>
      <fieldset disabled={busy}><h2>{en?'Videos added ('+clips.length+')':'이번 숙제에 추가한 영상 '+clips.length+'개'}</h2>
        {!clips.length&&<p className="py-4">{l('아직 추가한 영상이 없어요. 왼쪽에서 영상을 추가해 주세요.','Add a video to get started.')}</p>}
        {clips.map((c,i)=><div key={c.id} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();move(drag,i);setDrag('')}}>
          <div className="hw-yt-line"><span draggable onDragStart={e=>{setDrag(c.id);e.dataTransfer.setData('text/plain',c.id)}} onDragEnd={()=>setDrag('')} style={{cursor:'grab'}}>⠿ {i+1}</span>
          <button type="button" aria-label={c.title+l(' 미리보기',' preview')} aria-expanded={preview===c.id} onClick={()=>setPreview(preview===c.id?'':c.id)}>{thumb(c)}<small>{l('미리보기','Preview')}</small></button>
          <input key={c.title} className="grow min-w-0" aria-label={i+1+l('번 영상 제목',' title')} defaultValue={c.title} maxLength={120}
            onBlur={e=>{if(e.target.value!==c.title)update(c.id,{title:e.target.value})}} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur()}}}/>
          {duration(c.seconds)}
          <div>{(['↑','↓'] as const).map((sign,j)=><button type="button" key={sign} disabled={j?i===clips.length-1:!i}
            aria-label={c.title+(j?l(' 아래로',' down'):l(' 위로',' up'))} onClick={()=>move(c.id,i+(j?1:-1))}>{sign}</button>)}</div>
          <button type="button" aria-label={c.title+l(' 삭제',' delete')} onClick={()=>{save(clips.filter(v=>v.id!==c.id));setError('')}}><span className="material-symbols-outlined">delete</span></button>
          </div>
          {preview===c.id&&<Preview id={c.id} onDuration={seconds=>{if(c.seconds!==seconds)update(c.id,{seconds})}} blocked={()=>{setError(blocked);save(clips.filter(v=>v.id!==c.id));setInput(watch(c.id));setPast(false)}}/>}
        </div>)}
        {!!clips.length&&<small>{l('추가한 순서대로 이어서 재생돼요.','Videos play in order.')}</small>}
      </fieldset>
    </div>
  </section>
}
