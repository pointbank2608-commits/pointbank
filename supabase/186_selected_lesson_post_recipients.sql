begin;
-- NULL preserves existing class-wide and single-student audiences.
alter table public.class_posts add column recipient_students uuid[],
 add constraint class_post_recipient_scope check (recipient_students is null or
   (kind='lesson' and student_id is null and cardinality(recipient_students)>0));

create function public.class_post_includes_student(p public.class_posts, child uuid) returns boolean
language sql immutable set search_path=pg_catalog,public as $$
 select case when p.recipient_students is not null then child=any(p.recipient_students)
             else p.student_id is null or p.student_id=child end
$$;
revoke all on function public.class_post_includes_student(public.class_posts,uuid) from public,anon,authenticated;

create or replace function public.class_post_view(p public.class_posts) returns jsonb
language sql stable set search_path=pg_catalog,public as $$
 select (to_jsonb(p)-'author_id'-'recipient_students') || jsonb_build_object('recipient_count',cardinality(p.recipient_students),'class_name',(select name from classes where id=p.class_id),'comments',coalesce((
   select jsonb_agg(jsonb_build_object('id',c.id,'body',c.body,'author_name',c.author_name,'created_at',c.created_at)
                    order by c.created_at,c.id) from class_post_comments c where c.post_id=p.id),'[]'::jsonb))
$$;

create function public.write_class_post(p_class uuid,p_student uuid,p_request uuid,p_body text,p_attachments jsonb,p_comments_open boolean,p_title text,p_kind text,p_recipients uuid[])
returns uuid language plpgsql security definer set search_path=pg_catalog,public as $$
declare item jsonb; media text; previous class_posts; audience uuid[]; by_name text;
begin
 perform communication_staff(p_class);
 if p_recipients is not null then
   if p_kind is distinct from 'lesson' or p_student is not null or cardinality(p_recipients)=0 then
     raise exception 'invalid_recipients';
   end if;
   select array_agg(id order by id) into audience from (
     select id from public.students where class_id=p_class and academy_id=my_academy_id() and archived_at is null and id=any(p_recipients)
     order by id for share
   ) members;
   if coalesce(cardinality(audience),0)<>cardinality(p_recipients) then raise exception 'invalid_recipients'; end if;
 end if;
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
 insert into class_posts(id,class_id,student_id,author_id,author_name,body,attachments,comments_open,title,kind,recipient_students)
 values(p_request,p_class,p_student,auth.uid(),by_name,coalesce(p_body,''),p_attachments,p_comments_open,nullif(btrim(p_title),''),p_kind,audience) on conflict(id) do nothing;
 if not found then
  select * into previous from class_posts where id=p_request;
  if previous.author_id is distinct from auth.uid() or previous.class_id<>p_class or previous.student_id is distinct from p_student
    or previous.recipient_students is distinct from audience or previous.title is distinct from nullif(btrim(p_title),'') or previous.kind<>p_kind
    or previous.body<>coalesce(p_body,'') or previous.attachments<>p_attachments or previous.comments_open<>p_comments_open then raise exception 'request_conflict'; end if;
 end if;
 return p_request;
end $$;

revoke all on function public.write_class_post(uuid,uuid,uuid,text,jsonb,boolean,text,text,uuid[]) from public,anon,authenticated;

create or replace function public.write_class_post(p_class uuid,p_student uuid,p_request uuid,p_body text,p_attachments jsonb,p_comments_open boolean,p_title text,p_kind text)
returns uuid language sql security definer set search_path=pg_catalog,public as $$
 select public.write_class_post(p_class,p_student,p_request,p_body,p_attachments,p_comments_open,p_title,p_kind,null)
$$;

create function public.teacher_publish_selected_lesson_post(p_class uuid,p_students uuid[],p_request uuid,p_body text,p_attachments jsonb,p_comments_open boolean,p_title text)
returns uuid language plpgsql security definer set search_path=pg_catalog,public as $$
begin
 if p_students is null or cardinality(p_students)=0 then raise exception 'invalid_recipients'; end if;
 if exists(select 1 from jsonb_array_elements(p_attachments) f where f->>'kind' is distinct from 'image')
 then raise exception 'photos_only'; end if;
 return public.write_class_post(p_class,null,p_request,p_body,p_attachments,p_comments_open,p_title,'lesson',p_students);
end $$;
revoke all on function public.teacher_publish_selected_lesson_post(uuid,uuid[],uuid,text,jsonb,boolean,text) from public,anon,authenticated;
grant execute on function public.teacher_publish_selected_lesson_post(uuid,uuid[],uuid,text,jsonb,boolean,text) to authenticated;

create or replace function public.parent_class_posts(p_token text) returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare sid uuid := (parent_resolve(p_token)).student_id;
begin
 if sid is null then raise exception 'not_found'; end if;
 return coalesce((select jsonb_agg(class_post_view(p) order by p.created_at desc,p.id)
  from students s join class_posts p on p.class_id=s.class_id and public.class_post_includes_student(p,s.id)
  where s.id=sid and s.archived_at is null),'[]'::jsonb);
