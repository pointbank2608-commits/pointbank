import { PhotoGallery, PostBody } from './ClassPostContent';
import AccessibleDialog from './AccessibleDialog';
import './ClassPostComposer.css';
import './ClassJournal.css';
import { fetchStudentsOfClass } from '../lib/api';
import type { ParentNotice } from '../lib/parentPortal';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { discardPostMedia, mediaTypes, postRpc, readPostMedia, uploadPostMedia, type ClassPost, type PostMedia } from '../lib/classPosts';

const button = 'min-h-10 rounded-lg border border-outline-variant px-3 py-2 text-sm font-bold disabled:opacity-50';
const primary = button + ' bg-primary text-white';
const field = 'w-full rounded-lg border border-outline-variant p-2';
const card = 'my-3 min-w-0 space-y-3 rounded-xl border border-outline-variant bg-white p-4';

function useLabels() {
  const { i18n } = useTranslation();
  return (ko:string,en:string) => i18n.language.startsWith('en') ? en : ko;
}

function PostVideo({media, postId, token}: {media:PostMedia; postId:string; token?:string}) {
  const label = useLabels();
  const [url, setUrl] = useState('');
  const [failed,setFailed] = useState(false);
  const [requested,setRequested] = useState(false);
  const [attempt,setAttempt] = useState(0);
  useEffect(() => {
    if (!requested) return;
    const controller = new AbortController();
    let local = '';
    setFailed(false);
    readPostMedia(postId,media.path,controller.signal,token).then(blob=>{
      if (!controller.signal.aborted) { local = URL.createObjectURL(blob); setUrl(local); }
    }).catch(()=>{ if (!controller.signal.aborted) setFailed(true); });
    return ()=>{controller.abort(); if (local) URL.revokeObjectURL(local);};
  },[media.path,postId,token,attempt,requested]);
  if(failed) return <button className={button} onClick={()=>setAttempt(n=>n+1)}>{label('첨부 다시 불러오기','Retry attachment')}</button>;
  if(!requested) return <button className={button+' w-full bg-slate-100 py-6'} onClick={()=>setRequested(true)}>{label('▶ 영상 재생','▶ Play video')}</button>;
  if(!url) return <p role="status">{label('첨부 불러오는 중…','Loading media…')}</p>;
  return <video controls autoPlay playsInline className="max-h-96 w-full rounded-lg bg-black" src={url}/>;
}

