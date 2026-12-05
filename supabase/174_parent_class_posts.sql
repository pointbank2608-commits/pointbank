-- Class news shares the teacher class-management and parent portal identities.
begin;
create table public.class_posts (
 id uuid primary key,
 class_id uuid not null references public.classes on delete cascade,
 student_id uuid references public.students on delete cascade,
 author_id uuid references public.profiles on delete set null,
 author_name text not null,
 body text not null,
 attachments jsonb not null check(jsonb_typeof(attachments)='array'),
 comments_open boolean not null default true,
 created_at timestamptz not null default now(),
 check (btrim(body)<>'' or jsonb_array_length(attachments)>0)
);
create index class_posts_feed on public.class_posts(class_id,created_at desc);
create table public.class_post_comments (
 id uuid primary key,
 post_id uuid not null references public.class_posts on delete cascade,
 student_id uuid not null references public.students on delete cascade,
 author_name text not null, body text not null check(btrim(body)<>''),
 created_at timestamptz not null default now()
);
create index class_post_thread on public.class_post_comments(post_id,created_at,id);
alter table public.class_posts enable row level security;
alter table public.class_post_comments enable row level security;
revoke all on public.class_posts,public.class_post_comments from public,anon,authenticated;

create function public.class_post_view(p public.class_posts) returns jsonb
language sql stable set search_path=pg_catalog,public as $$
 select (to_jsonb(p)-'author_id') || jsonb_build_object('comments',coalesce((
   select jsonb_agg(jsonb_build_object('id',c.id,'body',c.body,'author_name',c.author_name,'created_at',c.created_at)
                    order by c.created_at,c.id) from class_post_comments c where c.post_id=p.id),'[]'::jsonb))
$$;

create function public.teacher_class_posts(p_class uuid) returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,public as $$
begin
 perform communication_staff(p_class);
 return coalesce((select jsonb_agg(class_post_view(p) order by p.created_at desc,p.id)
                  from class_posts p where p.class_id=p_class),'[]'::jsonb);
end $$;

create function public.parent_class_posts(p_token text) returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare sid uuid := (parent_resolve(p_token)).student_id;
begin
 if sid is null then raise exception 'not_found'; end if;
 return coalesce((select jsonb_agg(class_post_view(p) order by p.created_at desc,p.id)
  from students s join class_posts p on p.class_id=s.class_id and (p.student_id is null or p.student_id=s.id)
  where s.id=sid and s.archived_at is null),'[]'::jsonb);
end $$;

create function public.teacher_publish_class_post(p_class uuid,p_student uuid,p_request uuid,p_body text,p_attachments jsonb,p_comments_open boolean)
returns uuid language plpgsql security definer set search_path=pg_catalog,public as $$
declare item jsonb; media text; previous class_posts; by_name text;
begin
 perform communication_staff(p_class);
 if p_student is not null and not exists(select 1 from students where id=p_student and class_id=p_class and archived_at is null)
 then raise exception 'not_found'; end if;
 if p_request is null or jsonb_typeof(p_attachments) is distinct from 'array' or p_comments_open is null
 or (btrim(coalesce(p_body,''))='' and jsonb_array_length(p_attachments)=0) then raise exception 'empty_post'; end if;
 for item in select value from jsonb_array_elements(p_attachments) loop
   media:=item->>'path';
   if media is null or media !~ ('^'||auth.uid()::text||'/'||p_request::text||'/[A-Za-z0-9_-]+\.[A-Za-z0-9]+$')
     or coalesce(item->>'kind','') not in ('image','video')
     or not exists(select 1 from storage.objects where bucket_id='class-post-media' and name=media
       and split_part(metadata->>'mimetype','/',1)=item->>'kind' for share)
   then raise exception 'invalid_attachment'; end if;
 end loop;
 if (select count(distinct value->>'path') from jsonb_array_elements(p_attachments))<>jsonb_array_length(p_attachments)
 then raise exception 'invalid_attachment'; end if;
 select coalesce(nullif(display_name,''),'선생님') into by_name from profiles where id=auth.uid();
 insert into class_posts(id,class_id,student_id,author_id,author_name,body,attachments,comments_open)
 values(p_request,p_class,p_student,auth.uid(),by_name,coalesce(p_body,''),p_attachments,p_comments_open) on conflict(id) do nothing;
 if not found then
  select * into previous from class_posts where id=p_request;
  if previous.author_id is distinct from auth.uid() or previous.class_id<>p_class or previous.student_id is distinct from p_student
    or previous.body<>coalesce(p_body,'') or previous.attachments<>p_attachments or previous.comments_open<>p_comments_open then raise exception 'request_conflict'; end if;
 end if;
 return p_request;
