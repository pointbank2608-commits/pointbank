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

function PostAttachment({media, postId, token}: {media:PostMedia; postId:string; token?:string}) {
  const label = useLabels();
  const [url, setUrl] = useState('');
  const [failed,setFailed] = useState(false);
  const [requested,setRequested] = useState(media.kind==='image');
  const [attempt,setAttempt] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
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
  if(media.kind==='video') return <video controls autoPlay playsInline className="max-h-96 w-full rounded-lg bg-black" src={url}/>;
  return <>
    <button className="block w-full" onClick={()=>dialog.current?.showModal()} aria-label={label('사진 크게 보기','Enlarge photo')}><img alt={label('수업 사진','Class photo')} src={url} className="mx-auto max-h-96 max-w-full rounded-lg object-contain"/></button>
    <dialog ref={dialog} className="m-auto max-h-[94dvh] max-w-[96vw] rounded-xl p-3 backdrop:bg-black/65">
      <button className={button+' mb-2'} onClick={()=>dialog.current?.close()}>{label('× 닫기','× Close')}</button>
      <img alt={label('확대 사진','Enlarged photo')} src={url} className="max-h-[78dvh] max-w-full object-contain"/>
    </dialog>
  </>;
}

function PostCard({post,token,onRefresh}: {post:ClassPost;token?:string;onRefresh:()=>Promise<void>}) {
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
    <header className="flex flex-wrap items-center justify-between gap-2"><b>{post.author_name}</b><time className="text-sm" dateTime={post.created_at}>{new Date(post.created_at).toLocaleString()}</time></header>
    {editing ? <div className="space-y-2">
      <textarea className={field} aria-label={label('게시물 본문','Post text')} value={body} onChange={e=>setBody(e.target.value)}/>
      <label className="block"><input type="checkbox" role="switch" checked={open} onChange={e=>setOpen(e.target.checked)}/> {label('학부모 댓글 허용','Allow parent comments')}</label>
      <button className={button} disabled={busy} onClick={()=>setEditing(false)}>{label('취소','Cancel')}</button>{' '}
      <button className={primary} disabled={busy||(!body.trim()&&!post.attachments.length)} onClick={()=>void save()}>{label('저장','Save')}</button>
    </div> : post.body && <p className="whitespace-pre-wrap break-words">{post.body}</p>}
    {post.attachments.map(media=><PostAttachment key={media.path} media={media} postId={post.id} token={token}/>)}
    {!token && !editing && <button className={button} onClick={()=>{setBody(post.body);setOpen(post.comments_open);setEditing(true)}}>{label('게시물 수정','Edit post')}</button>}
    {(post.comments_open||post.comments.length>0) && <div className="border-t border-outline-variant pt-2">
      <b>{label('댓글','Comments')} {post.comments.length}</b>
      {post.comments.map(c=><p key={c.id} className="whitespace-pre-wrap break-words py-1"><strong>{c.author_name}</strong> {c.body}</p>)}
    </div>}
    {token && post.comments_open && !closed && <form onSubmit={e=>{e.preventDefault();void save()}}>
      <label className="block text-sm">{post.student_id ? label('선생님께 댓글 남기기','Comment to the teacher') : label('우리 반에 댓글 남기기','Comment to the class')}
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
  return file.type.startsWith('image/') ? <img alt={file.name} src={url} className="max-h-28 max-w-full"/> : <video src={url} preload="metadata" controls className="max-h-28 max-w-full"/>;
}
interface TeacherProps {classId:string;className:string;userId:string;students:{id:string;name:string}[]}
function Composer({classId,className,userId,students,done,cancel}:TeacherProps & {done:()=>void;cancel:()=>void}) {
  const label=useLabels();
  const [individual,setIndividual]=useState(false);
  const [student,setStudent]=useState('');
  const [body,setBody]=useState('');
  const [open,setOpen]=useState(true);
  const [files,setFiles]=useState<FileDraft[]>([]);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const lock=useRef(false);
  const [request]=useState(()=>crypto.randomUUID());
  function add(list:FileList|null) {
    const valid: FileDraft[]=[];
    let invalid=false;
    for(const file of Array.from(list??[])) {
      if(!mediaTypes[file.type] || file.size>100*1024*1024 || !file.size) {invalid=true;continue;}
      valid.push({file,path:[userId,request,crypto.randomUUID()+'.'+mediaTypes[file.type]].join('/'),kind:file.type.startsWith('image/')?'image':'video',status:'ready'});
    }
    setFiles(prev=>[...prev,...valid]);
    setError(invalid?label('100MB 이하의 지원되는 사진·영상 파일을 선택해 주세요.','Choose supported photos or videos up to 100 MB each.'):'');
  }
  function status(path:string,value:FileDraft['status']) {setFiles(prev=>prev.map(f=>f.path===path?{...f,status:value}:f))}
  async function discard(removed: FileDraft[], close = false) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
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
    if(lock.current) return;
    lock.current=true; setBusy(true);setError('');
    try {
      let failed=false;
      for(const f of files.filter(f=>f.status!=='sent')) {
        status(f.path,'uploading');
        try {await uploadPostMedia(f.file,f.path);status(f.path,'sent')}
        catch {status(f.path,'failed');failed=true}
      }
      if(failed) {setError(label('첨부를 다시 시도하거나 제거한 뒤 게시해 주세요.','Retry or remove failed attachments.'));return}
      await postRpc('teacher_publish_class_post',{p_request:request,p_class:classId,p_student:individual?student:null,p_body:body,p_attachments:files.map(({path,kind})=>({path,kind})),p_comments_open:open});
      done();
    } catch {setError(label('게시하지 못했어요. 다시 시도해 주세요.','Could not publish. Please retry.'))}
    finally {lock.current=false;setBusy(false)}
  }
  const recipient=individual ? students.find(s=>s.id===student)?.name : className;
  return <form className={card} onSubmit={e=>{e.preventDefault();void publish()}}><fieldset disabled={busy} className="min-w-0 space-y-3">
    <legend className="font-bold">{label('수업 소식 글쓰기','Write class news')}</legend>
    <label><input type="radio" checked={!individual} onChange={()=>setIndividual(false)}/> {label('반 전체','Whole class')}</label>{' '}
    <label><input type="radio" checked={individual} onChange={()=>setIndividual(true)}/> {label('학생 개별','Individual student')}</label>
    {individual && <select className={field} aria-label={label('받는 학생','Recipient student')} value={student} onChange={e=>setStudent(e.target.value)}><option value="">{label('학생 선택','Choose student')}</option>{students.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select>}
    <textarea className={field} rows={3} aria-label={label('게시물 본문','Post text')} placeholder={label('수업 소식을 작성해 주세요','Share class news')} value={body} onChange={e=>setBody(e.target.value)}/>
    <label className="block">{label('사진·영상 추가','Add photos and videos')}<input className="block max-w-full" type="file" multiple accept={Object.keys(mediaTypes).join(',')} onChange={e=>{add(e.target.files);e.target.value=''}}/></label>
    {files.map(f=><div key={f.path} className="rounded border p-2"><DraftPreview file={f.file}/><p className="break-all">{f.file.name} {({ready:'',uploading:label('업로드 중…','Uploading…'),sent:label('업로드 완료','Uploaded'),failed:label('업로드 실패','Upload failed')})[f.status]}</p><button type="button" className={button} onClick={()=>void discard([f])}>{label('제거','Remove')}</button></div>)}
    <p className="font-bold">{recipient && (individual?recipient+label(' 학생 보호자',"'s guardian"):recipient+label(' 전체',' (whole class)'))}</p>
    <label className="block"><input type="checkbox" role="switch" checked={open} onChange={e=>setOpen(e.target.checked)}/> {label('학부모 댓글 허용','Allow parent comments')}</label>
    <button type="submit" className={primary} disabled={(!body.trim()&&!files.length)||!recipient}>{busy?label('게시 중…','Publishing…'):label('게시하기','Publish')}</button>{' '}
    <button type="button" className={button} onClick={()=>void discard(files,true)}>{label('취소','Cancel')}</button>
  </fieldset>{error && <p role="alert">{error}</p>}</form>;
}

function Feed({classId,token,hasNotices,revision}: {classId?:string;token?:string;hasNotices?:boolean;revision?:number}) {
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
  useEffect(()=>{void reload();return ()=>{serial.current++}},[reload,revision]);
  return <>{error && <button className={button} onClick={()=>void reload()}>{label('수업 소식 다시 불러오기','Retry class news')}</button>}
    {posts?.map(p=><PostCard key={p.id} post={p} onRefresh={reload} token={token}/>)}
    {token && posts?.length===0 && !hasNotices && !error && <p>{label('아직 알림이 없어요.','No notices yet.')}</p>}
  </>;
}
export function ParentClassPosts({token,hasNotices}: {token:string;hasNotices:boolean}) {
  return <Feed key={token} token={token} hasNotices={hasNotices}/>;
}
export function TeacherClassPosts(props:TeacherProps) {
  const label=useLabels();
  const [writing,setWriting]=useState(false);
  const [expanded,setExpanded]=useState(false);
  const [revision,setRevision]=useState(0);
  return <section className={card}><div className="flex items-center justify-between gap-2">
    <button className={button} aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>{label('수업 소식','Class news')}</button>
    {!writing && <button className={primary} onClick={()=>setWriting(true)}>{label('글쓰기','Write post')}</button>}</div>
    {writing && <Composer {...props} cancel={()=>setWriting(false)} done={()=>{setWriting(false);setExpanded(true);setRevision(n=>n+1)}}/>}
    {expanded && <Feed classId={props.classId} revision={revision}/>}
  </section>;
}