function PostCard({post,token,onRefresh,fullBody}: {post:ClassPost;token?:string;onRefresh:()=>Promise<void>;fullBody?:boolean}) {
  const label = useLabels();
  const [editing,setEditing]=useState(false);
  const [body,setBody]=useState(post.body);
  const [open,setOpen]=useState(post.comments_open);
  const [comment,setComment]=useState('');
  const [error,setError]=useState('');
  const [closed,setClosed]=useState(false);
  const [busy,setBusy]=useState(false);
  const lock=useRef(false);
  const commentId=useRef(crypto.randomUUID());
  useEffect(()=>{setClosed(false)},[post.comments_open]);
  async function save() {
    if(lock.current) return;
    lock.current=true; setBusy(true); setError('');
    try {
      if(token) {
        await postRpc('parent_comment_on_post',{p_token:token,p_post:post.id,p_request:commentId.current,p_body:comment});
        setComment(''); commentId.current=crypto.randomUUID();
      } else {
        await postRpc('teacher_update_class_post',{p_post:post.id,p_body:body,p_comments_open:open});
        setEditing(false);
      }
      await onRefresh();
    } catch(e) {
      if(e instanceof Error && e.message.includes('comments_closed')) {
        setClosed(true); setError(label('선생님이 이 게시물의 댓글 작성을 종료했어요.','The teacher has closed comments on this post.'));
        await onRefresh();
      } else setError(label('저장하지 못했어요. 다시 시도해 주세요.','Could not save. Please retry.'));
    } finally {lock.current=false; setBusy(false);}
  }
  return <article className={card}>
    <header><b>{post.author_name}</b><div className="text-sm text-on-surface-variant">
      {post.student_id || post.recipient_count === 1 ? label('개별 피드백','Individual feedback') : post.class_name} · <time dateTime={post.created_at}>{new Date(post.created_at).toLocaleDateString(label('ko-KR','en'),{month:'short',day:'numeric',timeZone:'Asia/Seoul'})}</time>
    </div></header>
    {post.title && <h3 className="text-xl font-bold">{post.title}</h3>}
    {editing ? <div className="space-y-2">
      <textarea className={field} aria-label={label('게시물 본문','Post text')} value={body} onChange={e=>setBody(e.target.value)}/>
      <label className="block"><input type="checkbox" role="switch" checked={open} onChange={e=>setOpen(e.target.checked)}/> {label('학부모 댓글 허용','Allow parent comments')}</label>
      <button className={button} disabled={busy} onClick={()=>setEditing(false)}>{label('취소','Cancel')}</button>{' '}
      <button className={primary} disabled={busy||(!body.trim()&&!post.attachments.length)} onClick={()=>void save()}>{label('저장','Save')}</button>
    </div> : post.body && (fullBody
      ? <p className="whitespace-pre-wrap text-base leading-6 [overflow-wrap:anywhere]">{post.body}</p>
      : <PostBody body={post.body}/>)}
    <PhotoGallery photos={post.attachments.filter(m=>m.kind==='image')} postId={post.id} token={token}/>
    {post.attachments.filter(m=>m.kind==='video').map(media=><PostVideo key={media.path} media={media} postId={post.id} token={token}/>)}
    {!token && !editing && <button className={button} onClick={()=>{setBody(post.body);setOpen(post.comments_open);setEditing(true)}}>{label('게시물 수정','Edit post')}</button>}
    {(post.comments_open||post.comments.length>0) && <div className="border-t border-outline-variant pt-2">
      <b>{label('댓글','Comments')} {post.comments.length}</b>
      {post.comments.map(c=><p key={c.id} className="whitespace-pre-wrap break-words py-1"><strong>{c.author_name}</strong> {c.body}</p>)}
    </div>}
    {token && post.comments_open && !closed && <form onSubmit={e=>{e.preventDefault();void save()}}>
      <label className="block text-sm">{post.recipient_count ? label('댓글 남기기','Leave a comment') : post.student_id ? label('선생님께 댓글 남기기','Comment to the teacher') : label('우리 반에 댓글 남기기','Comment to the class')}
        <textarea className={field} placeholder={label('댓글을 남겨주세요','Write a comment')} value={comment} disabled={busy} onChange={e=>setComment(e.target.value)}/>
      </label><button className={primary} disabled={busy||!comment.trim()}>{label('등록','Post comment')}</button>
    </form>}
    {error && <p role="alert">{error}</p>}
  </article>;
}

