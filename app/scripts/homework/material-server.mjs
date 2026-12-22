// Local browser QA: fixture teacher session and lists, real homework SQL in an ephemeral database.
import { createGuidedServer } from './guided-server.mjs';
import { readFileSync } from 'node:fs';
import { fixtureIds, fn } from './block-fixture.mjs';
import { materialDatabase, wordCards, sentenceCards } from './material-fixture.mjs';
import { installMaterialProjects, curriculumFixture } from './material-project-fixture.mjs';

const port=Number(process.env.HOMEWORK_QA_PORT || 5497);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error('Invalid fixture port');
const origin='http://127.0.0.1:'+port;
const {db,students}=await materialDatabase();
await db.exec('alter table transactions add column if not exists is_homework boolean default false');
await db.exec(fn(readFileSync(new URL('../../../supabase/041_homework_v2.sql',import.meta.url),'utf8'),'student_learning_card'));
await installMaterialProjects(db);
for (const file of ['093b_watch_report.sql','093d_watch_summary.sql','164a_homework_watch_daily_limit.sql','164b_homework_watch_completion.sql','164c_homework_watch_today.sql','168b_youtube_watch_targets.sql','182_daily_homework.sql','182b_daily_homework_rounds.sql','182c_daily_homework_portal.sql']) {
  await db.exec(readFileSync(new URL('../../../supabase/'+file,import.meta.url),'utf8'));
}
const speechQA=process.env.HOMEWORK_SPEECH_QA==='1';
if(speechQA) await (await import('./speech-fixture.mjs')).prepareSpeechFixture(db);
if(process.env.HOMEWORK_VOCABULARY_QA==='1') for(const name of ['194_vocabulary_schedules','194b_vocabulary_daily_plan','194c_vocabulary_runner','194d_vocabulary_portal','194e_vocabulary_publication','195_vocabulary_review_games','195b_vocabulary_daily_games','206_paced_homework','206a_paced_complete','206b_paced_plan','206b2_paced_progress','206c_paced_work','206d_paced_assignment','208_homework_calendar']) {
  await db.exec(readFileSync(new URL('../../../supabase/'+name+'.sql',import.meta.url),'utf8'));
}
if (process.env.HOMEWORK_REVIEW_QA==='1') {
  if(process.env.HOMEWORK_PREF_QA==='1') {
    await db.exec('create table parent_accounts(student_id uuid primary key,login_key bytea)');
    await db.exec(readFileSync(new URL('../../../supabase/196_homework_speech_preference.sql',import.meta.url),'utf8'));
  }
  for(const name of ['197_homework_choice_review','198_homework_activity_redo','200_homework_submission_status']) {
    await db.exec(readFileSync(new URL('../../../supabase/'+name+'.sql',import.meta.url),'utf8'));
  }
}
if(process.env.HOMEWORK_GUARDIAN_QA==='1'){
  const auth=readFileSync(new URL('../../../supabase/135_parent_login_updates.sql',import.meta.url),'utf8');
  await db.exec(`create table private_config(key text,value text);
    insert into private_config values('guardian_phone_key','fixture-only');
    create table parent_login_failures(fail_key bytea, failed_at timestamptz default now());`);
  await db.exec(auth.slice(auth.indexOf('create function public.parent_login_key'),auth.indexOf('$$;')+3));
  await db.exec(readFileSync(new URL('../../../supabase/199_homework_guardian_speech.sql',import.meta.url),'utf8'));
  await db.query("insert into parent_accounts(student_id,login_key) values($1,parent_login_key('Guardian','01000000000'))",[students[0].id]);
}
const bank=await curriculumFixture(db);
if (process.env.HOMEWORK_STUDENT_QA === '1') {
  await db.exec(readFileSync(new URL('../../../supabase/162_student_practice_words.sql',import.meta.url),'utf8'));
  await db.exec(readFileSync(new URL('../../../supabase/163_independent_practice_words.sql',import.meta.url),'utf8'));
  if (process.env.STUDENT_PRACTICE_QA === '1') {
    await db.exec("insert into student_practice_word_stages values ('검수 단계',1),('준비 단계',2)");
    for (const [level, title, entries, published] of [
      ['A','여행 연습',bank.slice(0,3),true], ['B','다음 연습',bank.slice(3,6),true], ['B','작성 중',bank.slice(6,7),false],
    ]) await db.query('insert into student_practice_word_sets(stage,level,title,word_ids,published) values ($1,$2,$3,$4,$5)',
      ['검수 단계',level,title,entries.map(word=>word.id),published]);
  }
}
const audioModule=process.env.HOMEWORK_AUDIO_QA==='1' ? await import('./material-audio-fixture.mjs') : null;
const handleAudio=audioModule && await audioModule.createAudioFixture(db,origin);
// Other application modules construct a client during import. Keep their base URL local too.
process.env.VITE_SUPABASE_URL = origin;
process.env.VITE_SUPABASE_ANON_KEY = 'isolated-homework-fixture';
process.env.VITE_LEARNING_SENSORS = 'false';
const {a,c}=fixtureIds;
const studioQA=process.env.HOMEWORK_STUDIO_QA==='1';
const classes=[{id:c,name:studioQA?'오후 리딩반':'테스트 반',academy_id:a}];
if(studioQA){
  await db.query('update classes set name=$2 where id=$1',[c,classes[0].name]);
  const empty={id:crypto.randomUUID(),name:'오전 리딩반',academy_id:a};
  await db.query('insert into classes(id,academy_id,name) values ($1,$2,$3)',[empty.id,a,empty.name]);
  classes.push(empty);
}
const listVersion = new Date().toISOString();
const studioWords=studioQA ? [...wordCards,{id:'w10',word:'roof',meaning:'지붕'},{id:'w11',word:'horn',meaning:'경적'}] : wordCards;
const lists=[['word',studioWords],['sentence',sentenceCards]].map(([kind,cards])=>({
  id:crypto.randomUUID(),academy_id:a,class_id:c,name:'Family Road Trip',kind,
  items:cards.map(card=>({id:card.id,word:card.word,meaning:card.meaning,image_url:card.imageUrl,category:null})),
  created_at:listVersion,updated_at:listVersion,created_by:fixtureIds.owner,
}));
if(process.env.HOMEWORK_PACED_QA==='1') lists.push({...lists[0],id:crypto.randomUUID(),name:'QA 82',
  items:Array.from({length:82},(_,n)=>({id:'sample-'+n,word:'word'+String.fromCharCode(97+Math.floor(n/26),97+n%26),meaning:'단어 '+(n+1),image_url:'',category:null}))});