end $$;

create function public.teacher_update_class_post(p_post uuid,p_body text,p_comments_open boolean) returns void
language plpgsql security definer set search_path=pg_catalog,public as $$
declare target class_posts;
begin
 select * into target from class_posts where id=p_post for update;
 perform communication_staff(target.class_id);
 update class_posts set body=coalesce(p_body,''),comments_open=p_comments_open where id=p_post;
end $$;

create function public.parent_comment_on_post(p_token text,p_post uuid,p_request uuid,p_body text) returns void
language plpgsql security definer set search_path=pg_catalog,public as $$
declare sid uuid:=(parent_resolve(p_token)).student_id; target class_posts; previous class_post_comments; by_name text;
begin
 select p.* into target from students s join class_posts p on p.class_id=s.class_id and (p.student_id is null or p.student_id=s.id)
 where s.id=sid and s.archived_at is null and p.id=p_post for update of p;
 if not found then raise exception 'not_found'; end if;
 select * into previous from class_post_comments where id=p_request;
 if found then
   if previous.student_id=sid and previous.post_id=p_post and previous.body=btrim(p_body) then return; end if;
   raise exception 'request_conflict';
 end if;
 if not target.comments_open then raise exception 'comments_closed'; end if;
 select name||' 보호자' into by_name from students where id=sid;
 insert into class_post_comments(id,post_id,student_id,author_name,body) values(p_request,p_post,sid,by_name,btrim(p_body));
end $$;

create function public.parent_post_media_path(p_token text,p_post uuid,p_path text) returns text
language plpgsql stable security definer set search_path=pg_catalog,public as $$
begin
 if exists(select 1 from students s join class_posts p on p.class_id=s.class_id and (p.student_id is null or p.student_id=s.id)
 where s.id=(parent_resolve(p_token)).student_id and s.archived_at is null and p.id=p_post
 and p.attachments @> jsonb_build_array(jsonb_build_object('path',p_path))) then return p_path; end if;
 raise exception 'not_found';
end $$;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('class-post-media','class-post-media',false,104857600,
 array['image/jpeg','image/png','image/webp','image/gif','image/avif','video/mp4','video/webm','video/quicktime','video/ogg']);
create function public.teacher_can_read_post_media(p_path text) returns boolean
language sql stable security definer set search_path=pg_catalog,public as $$
 select is_staff() and exists(select 1 from class_posts p join classes c on c.id=p.class_id
 where c.academy_id=my_academy_id() and p.attachments @> jsonb_build_array(jsonb_build_object('path',p_path)))
$$;
-- Only the uploader can discard an attachment that has never been published.
create function public.teacher_owns_draft_media(p_path text) returns boolean
language sql stable security definer set search_path=pg_catalog,public as $$
 select is_staff() and split_part(p_path,'/',1)=auth.uid()::text and not exists(
  select 1 from class_posts p where p.attachments @> jsonb_build_array(jsonb_build_object('path',p_path)))
$$;
create policy class_post_upload on storage.objects for insert to authenticated with check
 (bucket_id='class-post-media' and public.is_staff() and split_part(name,'/',1)=auth.uid()::text);
create policy class_post_staff_read on storage.objects for select to authenticated using
 (bucket_id='class-post-media' and (public.teacher_can_read_post_media(name) or public.teacher_owns_draft_media(name)));
create policy class_post_discard on storage.objects for delete to authenticated using
 (bucket_id='class-post-media' and public.teacher_owns_draft_media(name));

revoke all on function public.class_post_view(public.class_posts),public.teacher_class_posts(uuid),
 public.parent_class_posts(text),public.teacher_publish_class_post(uuid,uuid,uuid,text,jsonb,boolean),
 public.teacher_update_class_post(uuid,text,boolean),public.parent_comment_on_post(text,uuid,uuid,text),
 public.parent_post_media_path(text,uuid,text),public.teacher_can_read_post_media(text),public.teacher_owns_draft_media(text) from public,anon,authenticated;
grant execute on function public.teacher_class_posts(uuid),public.teacher_publish_class_post(uuid,uuid,uuid,text,jsonb,boolean),
 public.teacher_update_class_post(uuid,text,boolean),public.teacher_can_read_post_media(text),public.teacher_owns_draft_media(text) to authenticated;
grant execute on function public.parent_class_posts(text),public.parent_comment_on_post(text,uuid,uuid,text),
 public.parent_post_media_path(text,uuid,text) to anon,authenticated;
commit;
