import { Link, useLocation, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { DataState } from '../components/admin/AdminUi';
import { useAdminQuery } from '../lib/adminOps';
import { channelPaths, postPath, type SocialChannel, type PostLink } from '../lib/postLinks';
import { supabase } from '../lib/supabase';
import { useTrafficVisit } from '../lib/traffic';
import LandingPage from './LandingPage';

function Directory({channel,posts}: {channel:SocialChannel;posts:PostLink[]}) {
  useTrafficVisit('landing',undefined,undefined,{channel});
  const {i18n}=useTranslation();
  const en=i18n.language.startsWith('en');
  return <main className="mx-auto max-w-xl space-y-5 px-5 py-12">
    <Link to="/" className="font-bold text-primary">수업뚝딱</Link>
    <h1 className="text-2xl font-bold">{en?'Choose the post you saw':'보고 온 게시물을 골라주세요'}</h1>
    {posts.map(p=><Link key={p.post_key} className="block rounded-2xl border bg-white p-4 font-bold" to={postPath(channel,p.post_key)+'?via=profile'}>{p.title}</Link>)}
    <Link to="/" className="block text-primary underline">{en?'Explore Classddak':'수업뚝딱 둘러보기'}</Link>
  </main>;
}

export default function PostLandingPage() {
  const {platform,code}=useParams();
  const {search}=useLocation();
  const channel=(Object.keys(channelPaths) as SocialChannel[]).find(k=>channelPaths[k]===platform);
  const query=useAdminQuery(async()=>{
    if(!channel || (code && !/^[A-Za-z0-9_-]{1,96}$/.test(code)))return [];
    const {data,error}=await supabase.rpc('public_post_links',{p_channel:channel,p_key:code??null});
    if(error)throw error;
    return data as (PostLink & {id:string})[];
  },[channel,code]);
  return <DataState state={query} empty="" isEmpty={()=>false}>{posts=>{
    if(channel && !code)return <Directory channel={channel} posts={posts}/>;
    const post=posts[0];
    if(!channel || !post)return <div className="p-8">등록된 게시물 링크가 없습니다. <Link className="underline" to="/">수업뚝딱 홈</Link></div>;
    return <LandingPage game={post.demo==='home'?undefined:post.demo}
      entry={{channel,post:post.id,profile:new URLSearchParams(search).get('via')==='profile'}}/>;
  }}</DataState>;
}
