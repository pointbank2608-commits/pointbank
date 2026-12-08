import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

export async function checkClassPosts(db, { academy, classId, otherClass, teacher, family }) {
  await db.exec(`
    reset role;
    create schema storage;
    create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner_id text, metadata jsonb, unique(bucket_id,name));
    alter table storage.objects enable row level security;
    grant usage on schema storage to anon,authenticated;
    grant select,insert,delete on storage.objects to anon,authenticated;
  `);
  await db.exec(await readFile(new URL('../../../supabase/174_parent_class_posts.sql', import.meta.url), 'utf8'));
  await db.exec("alter table classes add column name text not null default '테스트 반'");
  await db.exec(await readFile(new URL('../../../supabase/175_parent_lesson_feed.sql', import.meta.url), 'utf8'));
  await db.exec(await readFile(new URL('../../../supabase/186_selected_lesson_post_recipients.sql', import.meta.url), 'utf8'));
  const val = async (query, args = []) => (await db.query(query, args)).rows[0]?.value;
  assert.equal(await val("select public value from storage.buckets where id='class-post-media'"), false);
  const [child, sibling] = family.sessions;
  const outsideClass = crypto.randomUUID();
  const peer = crypto.randomUUID();
  const outsideChild = crypto.randomUUID();
  await db.query('insert into classes(id,academy_id) values($1,$2)',[outsideClass,academy]);
  await db.query("insert into students(id,academy_id,class_id,name) values($1,$2,$3,'같은 반 이웃'),($4,$2,$5,'다른 반 이웃')",
    [peer,academy,classId,outsideChild,outsideClass]);
  const request = crypto.randomUUID();
  const photo = `${teacher}/${request}/${crypto.randomUUID()}.png`;
  const video = `${teacher}/${request}/${crypto.randomUUID()}.mp4`;
  const files = [{ path: photo, kind: 'image' }, { path: video, kind: 'video' }];
  const publish = (student, id, body, attachments, open) => val(
    'select teacher_publish_class_post($1,$2,$3,$4,$5::jsonb,$6) value',
    [classId, student, id, body, JSON.stringify(attachments), open],
  );
  const list = (token) => val('select parent_class_posts($1) value', [token]);
  const update = (post, body, open) => db.query('select teacher_update_class_post($1,$2,$3)', [post,body,open]);
  const comment = (token, post, id, body) => db.query('select parent_comment_on_post($1,$2,$3,$4)', [token,post,id,body]);
  const media = (token, post, path) => val('select parent_post_media_path($1,$2,$3) value', [token,post,path]);
  const staff = async () => {
    await db.exec('reset role');
    await db.query("select set_config('test.actor',$1,false),set_config('test.academy',$2,false)", [teacher,academy]);
    await db.exec("set test.owner='no'; set test.staff='yes'; set role authenticated");
  };
  await staff();
  const connect = async (id,name,phone) => {
    await db.query('select parent_save_account($1,$2,$3,true)', [id,name,phone]);
    return (await val('select parent_login($1,$2) value',[name,phone])).sessions[0].token;
  };
  const peerToken = await connect(peer,'같은 반 보호자','01022223333');
  const outsideToken = await connect(outsideChild,'다른 반 보호자','01011110000');
  const upload = (path, mime) => db.query(
    "insert into storage.objects(bucket_id,name,owner_id,metadata) values('class-post-media',$1,$2,jsonb_build_object('mimetype',$3::text))",
    [path,teacher,mime],
  );
  await upload(photo, 'image/png');
  await upload(video, 'video/mp4');
  const body = 'The Missing Christmas\n수업 소식';
  const post = await publish(null,request,body,files,true);
  assert.equal(await publish(null,request,body,files,true),post);
  const privateRequest = crypto.randomUUID();
  const privatePhoto = `${teacher}/${privateRequest}/${crypto.randomUUID()}.png`;
  await upload(privatePhoto, 'image/png');
  const personal = await publish(child.student_id,privateRequest,'개별 소식',[{path:privatePhoto,kind:'image'}],false);
  await assert.rejects(publish(null,crypto.randomUUID(),'  ',[],true),/empty_post/);
  await assert.rejects(val('select teacher_class_posts($1) value',[otherClass]),/not_found/);
  await assert.rejects(publish(outsideChild,crypto.randomUUID(),'반을 확인해요',[],true),/not_found/);
  await db.exec('set role anon');
  const ownList = await list(child.token);
  assert.deepEqual(ownList.map(row=>row.id),[personal,post]);
  assert.equal(ownList[1].body,body);
  assert.deepEqual(ownList[1].attachments.map(row=>row.path),[photo,video]);
  assert.deepEqual((await list(sibling.token)).map(row=>row.id),[post]);
  assert.equal(await media(child.token,personal,privatePhoto),privatePhoto);
  assert.deepEqual((await list(peerToken)).map(row=>row.id),[post]);
  assert.deepEqual(await list(outsideToken),[]);
  await assert.rejects(list('0'.repeat(64)),/not_found/);
  await assert.rejects(media(sibling.token,personal,privatePhoto),/not_found/);
  await assert.rejects(media(peerToken,personal,privatePhoto),/not_found/);
  await assert.rejects(media(sibling.token,post,privatePhoto),/not_found/);
  await assert.rejects(media(outsideToken,post,photo),/not_found/);
  await assert.rejects(comment(peerToken,personal,crypto.randomUUID(),'권한 확인'),/not_found/);
  await assert.rejects(comment(outsideToken,post,crypto.randomUUID(),'권한 확인'),/not_found/);
  assert.deepEqual((await db.query("select name from storage.objects where bucket_id='class-post-media'")).rows,[]);
  const commentId = crypto.randomUUID();
  await comment(child.token,post,commentId,'고맙습니다.');
  await comment(child.token,post,commentId,'고맙습니다.');
  assert.equal((await list(sibling.token)).find(row=>row.id===post).comments.length,1);
  await staff();
  assert.equal((await val('select teacher_class_posts($1) value',[classId])).find(row=>row.id===post).comments[0].body,'고맙습니다.');
  await update(post,body,false);
  await db.exec('set role anon');
  await assert.rejects(comment(child.token,post,crypto.randomUUID(),'닫힌 댓글'),/comments_closed/);
  assert.equal((await list(child.token)).find(row=>row.id===post).comments.length,1);
  await staff();
  await update(post,body,true);
  await db.exec('set role anon');
  await comment(child.token,post,crypto.randomUUID(),'다시 쓸 수 있어요.');
  assert.equal((await list(child.token)).find(row=>row.id===post).comments.length,2);
  assert.equal((await list(child.token)).find(row=>row.id===personal).comments_open,false);
  await staff();
  const textOnly=await publish(null,crypto.randomUUID(),'수업 일정',[],false);
  const mediaOnly=[];
  for (const [kind,extension,mime] of [['image','png','image/png'],['video','mp4','video/mp4']]) {
    const id=crypto.randomUUID();
    const path=`${teacher}/${id}/${crypto.randomUUID()}.${extension}`;
    await upload(path,mime);
    const postId=await publish(null,id,'',[{kind,path}],false);
    mediaOnly.push({postId,path});
  }
  await db.exec('set role anon');
  const finalList=await list(child.token);
  assert.deepEqual(finalList.find(row=>row.id===textOnly).attachments,[]);
  for(const {postId,path} of mediaOnly) {
    assert.equal(finalList.find(row=>row.id===postId).body,'');
    assert.equal(await media(child.token,postId,path),path);
  }
  await db.exec('reset role');
  for (const count of [0,4,5,12,20,21]) {
    await staff();
    const id=crypto.randomUUID(), pictures=[];
    for (let i=0;i<count;i++) {
      const path=teacher+'/'+id+'/'+i+'.png';
      if(i<count-1) await upload(path,'image/png');
      pictures.unshift({path,kind:'image'});
    }
    const title=count?'교실 사진 '+count:null;
    const send=()=>val('select teacher_publish_lesson_post($1,$2,$3,$4,$5::jsonb,true,$6,$7) value',
      [classId,child.student_id,id,'첫 문단\n둘째 문단',JSON.stringify(pictures),title,count?'lesson':'announcement']);
    if(count===21) { await assert.rejects(send(),/too_many_attachments/); continue; }
    if(count) {
      await assert.rejects(send(),/invalid_attachment/);
      assert.ok(!(await list(child.token)).some(row=>row.id===id));
      await upload(pictures[0].path,'image/png');
    }
    assert.equal(await send(),id);
    assert.equal(await send(),id);
    const rows=(await list(child.token)).filter(row=>row.id===id);
    assert.equal(rows.length,1);
    assert.equal(rows[0].title,title);
    assert.equal(rows[0].kind,count?'lesson':'announcement');
    assert.deepEqual(rows[0].attachments,pictures);
    assert.ok(!(await list(peerToken)).some(row=>row.id===id));
  }
  await db.exec('reset role');
  const extra = [crypto.randomUUID(),crypto.randomUUID()];
  await db.query("insert into students(id,academy_id,class_id,name) values ($1,$3,$4,'테스트 가'),($2,$3,$4,'테스트 나')",
    [...extra,academy,classId]);
  await staff();
  const tokens=[child.token,peerToken,await connect(extra[0],'검수 가','01011112222'),await connect(extra[1],'검수 나','01011113333')];
  const recipients=[child.student_id,peer,...extra];
  const selectedEndpoints=tokens.map((_,i)=>'https://fcm.googleapis.com/test/selected-'+i);
  const subscriptions=[...selectedEndpoints,'https://fcm.googleapis.com/test/excluded'];
  for (const [i,token] of [...tokens,sibling.token].entries()) {
    const subscription=await val('select parent_set_push($1,$2,true,$3,$4) value',
      [token,subscriptions[i],'a'.repeat(87),'b'.repeat(22)]);
    assert.equal(subscription.enabled,true);
  }
  const groupId=crypto.randomUUID();
  const groupPhoto=teacher+'/'+groupId+'/group.png';
  await upload(groupPhoto,'image/png');
  const pictures=JSON.stringify([{kind:'image',path:groupPhoto}]);
  const notes='첫 문단\n\n다음 문단';
  const sendSelected=(ids,id=groupId,photos=pictures)=>val(
    'select teacher_publish_selected_lesson_post($1,$2::uuid[],$3,$4,$5::jsonb,true,$6) value',
    [classId,ids,id,notes,photos,'수신 대상 확인']);
  await assert.rejects(sendSelected([]),/invalid_recipients/);
  await assert.rejects(sendSelected(null),/invalid_recipients/);
  await assert.rejects(sendSelected([child.student_id,outsideChild]),/invalid_recipients/);
  assert.equal(await sendSelected(recipients),groupId);
  assert.equal(await sendSelected([...recipients].reverse()),groupId);
  await assert.rejects(sendSelected([peer]),/request_conflict/);
  await assert.rejects(val('select teacher_publish_lesson_post($1,null,$2,$3,$4::jsonb,true,$5,$6) value',
    [classId,groupId,notes,pictures,'수신 대상 확인','lesson']),/request_conflict/);
  const singleId=crypto.randomUUID();
  assert.equal(await sendSelected([peer],singleId,'[]'),singleId);
  assert.equal((await val('select teacher_class_posts($1) value',[classId])).filter(p=>p.id===groupId).length,1);
  await db.exec('set role anon');
  for (const token of tokens) {
    const rows=(await list(token)).filter(p=>p.id===groupId);
    assert.equal(rows.length,1);
    assert.equal(rows[0].body,notes);
    assert.equal(rows[0].recipient_count,4);
    assert.equal('recipient_students' in rows[0],false);
    assert.equal(await media(token,groupId,groupPhoto),groupPhoto);
  }
  for (const token of [sibling.token,outsideToken]) {
    assert.ok(!(await list(token)).some(p=>p.id===groupId));
    await assert.rejects(media(token,groupId,groupPhoto),/not_found/);
    await assert.rejects(comment(token,groupId,crypto.randomUUID(),'테스트'),/not_found/);
  }
  assert.ok((await list(peerToken)).some(p=>p.id===singleId));
  assert.ok(!(await list(child.token)).some(p=>p.id===singleId));
  await db.exec('reset role');
  const queued=await db.query(`select distinct ps.student_id from parent_push_queue q
    join parent_push_devices d on d.id=q.device_id join parent_sessions ps on ps.id=d.session_id
    where q.source='class_post' and q.assignment_id=$1 and q.event='feedback'`,[groupId]);
  assert.deepEqual(queued.rows.map(r=>r.student_id).sort(),[...recipients].sort());
  const claimed=await db.query(`select j.endpoint from parent_claim_push() j join parent_push_queue q on q.id=j.id
    where q.source='class_post' and q.assignment_id=$1`,[groupId]);
  assert.deepEqual(claimed.rows.map(r=>r.endpoint).filter(e=>subscriptions.includes(e)).sort(),selectedEndpoints);
  console.log('PASS: four selected children, excluded sibling, single recipient, empty selection, photos, comments and retry.');
  console.log('PASS: photo limits, saved order, optional title, announcements, failed publication and retry.');
  console.log('PASS: mixed media, child-specific media and comments, source audience, publication/comment retries, comment settings after close and reopen.');
}
