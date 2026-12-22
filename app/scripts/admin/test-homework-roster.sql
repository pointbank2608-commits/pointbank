-- Run after migration 215 on a test database. All fixture data is rolled back.
begin;
do $test$
declare a uuid; u uuid:=gen_random_uuid(); c uuid; b uuid; s uuid; t uuid; x uuid; p public.homework_seat_plans; o public.homework_seat_orders;
today date:=(now() at time zone 'Asia/Seoul')::date; amt int; d uuid:=gen_random_uuid(); q jsonb;
begin
 insert into auth.users(id,email,raw_user_meta_data) values(u,u::text||'@example.invalid','{}');
 insert into public.academies(name) values('QA homework roster') returning id into a;
 insert into public.profiles(id,role,academy_id,display_name) values(u,'owner',a,'QA') on conflict(id) do update set academy_id=a,role='owner';
 perform set_config('request.jwt.claims',json_build_object('sub',u,'role','authenticated')::text,true);
 perform set_config('request.jwt.claims','{"role":"service_role"}',true);
 update public.academies set features=coalesce(features,'{}')||'{"homework":true}'::jsonb where id=a;
 perform set_config('request.jwt.claims',json_build_object('sub',u,'role','authenticated')::text,true);
 insert into public.classes(academy_id,name) values(a,'A') returning id into c;
 insert into public.classes(academy_id,name) values(a,'B') returning id into b;
 insert into public.students(academy_id,class_id,name) values(a,c,'One') returning id into s;
 insert into public.students(academy_id,class_id,name) values(a,b,'Two') returning id into t;
 if public.homework_subscription_quote(a,'standard')->>'amountKrw'<>'9900' then raise exception 'attendance is billed'; end if;
 perform public.save_homework_roster(c,'{}',array[s],null,null);
 perform public.save_homework_roster(b,array[s],array[s,t],null,null);
 begin
   perform public.save_homework_roster(c,public.roster_members(a),'{}',null,null);
   raise exception 'cross class removal';
 exception when raise_exception then if sqlerrm<>'roster_changed' then raise; end if; end;
 if public.homework_subscription_quote(a,'pro')->>'amountKrw'<>'24700' then raise exception 'pro'; end if;
 perform set_config('request.jwt.claims','{"role":"service_role"}',true);
 if not public.activate_tier_subscription(a,'qa-rollback',today-15,today+15,2,19700,'mock-'||a,'standard',1,u)
 then raise exception 'activation'; end if;
 perform set_config('request.jwt.claims',json_build_object('sub',u,'role','authenticated')::text,true);
 if (select next_billing_at from public.academies where id=a) is null then raise exception 'fixture no due'; end if;
 if not exists(select from public.homework_seat_students where student_id=t) then raise exception 'activation seats'; end if;
 insert into public.students(academy_id,class_id,name) values(a,c,'Three') returning id into x;
 if cardinality(public.roster_members(a))<>2 then raise exception 'registration'; end if;
 perform public.save_homework_roster(c,public.roster_members(a),array[t],today+15,14800);
 if not exists(select from public.homework_seat_students where academy_id=a and student_id=t and slot=1) then raise exception 'lost other class'; end if;
 q:=public.hw_send_with_seats('prepare',d,c,array[x],jsonb_build_object('id',gen_random_uuid(),'revision',0,'title','QA','items','[{"kind":"quiz","title":"Run","config":{},"content":{"questions":[{"qtype":"text","prompt":"run","correct":"run"}]}}]'::jsonb),null);
 if q is null or q->>'nextTotal' is distinct from '19700' or q->>'todayTotal' is distinct from '0' then raise exception 'no warning %',q; end if;
 q:=public.hw_send_with_seats('send',d);
 if q->'result' is null then raise exception 'no send %',q; end if;
 o:=public.open_roster_seat_order(a,u,1,2450,24600,today+15,'mock','mock',c,public.roster_members(a),array[t,x,s]);
 if public.settle_homework_seat_order(o.id,'paid')<>'applied' then raise exception 'order'; end if;
 perform public.settle_homework_seat_order(o.id,'paid');
 if cardinality(public.roster_members(a))<>3 then raise exception 'order replay'; end if;
 update public.students set archived_at=now() where id=x;
 select * into strict p from public.homework_seat_plans where academy_id=a;
 if p.renewal_seats<>2 or p.seats<>3 then raise exception 'archive'; end if;
 if public.homework_roster_snapshot()->'ids' is distinct from to_jsonb(public.roster_members(a)) then raise exception 'staff read'; end if;
 perform set_config('request.jwt.claims','{"role":"service_role"}',true);
 select amount_krw into strict amt from public.subscription_period_quote(a,today+15);
 if amt<>19700 then raise exception 'renewal %',amt; end if;
end $test$;
select 'ok' as roster_test;
rollback;