interface FileDraft { file:File; path:string; kind:PostMedia['kind']; status:'ready'|'uploading'|'sent'|'failed' }
function DraftPreview({file}: {file:File}) {
  const [url,setUrl]=useState('');
  useEffect(()=>{const src=URL.createObjectURL(file);setUrl(src);return ()=>URL.revokeObjectURL(src)},[file]);
  if(!url) return null;
  return <img alt={file.name} src={url} className="aspect-[4/3] w-full rounded-lg object-cover"/>;
}
interface TeacherProps {classId:string;classes:{id:string;name:string}[];userId:string}
export type PostKind = 'lesson' | 'announcement';
interface PublishedPost { classId:string; id:string; kind:PostKind }
function Composer({classId,classes,userId,kind,done,cancel}:TeacherProps & {kind:PostKind;done:(post:PublishedPost)=>void;cancel:()=>void}) {
  const label=useLabels();
  const [target,setTarget]=useState(classId);
  const [roster,setRoster]=useState<{classId:string;students:{id:string;name:string}[]}>();
  const [rosterError,setRosterError]=useState(false);
  const [attempt,setAttempt]=useState(0);
  const [title,setTitle]=useState('');
  const drag=useRef<string | null>(null);
  const form=useRef<HTMLFormElement>(null);
  const [individual,setIndividual]=useState(false);
  const [student,setStudent]=useState('');
  const [selected,setSelected]=useState<string[]>([]);
  const [body,setBody]=useState('');
  const [open,setOpen]=useState(true);
  const [files,setFiles]=useState<FileDraft[]>([]);
  const [photoOverflow,setPhotoOverflow]=useState(0);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const lock=useRef(false);
  const [request]=useState(()=>crypto.randomUUID());
  const students=roster?.classId===target ? roster.students : [];
  const selectedIds=students.filter(s=>selected.includes(s.id)).map(s=>s.id);
  const count=selectedIds.length;
  const allSelected=count>0 && count===students.length;
  const chooseStudents=kind==='lesson' && individual;
  const className=classes.find(c=>c.id===target)?.name;
  useEffect(()=>{
    const viewport=window.visualViewport;
    const dialog=form.current?.closest('dialog');
    if(!viewport || !dialog) return;
    const resize=()=>dialog.style.setProperty('--composer-height',viewport.height+'px');
    resize();
    viewport.addEventListener('resize',resize);
    return ()=>viewport.removeEventListener('resize',resize);
  },[]);
  useEffect(()=>{
    if(!individual || !target) return;
    let active=true;
    setRosterError(false);
    fetchStudentsOfClass(target).then(students=>{if(active)setRoster({classId:target,students});})
      .catch(()=>{if(active)setRosterError(true);});
    return ()=>{active=false;};
  },[target,individual,attempt]);
  function movePhoto(path:string,to:number) {
    setFiles(previous=>{
      const next=[...previous], from=next.findIndex(f=>f.path===path);
      if(from<0 || to<0 || to>=next.length) return previous;
      next.splice(to,0,next.splice(from,1)[0]);
      return next;
    });
  }
  function add(list:FileList|null) {
    const excess=files.length+(list?.length??0)-20;
    if(excess>0) {
      if(kind==='lesson') {
        setError('');
        setPhotoOverflow(excess);
      } else setError(label('사진을 '+(20-files.length)+'장 더 추가할 수 있어요.','You can add '+(20-files.length)+' more photos.'));
      return;
    }
    setPhotoOverflow(0);
    const valid: FileDraft[]=[];
    let invalid=false;
    for(const file of Array.from(list??[])) {
      if(!file.type.startsWith('image/') || !mediaTypes[file.type] || file.size>100*1024*1024 || !file.size) {invalid=true;continue;}
      valid.push({file,path:[userId,request,crypto.randomUUID()+'.'+mediaTypes[file.type]].join('/'),kind:'image',status:'ready'});
    }
    setFiles(prev=>[...prev,...valid]);
    setError(invalid?label('100MB 이하의 지원되는 사진 파일을 선택해 주세요.','Choose supported photos up to 100 MB each.'):'');
  }
  function status(path:string,value:FileDraft['status']) {setFiles(prev=>prev.map(f=>f.path===path?{...f,status:value}:f))}
  async function discard(removed: FileDraft[], close = false) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    setPhotoOverflow(0);
    try {
      await discardPostMedia(removed.filter(f => f.status !== 'ready').map(f => f.path));
      if (close) cancel();
      else setFiles(prev => prev.filter(f => !removed.some(item => item.path === f.path)));
    } catch {
      setError(label('첨부를 제거하지 못했어요. 다시 시도해 주세요.', 'Could not remove attachment. Please retry.'));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function publish() {
    if(lock.current || !recipient || (!body.trim() && !files.length)) return;
    lock.current=true; setBusy(true);setError('');
    try {
      let failed=false;
      for(const f of files.filter(f=>f.status!=='sent')) {
        status(f.path,'uploading');
        try {await uploadPostMedia(f.file,f.path);status(f.path,'sent')}
        catch {status(f.path,'failed');failed=true}
      }
      if(failed) {setError(label('첨부를 다시 시도하거나 제거한 뒤 게시해 주세요.','Retry or remove failed attachments.'));return}
      const draft={p_title:title,p_request:request,p_class:target,p_body:body,p_attachments:files.map(({path,kind})=>({path,kind})),p_comments_open:open};
      const id=chooseStudents
        ? await postRpc<string>('teacher_publish_selected_lesson_post',{...draft,p_students:selectedIds})
        : await postRpc<string>('teacher_publish_lesson_post',{...draft,p_kind:kind,p_student:individual?student:null});
      done({classId:target,id,kind});
    } catch {setError(label('게시하지 못했어요. 다시 시도해 주세요.','Could not publish. Please retry.'))}
    finally {lock.current=false;setBusy(false)}
  }
  const recipient=chooseStudents ? count>0 : individual ? students.find(s=>s.id===student)?.name : className;
  const audienceText=kind==='lesson'
    ? (chooseStudents && count===0 ? label('받을 학생을 선택해 주세요.','Select at least one student.')
      : [className,chooseStudents ? label(`선택한 학생 ${count}명의 학부모`,`Guardians of ${count} selected`) : label('반 전체 학부모','All class guardians'),label('알림함','Inbox')].join(' · '))
    : (recipient ? recipient+label(' 학부모',' guardians') : label('학생을 선택해 주세요','Choose a student'))+' · '+label('공지','Announcements');
  const heading=kind==='lesson'?label('수업 글 작성','Write lesson post'):label('공지 작성','Write announcement');
  const close=()=>void discard(files,true);
  return <AccessibleDialog label={heading} className="class-post-composer" onClose={close}>
    <header className="flex items-start justify-between gap-3"><div><p className="text-sm">{className}</p><h2 className="text-xl font-bold">{heading}</h2></div>
      <button type="button" disabled={busy} onClick={close} aria-label={label('닫기','Close')} className="size-11 text-2xl">×</button></header>
    <form ref={form} onSubmit={e=>{e.preventDefault();void publish()}}><fieldset disabled={busy} className="min-w-0 space-y-3">
    <div className="font-bold">{label('받는 대상','Recipients')}</div>
    <div className="grid grid-cols-2 gap-2">{[false,true].map(value=><label key={String(value)}
      className={button+' flex cursor-pointer items-center gap-2 '+(value===individual?'bg-primary text-white':'bg-white')}>
      <input type="radio" name="class-post-recipient" checked={individual===value} onChange={()=>{setIndividual(value);setStudent('');setSelected([])}}/>
      {value?(kind==='lesson'?label('학생 선택','Select students'):label('개별 학생','Individual student')):label('반 전체','Whole class')}
    </label>)}</div>
    <label className="grid gap-2 font-bold sm:grid-cols-[7rem_1fr] sm:items-center">{label('반 선택','Choose class')}<select className={field} value={target}
      onChange={e=>{setTarget(e.target.value);setStudent('');setSelected([]);setRoster(undefined);}}>
      {classes.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
    {chooseStudents && <div role="group" aria-label={label('수신 학생','Student recipients')} className="rounded-lg border border-outline-variant px-3 py-2">
      <div className="flex flex-wrap items-center gap-2">
        <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 font-bold">
          <input type="checkbox" ref={el=>{if(el) el.indeterminate=count>0 && !allSelected}} checked={allSelected} disabled={!students.length}
            onChange={e=>setSelected(e.target.checked ? students.map(s=>s.id) : [])}/>
          {label('전체 선택','Select all')}
        </label>
        <span aria-live="polite">{label(`선택 ${count}명 / 전체 ${students.length}명`,`${count} selected / ${students.length} total`)}</span>
      </div>
      <div className="flex flex-wrap gap-2">{students.map(s=><label key={s.id} className={button+' inline-flex cursor-pointer items-center gap-2'}>
        <input type="checkbox" checked={selected.includes(s.id)} onChange={e=>{const checked=e.target.checked;setSelected(prev=>checked?[...prev,s.id]:prev.filter(id=>id!==s.id))}}/>{s.name}
      </label>)}</div>
    </div>}
    {individual && kind==='announcement' && <label className="grid gap-2 font-bold sm:grid-cols-[7rem_1fr] sm:items-center">{label('학생 선택','Choose student')}<select className={field} value={student}
      onChange={e=>setStudent(e.target.value)}><option value="">{label('학생 선택','Choose student')}</option>
      {students.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>}
    {individual && rosterError && <button type="button" className={button} onClick={()=>setAttempt(n=>n+1)}>{label('학생 목록 다시 불러오기','Retry student list')}</button>}
    <label className="grid gap-2 font-bold sm:grid-cols-[7rem_1fr] sm:items-center">{label('제목 (선택)','Title (optional)')}<input className={field} value={title} onChange={e=>setTitle(e.target.value)}/></label>
    <label className="grid gap-2 font-bold">{kind==='lesson'?label('수업 내용','Lesson notes'):label('공지 내용','Announcement text')}<textarea className={field+(kind==='lesson'?' lesson-post-body':'')} rows={kind==='lesson'?6:4} value={body} onChange={e=>setBody(e.target.value)}/></label>
    <div><b>{label('사진 첨부','Photos')}</b> <span>{files.length}/20{label('장','')}</span></div>
    <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4">{files.map((f,i)=><li key={f.path} draggable={!busy}
      className="relative min-w-0 rounded-lg border p-1" onDragStart={()=>{drag.current=f.path}} onDragEnd={()=>{drag.current=null}}
      onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(drag.current)movePhoto(drag.current,i);drag.current=null}}>
      <DraftPreview file={f.file}/><p className="truncate text-xs">{f.file.name}</p>
      <div className="flex justify-center gap-2">
        <button type="button" aria-label={label('사진 앞으로','Move photo earlier')} disabled={i===0} className={button} onClick={()=>movePhoto(f.path,i-1)}>←</button>
        <button type="button" aria-label={label('사진 뒤로','Move photo later')} disabled={i===files.length-1} className={button} onClick={()=>movePhoto(f.path,i+1)}>→</button>
        <button type="button" aria-label={label('사진 삭제','Remove photo')} className="absolute right-2 top-2 grid size-8 place-items-center rounded-full bg-white/95 text-xl shadow" onClick={()=>void discard([f])}>×</button>
      </div>{f.status==='failed' && <small>{label('업로드 실패','Upload failed')}</small>}</li>)}</ol>
    <label className={button+' inline-flex cursor-pointer items-center focus-within:ring-2'}>＋ {label('사진 추가','Add photos')}
      <input className="sr-only" type="file" multiple accept={Object.keys(mediaTypes).filter(t=>t.startsWith('image/')).join(',')} onChange={e=>{add(e.target.files);e.target.value=''}}/></label>
    {photoOverflow>0 && <p role="alert" className="text-error">{label(
      '사진은 최대 20장까지 첨부할 수 있어요. '+photoOverflow+'장을 빼고 다시 선택해 주세요.',
      'You can attach up to 20 photos. Please select '+photoOverflow+' fewer and try again.'
    )}</p>}
    <label className="block"><input type="checkbox" role="switch" checked={open} onChange={e=>setOpen(e.target.checked)}/> {label('학부모 댓글 허용','Allow parent comments')}</label>
    {error && <p role="alert" className="text-error">{error}</p>}
    </fieldset><footer className="flex flex-wrap items-center justify-between gap-2 border-t">
      <span aria-live="polite">{audienceText}</span>
      <div className="flex gap-2"><button type="button" disabled={busy} className={button} onClick={close}>{label('취소','Cancel')}</button>
      <button type="submit" className={primary} disabled={busy||(!body.trim()&&!files.length)||!recipient}>{busy?label('게시 중…','Publishing…'):label('게시하기','Publish')}</button></div>
    </footer>
  </form></AccessibleDialog>;
}