end $$;

create or replace function public.parent_comment_on_post(p_token text,p_post uuid,p_request uuid,p_body text) returns void
language plpgsql security definer set search_path=pg_catalog,public as $$
declare sid uuid:=(parent_resolve(p_token)).student_id; target class_posts; previous class_post_comments; by_name text;
begin
 select p.* into target from students s join class_posts p on p.class_id=s.class_id and public.class_post_includes_student(p,s.id)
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

create or replace function public.parent_post_media_path(p_token text,p_post uuid,p_path text) returns text
language plpgsql stable security definer set search_path=pg_catalog,public as $$
begin
 if exists(select 1 from students s join class_posts p on p.class_id=s.class_id and public.class_post_includes_student(p,s.id)
 where s.id=(parent_resolve(p_token)).student_id and s.archived_at is null and p.id=p_post
 and p.attachments @> jsonb_build_array(jsonb_build_object('path',p_path))) then return p_path; end if;
 raise exception 'not_found';
end $$;


-- Publish and claim use the same audience and class feedback-channel settings.
create view public.selected_post_push_recipients as
 select p.id as post_id,s.id as student_id from public.class_posts p
 cross join lateral unnest(p.recipient_students) recipient(id)
 join public.students s on s.id=recipient.id and s.class_id=p.class_id and s.archived_at is null
 left join public.parent_class_channels channel on channel.class_id=p.class_id
 where (public.parent_channels(p.class_id)->>'feedback')::boolean
 and p.created_at>=coalesce((channel.enabled_since->>'feedback')::timestamptz,'-infinity');
revoke all on public.selected_post_push_recipients from public,anon,authenticated;

create function public.queue_selected_lesson_feedback() returns trigger
language plpgsql security definer set search_path=pg_catalog,public as $$
begin
 insert into public.parent_push_queue(device_id,source,assignment_id,event)
 select d.id,'class_post',new.id,'feedback' from public.selected_post_push_recipients r
 join public.parent_sessions ps on ps.student_id=r.student_id and ps.expires_at>now()
 join public.parent_push_devices d on d.session_id=ps.id
 where r.post_id=new.id on conflict do nothing;
 return new;
end $$;
revoke all on function public.queue_selected_lesson_feedback() from public,anon,authenticated;
create trigger selected_lesson_feedback after insert on public.class_posts for each row
 when (new.recipient_students is not null) execute function public.queue_selected_lesson_feedback();

create or replace function public.parent_claim_push() returns table(id uuid,session_id uuid,tries integer,
  endpoint text,p256dh text,auth_key text,lang text,event text)
language plpgsql security definer set search_path=pg_catalog,public as $$
begin
  delete from public.parent_login_failures where failed_at<now()-interval '1 day';
  delete from public.parent_invites where expires_at<=now();
  delete from public.parent_sessions p where p.expires_at<=now()
    or exists(select 1 from public.students s where s.id=p.student_id and s.archived_at is not null);
  delete from public.parent_push_queue where created_at<now()-interval '7 days';
  -- A clock tick, not a client visit, detects missing completion after a deadline.
  insert into public.parent_push_queue(device_id,source,assignment_id,event)
    select d.id,n.source,n.assignment_id,n.kind from public.parent_push_devices d
    join public.parent_sessions p on p.id=d.session_id
    join public.parent_notice_rows n on n.student_id=p.student_id and n.kind='overdue'
    where n.happened_at>=d.registered_at and n.happened_at>=now()-interval '1 day'
      and p.expires_at>now()
    on conflict do nothing;
  return query with batch as (
    select q.id from public.parent_push_queue q join public.parent_push_devices d on d.id=q.device_id
    join public.parent_sessions p on p.id=d.session_id
    where not q.done and q.tries<5 and q.next_at<=now() and q.created_at>=now()-interval '1 day'
      and (exists(select 1 from public.parent_notice_rows n where n.student_id=p.student_id
        and n.source=q.source and n.assignment_id=q.assignment_id and n.kind=q.event)
        or (q.source='class_post' and q.event='feedback' and exists (
          select 1 from public.selected_post_push_recipients r where r.post_id=q.assignment_id and r.student_id=p.student_id)))
    order by q.next_at,q.created_at,q.id limit 25 for update of q skip locked
  ), claimed as (
    update public.parent_push_queue q set tries=q.tries+1,next_at=now()+interval '2 minutes'*power(2,q.tries)
      from batch b where q.id=b.id returning q.*
  ) select c.id,d.session_id,c.tries,d.endpoint,d.p256dh,d.auth_key,d.lang,c.event
    from claimed c join public.parent_push_devices d on d.id=c.device_id;
end $$;
commit;
