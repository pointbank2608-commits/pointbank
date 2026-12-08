import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useAdminQuery } from '../../lib/adminOps';
import { publicPostUrl, roleplayTargets, type SocialChannel, type PostStats, type DemoTarget } from '../../lib/postLinks';
import { supabase } from '../../lib/supabase';
import { DataState } from './AdminUi';

export default function PostTraffic({days}: {days:number}) {
  const {i18n}=useTranslation();
  const en=i18n.language.startsWith('en');
  const [channel,setChannel]=useState<SocialChannel>('instagram');
  const [title,setTitle]=useState(''),[key,setKey]=useState('');
  const [demo,setDemo]=useState<DemoTarget>('home'),[listed,setListed]=useState(false);
  const [message,setMessage]=useState(''),[busy,setBusy]=useState(false);
  const report=useAdminQuery(async()=>{
    const {data,error}=await supabase.rpc('admin_post_traffic',{p_days:days});
    if(error)throw error;
    return data as PostStats[];
  },[days]);
  async function save(e:FormEvent) {
    e.preventDefault(); setBusy(true); setMessage('');
    try {
      const {error}=await supabase.rpc('admin_save_post_link',{p_channel:channel,p_title:title.trim(),p_key:key.trim(),p_demo:demo,p_listed:listed});
      if(error) throw error;
      setMessage(publicPostUrl(channel,key.trim()));
      report.reload();
    } catch(err) {setMessage(err && typeof err==='object' && 'message' in err ? String(err.message) : (en?'Save failed':'저장 실패'));}
    finally {setBusy(false);}
  }
  const input='rounded-lg border p-2';
  return <section className="space-y-4 rounded-2xl border bg-white p-5">
    <h2 className="text-xl font-bold">{en?'Post performance':'게시물별 유입·전환'}</h2>
    <details><summary className="cursor-pointer font-semibold text-primary">{en?'Manage post links':'게시물 전용 링크 관리'}</summary>
      <form onSubmit={save} className="mt-3 grid gap-3 sm:grid-cols-2">
        <label>{en?'Channel':'채널'} <select className={input} value={channel} onChange={e=>setChannel(e.target.value as SocialChannel)}>
          <option value="instagram">Instagram</option><option value="youtube">YouTube</option><option value="tiktok">TikTok</option></select></label>
        <label>{en?'Destination':'연결 화면'} <select className={input} value={demo} onChange={e=>setDemo(e.target.value as DemoTarget)}>
          <option value="home">{en?'Landing page':'랜딩 첫 화면'}</option><option value="wheel">{en?'Wheel':'돌림판 체험'}</option>
          <option value="matchup">{en?'Matchup':'매치업 체험'}</option><option value="quiz">{en?'Quiz':'퀴즈 체험'}</option>
          {Object.entries(roleplayTargets).map(([path,name])=><option key={path} value={path}>{en?path:name}</option>)}</select></label>
        <label className="grid gap-1">{en?'Post title':'게시물 제목'}<input className={input} required maxLength={150} value={title} onChange={e=>setTitle(e.target.value)}/></label>
        <label className="grid gap-1">{en?'Shared post ID':'공통 게시물 ID'}<input className={input} required pattern="[A-Za-z0-9_\-]{1,96}" maxLength={96} value={key} onChange={e=>setKey(e.target.value)}/></label>
        <label><input type="checkbox" checked={listed} onChange={e=>setListed(e.target.checked)}/> {en?'Show on channel profile page':'채널 프로필 목록에 표시'}</label>
        <button disabled={busy} className="rounded-lg bg-primary p-2 font-bold text-white">{en?'Save link':'링크 저장'}</button>
      </form><p className="mt-2 break-all text-sm">{en?'Channel profile link':'채널 프로필 링크'} · {publicPostUrl(channel)}</p>
      <p role="status" className="break-all">{message}</p>
    </details>
    <DataState state={report} empty={en?'No post links yet.':'아직 등록된 게시물 링크가 없습니다.'} isEmpty={rows=>!rows.length}>{rows=>
      <div className="overflow-x-auto"><table className="w-full text-left text-sm"><caption className="pb-2 text-left">
        {en?'Unique browsers per post. Profile choices are included in visits.':'게시물별 중복 브라우저를 제외합니다. 프로필에서 선택한 방문도 방문 수에 포함됩니다.'}</caption><thead><tr>
        {(en?['Post','Visitors','Via profile','Demo','Signup after demo','First game']:['게시물','방문','프로필 선택','게임 체험','체험 후 가입','첫 게임 저장']).map(h=><th className="p-2" key={h}>{h}</th>)}
      </tr></thead><tbody>{rows.map(row=><tr key={row.channel+':'+row.post_key} className="border-t"><td className="p-2"><strong>{row.title}</strong><div>{row.channel}</div>
        <span className="select-all text-xs">{publicPostUrl(row.channel,row.post_key)}</span></td>
        {[row.visitors,row.profile_visitors,row.players,row.signups,row.games].map((n,i)=><td className="p-2 tabular-nums" key={i}>{n}</td>)}</tr>)}</tbody></table></div>}
    </DataState>
  </section>;
}