function Feed({classId,token,kind,legacy=[],author='',postId,onOpen}: {classId?:string;token?:string;kind?:PostKind;legacy?:ParentNotice[];author?:string;postId?:string;onOpen?:(post:ClassPost)=>void}) {
  const label=useLabels();
  const [posts,setPosts]=useState<ClassPost[]|null>(null);
  const [error,setError]=useState(false);
  const serial=useRef(0);
  const reload=useCallback(async()=>{
    const version=++serial.current;
    try {const next=await postRpc<ClassPost[]>(token?'parent_class_posts':'teacher_class_posts',token?{p_token:token}:{p_class:classId});
      if(version===serial.current){setPosts(next);setError(false)}
    } catch {if(version===serial.current)setError(true)}
  },[classId,token]);
  useEffect(()=>{
    void reload();
    const refresh=()=>{if(document.visibilityState==='visible') void reload();};
    document.addEventListener('visibilitychange',refresh);
    return ()=>{serial.current++;document.removeEventListener('visibilitychange',refresh);};
  },[reload,kind]);
  const feedback:ClassPost[] = legacy.map(n=>({id:'feedback-'+n.assignment_id,author_name:author,student_id:'individual',body:n.body??'',title:n.title,created_at:n.happened_at,attachments:[],comments_open:false,comments:[]}));
  const visible=[...(posts??[]).filter(p=>(!kind || (p.kind??'lesson')===kind) && (!postId || p.id===postId)),...feedback].sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at));
  return <>{error && <div role="alert">{!token && <p>{label('게시글을 불러오지 못했어요.','Could not load posts.')}</p>}<button className={button} onClick={()=>void reload()}>{token ? label('수업 소식 다시 불러오기','Retry class news') : label('다시 시도','Retry')}</button></div>}
    {!posts && !error && !token && <p role="status">{label('게시글을 불러오는 중이에요…','Loading posts…')}</p>}
    {visible.map(p=>onOpen ? <button type="button" className="journal-row" key={p.id} onClick={()=>onOpen(p)}>
      <strong>{p.title?.trim() || p.body.trim().split(/\r?\n/)[0] || label('첨부 게시글','Post with attachments')}</strong>
      <time dateTime={p.created_at}>{new Date(p.created_at).toLocaleDateString(label('ko-KR','en'),{month:'short',day:'numeric',timeZone:'Asia/Seoul'})}</time>
      <span className="material-symbols-outlined" aria-hidden="true">chevron_right</span>
    </button> : <PostCard key={p.id} post={p} onRefresh={reload} token={token} fullBody={!token && !!postId && kind==='lesson'}/>)}
    {posts && visible.length===0 && !error && <p>{kind==='announcement'?label('아직 등록된 공지가 없어요.','No announcements yet.'):label('아직 등록된 수업 소식이 없어요.','No class news yet.')}</p>}
  </>;
}
export function ParentClassPosts(props:{token:string;kind:PostKind;legacy?:ParentNotice[];author:string}) {
  return <Feed key={props.token} {...props}/>;
}
export function TeacherClassPosts({kind,onKind,...props}:TeacherProps & {kind:PostKind;onKind:(kind:PostKind)=>void}) {
  const label=useLabels();
  const [writing,setWriting]=useState<PostKind|null>(null);
  const [published,setPublished]=useState<PublishedPost|null>(null);
  const [detail,setDetail]=useState<PublishedPost|null>(null);
  const [revision,setRevision]=useState(0);
  const heading=(type:PostKind)=>type==='lesson'?label('수업 소식','Class news'):label('공지','Announcements');
  function onPublished(post:PublishedPost) {
    setWriting(null);
    setPublished(post);
    onKind(post.kind);
    setRevision(n=>n+1);
  }
  const lessonDetail=detail?.kind==='lesson';
  function closeDetail() {
    setDetail(null);
    setRevision(n=>n+1);
  }
  return <section className="class-journal" aria-label={label('알림장','Class journal')}>
    <div className="journal-toolbar">
      <div className="journal-types" role="group" aria-label={label('게시글 유형','Post type')}>
        {(['lesson','announcement'] as const).map(type=><button key={type} type="button" aria-pressed={kind===type}
          onClick={()=>onKind(type)}>{heading(type)}</button>)}
      </div>
      <div className="journal-actions">
        <button type="button" className={button} onClick={()=>setWriting('announcement')}>{label('공지 작성','Write announcement')}</button>
        <button type="button" className="journal-compose bg-primary text-white" onClick={()=>setWriting('lesson')}>
          <span aria-hidden="true">＋</span> {label('수업 글 작성','Write lesson post')}</button>
      </div>
    </div>
    {published && <div role="status" className="flex flex-wrap items-center gap-2 py-2">
      {published.kind==='lesson'?label('수업 글을 게시했어요.','Lesson post published.'):label('공지를 게시했어요.','Announcement published.')}
      <button className={button} onClick={()=>setDetail(published)}>{published.kind==='lesson'?label('방금 쓴 글 보기','View new post'):label('방금 쓴 공지 보기','View new announcement')}</button>
    </div>}
    <Feed key={kind+'/'+revision} classId={props.classId} kind={kind} onOpen={post=>setDetail({id:post.id,classId:props.classId,kind})}/>
    {writing && <Composer {...props} kind={writing} cancel={()=>setWriting(null)} done={onPublished}/>}
    {detail && <AccessibleDialog label={heading(detail.kind)} onClose={closeDetail}>
      <header className={'flex items-center justify-between gap-3'+(lessonDetail?' px-4 pt-4 sm:px-6':'')}>
        <h2 className={'font-bold'+(lessonDetail?' min-w-0 [overflow-wrap:anywhere]':'')}>{props.classes.find(c=>c.id===detail.classId)?.name} · {heading(detail.kind)}</h2>
        <button type="button" className={button+(lessonDetail?' shrink-0':'')} onClick={closeDetail}>{label('닫기','Close')}</button>
      </header>
      <Feed key={detail.id} classId={detail.classId} postId={detail.id} kind={detail.kind}/>
    </AccessibleDialog>}
  </section>;
}