if (process.env.HOMEWORK_GUARDIAN_QA==='1') lists.push({...lists[0],class_id:null,id:crypto.randomUUID(),name:'Animals & Fruit',
  items:['apple','bear','cat'].map((word,i)=>({id:word,word,meaning:['사과','곰','고양이'][i],image_url:'',category:null}))});
if (process.env.HOMEWORK_GUARDIAN_QA==='1') lists.push({...lists[1],class_id:null,id:crypto.randomUUID(),name:'Shared sentences'});
if (audioModule) lists.push({...lists[0],id:crypto.randomUUID(), name:'녹음 검수 · road', items:lists[0].items.slice(0,1)});
if (process.env.HOMEWORK_PICKER_QA==='1' || studioQA) {
  const card=sentenceCards[0];
  const block={schemaVersion:1,type:'study',completion:'confirm',method:'material:listen',groupKey:'qa-picker',
    materialName:lists[1].name,text:card.word,translation:card.meaning,imageUrl:'',audioUrl:'',videoUrl:'',
    start:0,end:30,question:'',stages:['model'],hiddenWords:[],repeats:1};
  const draft={id:crypto.randomUUID(),revision:0,template:false,title:'활동 추가 검수 · Family Road Trip',
    items:[{kind:'worksheet',title:'문장 보고 듣기',config:{block},content:{questions:[]}}]};
  if(studioQA) draft.title='지난주 문장 복습';
  const assigned=await db.query('select hw_assign_draft($1,$2,$3,null,$4) as issued',[c,JSON.stringify(draft),[students[0].id],crypto.randomUUID()]);
  if(studioQA) await db.query("update homework_assignments set due_at=now()-interval '1 day' where id=$1",[assigned.rows[0].issued.id]);
}
// Only the catalogue row is adapted. Words, dialogue, roles and timing come
// from the same checked-in episode and chapter teaching data as the application.
const catalogue=JSON.parse(readFileSync(new URL('../../src/data/animationEpisodes.json',import.meta.url),'utf8'));
const caillou=catalogue.find(source=>source.youtubeId==='DhKIqYVB_Ws');
const videoClips=[{id:crypto.randomUUID(),youtube_id:caillou.youtubeId,title:caillou.title,series:'Caillou',
  start_sec:caillou.episodes[0].start,end_sec:caillou.episodes[0].end,hidden:false,tags:[],words:[],pack:{},script:''}];
