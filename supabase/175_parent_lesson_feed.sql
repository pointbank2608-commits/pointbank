begin;
alter table public.class_posts add column title text,
 add column kind text not null default 'lesson' check(kind in ('lesson','announcement'));
create or replace function public.class_post_view(p public.class_posts) returns jsonb
language sql stable set search_path=pg_catalog,public as $$
 select (to_jsonb(p)-'author_id') || jsonb_build_object('class_name',(select name from classes where id=p.class_id),'comments',coalesce((
   select jsonb_agg(jsonb_build_object('id',c.id,'body',c.body,'author_name',c.author_name,'created_at',c.created_at)
                    order by c.created_at,c.id) from class_post_comments c where c.post_id=p.id),'[]'::jsonb))
$$;

create function public.write_class_post(p_class uuid,p_student uuid,p_request uuid,p_body text,p_attachments jsonb,p_comments_open boolean,p_title text,p_kind text)
returns uuid language plpgsql security definer set search_path=pg_catalog,public as $$
declare item jsonb; media text; previous class_posts; by_name text;
begin
 perform communication_staff(p_class);
 if p_student is not null and not exists(select 1 from students where id=p_student and class_id=p_class and archived_at is null)
 then raise exception 'not_found'; end if;
 if p_request is null or jsonb_typeof(p_attachments) is distinct from 'array' or p_comments_open is null
 or (btrim(coalesce(p_body,''))='' and jsonb_array_length(p_attachments)=0) then raise exception 'empty_post'; end if;
 if jsonb_array_length(p_attachments)>20 then raise exception 'too_many_attachments'; end if;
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
 insert into class_posts(id,class_id,student_id,author_id,author_name,body,attachments,comments_open,title,kind)
 values(p_request,p_class,p_student,auth.uid(),by_name,coalesce(p_body,''),p_attachments,p_comments_open,nullif(btrim(p_title),''),p_kind) on conflict(id) do nothing;
 if not found then
  select * into previous from class_posts where id=p_request;
  if previous.author_id is distinct from auth.uid() or previous.class_id<>p_class or previous.student_id is distinct from p_student
    or previous.title is distinct from nullif(btrim(p_title),'') or previous.kind<>p_kind
    or previous.body<>coalesce(p_body,'') or previous.attachments<>p_attachments or previous.comments_open<>p_comments_open then raise exception 'request_conflict'; end if;
 end if;
 return p_request;
end $$;


revoke all on function public.write_class_post(uuid,uuid,uuid,text,jsonb,boolean,text,text) from public,anon,authenticated;
-- Older clients can continue publishing and reading their original media formats.
create or replace function public.teacher_publish_class_post(p_class uuid,p_student uuid,p_request uuid,p_body text,p_attachments jsonb,p_comments_open boolean)
returns uuid language sql security definer set search_path=pg_catalog,public as $$
 select write_class_post(p_class,p_student,p_request,p_body,p_attachments,p_comments_open,null,'lesson')
$$;

create function public.teacher_publish_lesson_post(p_class uuid,p_student uuid,p_request uuid,p_body text,p_attachments jsonb,p_comments_open boolean,p_title text,p_kind text)
returns uuid language plpgsql security definer set search_path=pg_catalog,public as $$
begin
 if exists(select 1 from jsonb_array_elements(p_attachments) f where f->>'kind' is distinct from 'image')
 then raise exception 'photos_only'; end if;
 return write_class_post(p_class,p_student,p_request,p_body,p_attachments,p_comments_open,p_title,p_kind);
end $$;
revoke all on function public.teacher_publish_lesson_post(uuid,uuid,uuid,text,jsonb,boolean,text,text) from public,anon,authenticated;
grant execute on function public.teacher_publish_lesson_post(uuid,uuid,uuid,text,jsonb,boolean,text,text) to authenticated;
commit;