const signatures={
  hw_practiced_words:['p_class','p_students'],
  hw_share_speech_summary:['p_attempt','p_text'], hw_review_speech:['p_attempt','p_item','p_verdict'], hw_save_speech_note:['p_attempt','p_text','p_share'],
  student_practice_words:['p_token'],
  hw_teacher_schedule:['p_class','p_from','p_to'],hw_set_closed:['p_assignment','p_closed'],
  hw_class_overview:['p_class_id'],hw_assignment_summary:['p_assignment_id'],hw_block_results:['p_assignment'],
  hw_publication:['p_assignment'],hw_edit_activities:['p_assignment','p_version','p_title','p_due','p_items','p_item_ids'],
  hw_reissue_publication:['p_source','p_draft','p_students','p_due','p_request'],
  hw_assign_short:['p_class','p_draft','p_students','p_due','p_request'],
  hw_assign_draft:['p_class','p_draft','p_students','p_due','p_request'],
  hw_assign_materials:['p_class','p_students','p_draft','p_due','p_request','p_project'],
  wm_plan_list:['p_class_id'],wm_plan_results:['p_plan'],wm_plan_links:['p_plan'],wm_plan_progress:['p_plan'],wm_plan_cards:['p_plan','p_from','p_to'],
  wm_plan_briefing:['p_plan'],wm_plan_steps:['p_plan'],wm_student_links:['p_token'],
  wm_open:['p_access'],wm_today_state:['p_access'],wm_collection:['p_access'],
  wm_ack:['p_access','p_session','p_q','p_client'],wm_hint:['p_access','p_session','p_q'],
  wm_answer:['p_access','p_session','p_q','p_response','p_client'],
  student_login_by_phone:['p_name','p_phone','p_device'],student_login_for_homework:['p_homework_code','p_name','p_phone','p_device'],
  student_logout:['p_token'],student_home:['p_token'],hw_open_personal:['p_access'],
  student_open_homework_target:['p_token','p_access'],student_open_homework:['p_token','p_code'],
  student_confirm_guardian_speech:['p_token','p_homework','p_name','p_phone','p_version'],
  student_learning_card:['p_student_id','p_days'],
  student_speech_preference:['p_token','p_homework','p_choice'], parent_speech_preference:['p_token','p_choice'],
  hw_choice_review:['p_token','p_item','p_idx','p_step','p_response','p_ms','p_version'],
  hw_redo_activity:['p_token','p_revision','p_parts'],
  hw_submit_watch_day:['p_token','p_day'],hw_watch_state:['p_token'],hw_watch_report:['p_token','p_item_id','p_view','p_duration','p_watched'],
  hw_watch_summary:['p_assignment_id'],student_stamps:['p_token','p_from','p_to'],
  hw_state:['p_token'],hw_finish:['p_token'],hw_daily_roll:['p_token'],hw_progress:['p_token','p_item_id','p_event','p_meta','p_client_id'],
  hw_submit:['p_token','p_item_id','p_q_index','p_response','p_client_id','p_ms'],
};
const testRecognition=speechQA ? "Object.defineProperty(window,'SpeechRecognition',{value:class {start(){this.onresult?.({results:[[{transcript:'road',confidence:.95}]]})} stop(){} abort(){}},configurable:true});" : '';
const client=`${audioModule?.syntheticAudioSetup || ''}${testRecognition}export const supabase={${audioModule?.audioInvoke || ''}
channel(){return {on(){return this},subscribe(){return this},unsubscribe(){}}},removeChannel(){},
from(table){
  const q=new Proxy({}, {get(_,key) {
    if(key==='then')return (resolve,reject)=>{
      const result=Promise.resolve({data:table==='video_clips'?window.__guided.videoClips:[],error:null});
      return result.then(resolve,reject);
    };
    return ()=>q;
  }});
  return q;
},
rpc(name,args){
  const call=signal=>fetch('/test-rpc',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,args}),signal}).then(r=>r.json());
  return {abortSignal:call,then:(ok,fail)=>call().then(ok,fail)};
}
};`;
const server=await createGuidedServer(port,{
  client,academy:a,seed:{students,classes,lists,lessons:[],videoClips,bank:process.env.HOMEWORK_TEST_BANK?JSON.parse(readFileSync(process.env.HOMEWORK_TEST_BANK,'utf8').replace(/^\uFEFF/,'')):bank},
  async handle(req,res){
    if(req.url?.startsWith('/audio/') && handleAudio){await handleAudio(req,res);return;}
    if(req.method!=='POST'||req.headers['content-type']!=='application/json'||req.headers.origin!==origin){res.writeHead(403);res.end();return;}
    try{
      let body='';for await(const chunk of req){body+=chunk;if(body.length>15000000)throw Error('request too large');}
      const {name,args={}}=JSON.parse(body);
      const proc=name==='student_home_with_vocab_schedule'?'student_home':name;
      const keys=Object.hasOwn(signatures,proc)?signatures[proc]:null;
      let data=null;
      if(keys){
        const params=keys.map(k=>typeof args[k]==='object' && args[k]!==null && (!Array.isArray(args[k]) || k==='p_items' || k==='p_parts')?JSON.stringify(args[k]):args[k]??null);
        const binds=keys.map((_,i)=>'$'+(i+1)).join(',');
        data=(await db.query('select '+proc+'('+binds+') as v',params)).rows[0].v;
      }else if(name==='hw_recording_originals'){
        data=(await db.query('select * from public.hw_recording_originals($1)',[args.p_assignment])).rows;
      }else if(name==='learning_homework_summary')data={plans:[],limit:200};
      else if(name==='hw_youtube_history')data=(await db.query('select hw_youtube_history() v')).rows[0].v;
      else if(name==='homework_roster_snapshot')data={ids:[],plan:null};
      else if(name==='academy_homework_usage')data={active_students:0};
      else if(name!=='my_deletion_request' && name!=='hw_send_with_seats')data=[];
      res.end(JSON.stringify({data,error:null}));
    }catch(error){console.error(error.message);res.end(JSON.stringify({data:null,error:{message:error.message}}));}
  },
});
if (process.env.HOMEWORK_STUDENT_QA === '1') {
  const { buildMaterialPlan } = await server.ssrLoadModule('/src/lib/homework/materialPlan.ts');
  const word = { id:'trip-words', kind:'word', name:'길과 버스', cards:wordCards.slice(0,4).map((c,i) => i ? c : {...c,imageUrl:'/word-bank-images/road.webp'}) };
  const sentence = { id:'trip-sentences', kind:'sentence', name:'여행 문장', cards:sentenceCards.slice(0,2) };
  async function assign(title, plans, due = null) {
    const issues=plans.flatMap(plan=>plan.issues);
    if (issues.length) throw Error(issues.join(' / '));
    const draft={title,id:crypto.randomUUID(),revision:0,template:false,items:plans.flatMap(plan=>plan.items)};
    await db.query('select hw_assign_draft($1,$2,$3,$4,$5)',[c,JSON.stringify(draft),[students[0].id],due,crypto.randomUUID()]);
  }
  await db.query('insert into transactions(student_id,delta) values ($1,7)',[students[0].id]);
  await db.query("update academies set features=features || jsonb_build_object('solo',$2::boolean) where id=$1",[a,process.env.STUDENT_SOLO_CLOSED_QA !== '1']);
  const {buildReviewGames}=await server.ssrLoadModule('/src/lib/homework/materialReviewGames.ts');
  const {chapterTeaching}=await server.ssrLoadModule('/src/data/animationChapterTeaching.ts');
  const line=chapterTeaching[caillou.youtubeId+':episode:0'].lines[3];
  const scene={id:'office',name:caillou.title,kind:'scene',cards:[],scene:{
    videoUrl:'https://www.youtube.com/watch?v='+caillou.youtubeId,start:line.start,end:line.end,
    lines:[{s:line.start,e:line.end,en:line.en,ko:line.ko,speaker:line.speaker}],
  }};
  await assign('여행 단어와 문장 · 카이유의 엘리베이터 대사를 듣고 두더지와 함께 복습해요',[
    buildMaterialPlan(word,{activities:['choice'],quantities:{choice:2}},word.cards),
    buildMaterialPlan(sentence,{activities:['order'],quantities:{order:1}},word.cards),
    buildMaterialPlan(scene,{activities:['echo'],quantities:{echo:1}},word.cards),
    buildReviewGames([word],['whack'],false),
  ],new Date(Date.now()+7*86400000).toISOString());
  const sameName={...sentence,name:word.name};
  await assign('자료 구분 연습',[
    buildMaterialPlan(word,{activities:['choice'],quantities:{choice:1}},word.cards),
    buildMaterialPlan(sameName,{activities:['order'],quantities:{order:1}},word.cards)
  ]);
  const quiz=buildMaterialPlan(word,{activities:['choice'],quantities:{choice:2}},word.cards).items[0];
  await assign('이전 마무리 테스트',[{issues:[],items:[{...quiz,title:'마무리 테스트',kind:'quiz',config:{}}]}]);
  await assign('길과 버스 · 녹음 연습',[buildMaterialPlan(word,{activities:['learn','say'],quantities:{learn:2,say:1}},word.cards)]);
  await assign('여행 표현 · 문장 연습',[buildMaterialPlan(sentence,{activities:['listen','repeat','hide','order','write'],quantities:{listen:1,repeat:1,hide:1,order:1,write:1},mask:1,writing:'full'},word.cards)]);
}
if (speechQA) {
  const block={schemaVersion:1,type:'speak',completion:'recording',method:'material:say',materialName:'영어 말하기',text:'road',translation:'길',audioUrl:'',imageUrl:'',videoUrl:'',question:'',stages:['model'],hiddenWords:[],repeats:1,start:0,end:30};
  const draft={title:'성인 테스트 · 말하기 숙제',id:crypto.randomUUID(),revision:0,template:false,items:[{kind:'worksheet',title:'뜻 보고 영어로 말하기',config:{block},content:{questions:[]}}]};
  if(process.env.HOMEWORK_SEQUENCE_QA==='1') {
    const source={kind:'word',id:'trip',name:'Trip',cards:wordCards.slice(0,4)};
    const {buildMaterialPlan}=await server.ssrLoadModule('/src/lib/homework/materialPlan.ts');
    draft.items.unshift(...buildMaterialPlan(source,{activities:['learn','choice'],quantities:{learn:1,choice:2}},source.cards.map(c=>({...c,level:1}))).items);
  }
  if(process.env.HOMEWORK_REVIEW_QA==='1'){
    const {buildMaterialPlan}=await server.ssrLoadModule('/src/lib/homework/materialPlan.ts');
    const source={kind:'word',id:'review-test',name:'Animals & Fruit',cards:['apple','bear','cat'].map((word,i)=>({
      id:word,word,meaning:['사과','곰','고양이'][i],level:1,imageUrl:'/word-bank-lineart/'+word+'.webp'
    }))};
    const plan=buildMaterialPlan(source,{activities:['choice'],quantities:{choice:3},listenCount:2},source.cards);
    const issue=await db.query('select hw_assign_draft($1,$2,$3,null,$4) as issue',[c,JSON.stringify({...draft,id:crypto.randomUUID(),title:'사과와 동물 복습',items:plan.items}),[students[0].id],crypto.randomUUID()]);
    console.log('Review QA homework URL: '+origin+'/hw/'+issue.rows[0].issue.code);
  }
  const {rows}=await db.query('select hw_assign_draft($1,$2,$3,null,$4) as issue',[c,JSON.stringify(draft),[students[0].id],crypto.randomUUID()]);
  console.log('Speech QA homework URL: '+origin+'/hw/'+rows[0].issue.code);
}
// Local test data only. Exercise the actual submit, progress and reporting RPCs.
if (process.env.HOMEWORK_RESULTS_QA==='1' && handleAudio && speechQA) {
  const {Readable}=await import('node:stream');
  const {resolve}=await import('node:path');
  const {File}=await import('node:buffer');
  const {buildMaterialPlan}=await server.ssrLoadModule('/src/lib/homework/materialPlan.ts');
  const dense=process.env.HOMEWORK_DENSE_QA==='1';
  const cards=dense?Array.from({length:24},(_,i)=>({...wordCards[i%wordCards.length],id:'qa'+i,word:i===23?'A long test sentence with enough words to wrap naturally in the results table.':wordCards[i%wordCards.length].word})):wordCards;
  const words=buildMaterialPlan({kind:'word',id:'trip',name:'Road trip',cards},{activities:['learn','choice','say'],autoReview:false,quantities:{learn:2,choice:3,say:dense?24:1}},wordCards);
  const sentences=buildMaterialPlan({kind:'sentence',id:'travel',name:'Road trip',cards:sentenceCards},{activities:['repeat','hide'],quantities:{repeat:1,hide:1},mask:1},wordCards);
  const draft={id:crypto.randomUUID(),title:'Family Road Trip',revision:0,template:false,items:[...words.items,...sentences.items]};
  const scalar=async (sql,args)=>(await db.query('select '+sql+' as v',args)).rows[0].v;
  const issued=await scalar('hw_assign_draft($1,$2,$3,null,$4)',[c,JSON.stringify(draft),students.slice(0,3).map(s=>s.id),crypto.randomUUID()]);
  for(let n=0;n<2;n++){
    const student=await scalar('student_login_by_phone($1,$2,$3)',[students[n].name,'0100000000'+n,'result-qa']);
    const {token}=await scalar('student_open_homework($1,$2)',[student.token,issued.code]);
    const state=await scalar('hw_state($1)',[token]);
    for(const [index,{id}] of state.items.entries()){
      const {config:{block},content}=draft.items[index];
      let meta={confirmed:true,meaningSeen:true,listenCount:2};
      if(block.type==='recall'){
        for(const [q,item] of content.questions.entries()) {
          const answer=!n&&!q?(item.correct+1)%item.choices.length:item.correct;
          await scalar('hw_submit($1,$2,$3,$4,$5,2500)',[token,id,q,String(answer),crypto.randomUUID()]);
        }
        meta={};
      }else if(block.type==='speak'){
        const bytes=readFileSync(resolve(process.env.HOMEWORK_AUDIO_TOOLS,'synthetic-recording.webm'));
        const body=new FormData();body.set('token',token);body.set('item',id);body.set('duration','1.1');body.set('audio',new File([bytes],'capture',{type:'audio/webm'}));
        const request=new Request(origin+'/audio/edge',{method:'POST',body,headers:{origin}});
        const req=Object.assign(Readable.fromWeb(request.body),{url:'/audio/edge',method:'POST',headers:Object.fromEntries(request.headers)});
        let path;
        await handleAudio(req,{writeHead(){},end(b){path=JSON.parse(b).path;}});
        if(!path)throw Error('Missing audio');
        const heard=n?block.text+' '+block.text:block.method==='material:hide'?'':block.method==='material:repeat'?'We need a bus.':block.text;
        meta={recording:path,duration:1.1,meaningSeen:true,submission:crypto.randomUUID(),speech:{state:heard?'result':'silent',heard,confidence:0.98,tries:n+1,misses:0}};
      }
      await scalar("hw_progress($1,$2,'item_complete',$3,$4)",[token,id,JSON.stringify(meta),crypto.randomUUID()]);
    }
    await scalar('hw_finish($1)',[token]);
  }
  const results=await scalar('hw_block_results($1)',[issued.id]);
  const wrong=results.find(row=>row.mistakes)?.mistakes?.[0];
  if(!wrong?.answer || !wrong?.response || wrong.answer===wrong.response) throw Error('Wrong answer mismatch');
  console.log('Result fixture:',wrong,results.slice(0,6).map(r=>[r.title,r.finished,r.method,r.group_key]));
}
if(process.env.HOMEWORK_STAMP_QA==='1') {
  const {installWatchDays}=await import('./watch-day-fixture.mjs');
  await db.exec('reset role');
  await installWatchDays(db);
}
if(process.env.HOMEWORK_WATCH_DAY_QA==='1') {
  const {installWatchDays,issueWatch,credit}=await import('./watch-day-fixture.mjs');
  const {buildMaterialPlan}=await server.ssrLoadModule('/src/lib/homework/materialPlan.ts');
  await db.exec('reset role');
  await installWatchDays(db);
  const val=async(sql,args)=>(await db.query('select '+sql+' as v',args)).rows[0].v;
  const session=await val("student_login_by_phone($1,'01000000000','watch')",[students[0].name]);
  for(const goal of [4,1]){
    await db.exec(`reset role;set test.academy='${a}';set "test.user"='${fixtureIds.owner}'`);
    const hw=await issueWatch(db,buildMaterialPlan,students[0].id,c,[goal],1,[],'반복 영상 '+goal+'회');
    const {token}=await val('student_open_homework($1,$2)',[session.token,hw.code]);
    const {items}=await val('hw_state($1)',[token]);
    await credit(db,token,items[0].id);
  }
  await db.exec('reset role');
}
if(process.env.HOMEWORK_SCHEDULE_QA==='1') {
  const {scheduleFixture}=await import('./teacher-schedule-fixture.mjs');
  await scheduleFixture(db,server,students);
  if(process.env.HOMEWORK_ISSUE_QA==='1') await (await import('./check-issue-days.mjs')).checkIssueDays(db,server,students);
}
if(process.env.HOMEWORK_FIXED_TEST==='1'){
  await (await import('./check-fixed-words.mjs')).checkWordSchedule(db,server,students);
  await server.close();await db.close();process.exit(0);
}
await server.listen();
console.log('Local homework QA at '+origin+'/homework'+(handleAudio?' (synthetic microphone)':''));
if(process.env.HOMEWORK_ISSUE_BROWSER==='1'){
  try { await import('./check-issue-browser.mjs'); } finally { await server.close();await db.close(); }
}
