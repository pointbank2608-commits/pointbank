// Exercise one assignment across the four mobile activities, without a browser or production data.
// The video watch event and microphone clip are synthetic; grading, recording handler and RPCs are real.
import assert from 'node:assert/strict';
import { File } from 'node:buffer';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { Readable } from 'node:stream';
import { createServer } from 'vite';
import { app, fixtureIds } from './block-fixture.mjs';
import { materialDatabase, sentenceCards, wordCards } from './material-fixture.mjs';
import { createAudioFixture } from './material-audio-fixture.mjs';

const origin = 'http://localhost:5498';
const vite = await createServer({
  root: app, configFile: false, appType: 'custom', logLevel: 'error',
  server: { middlewareMode: true, ws: false, watch: null, hmr: false },
  optimizeDeps: { noDiscovery: true },
  plugins: [{name:'no-network', enforce:'pre', load(id) {
    if (id.replaceAll('\\','/').endsWith('/src/lib/supabase.ts')) return 'export const supabase={}';
  }}],
});
const { db, students } = await materialDatabase();
const rpc = async (sql, args) => (await db.query('select ' + sql + ' as result', args)).rows[0].result;
try {
  const handleAudio = await createAudioFixture(db, origin);
  async function audioRequest(url, method, body, headers = {}) {
    const request = new Request(origin + url, {method, body, headers:{origin, ...headers}});
    const stream = request.body ? Readable.fromWeb(request.body) : Readable.from([]);
    Object.assign(stream, {url, method, headers:Object.fromEntries(request.headers)});
    let status, data;
    await handleAudio(stream, {writeHead(code) { status = code; }, end(result) { data = result; }});
    assert.equal(status, 200, data?.toString());
    return data;
  }
  const { buildMaterialPlan } = await vite.ssrLoadModule('/src/lib/homework/materialPlan.ts');
  const { buildReviewGames } = await vite.ssrLoadModule('/src/lib/homework/materialReviewGames.ts');
  const { activityGroups, nextActivityCard } = await vite.ssrLoadModule('/src/lib/homework/activityGroups.ts');
  const { chapterTeaching } = await vite.ssrLoadModule('/src/data/animationChapterTeaching.ts');
  const words = {id:'trip-words', name:'여행 단어', kind:'word', cards:wordCards.slice(0,4)};
  const sentences = {id:'trip-sentences', name:'여행 문장', kind:'sentence', cards:sentenceCards.slice(0,3)};
  const videoId = 'DhKIqYVB_Ws';
  const line = chapterTeaching[videoId + ':episode:0'].lines.find(row => row.en.includes('you press'));
  assert.ok(line, 'episode transcript must contain the elevator dialogue');
  const clip = {id:'office', name:'아빠와 함께 출근해요', kind:'scene', cards:[], scene:{
    videoUrl:'https://www.youtube.com/watch?v=' + videoId, start:line.start, end:line.end,
    lines:[{s:line.start,e:line.end,en:line.en,ko:line.ko,speaker:line.speaker}],
  }};
  const plans = [
    buildMaterialPlan(words, {activities:['choice'],quantities:{choice:2}}, words.cards),
    buildMaterialPlan(sentences, {activities:['order'],quantities:{order:3}}, words.cards),
    buildMaterialPlan(clip, {activities:['echo'],quantities:{echo:1}}, words.cards),
    buildReviewGames([words], ['whack'], false),
  ];
  assert.deepEqual(plans.flatMap(plan => plan.issues), []);
  const draft = {id:crypto.randomUUID(), revision:0, template:false, title:'모바일 통합 숙제 검수', items:plans.flatMap(plan => plan.items)};
  const issued = await rpc('hw_assign_draft($1,$2,$3,null,$4)', [fixtureIds.c,JSON.stringify(draft),[students[0].id],crypto.randomUUID()]);
  const login = await rpc('student_login_by_phone($1,$2,$3)', [students[0].name,'01000000000','mobile-flow']);
  const home = () => rpc('student_home($1)', [login.token]);
  const assigned = (await home()).homework.find(hw => hw.title === draft.title);
  assert.ok(assigned && !assigned.done && !assigned.started);
  const { token } = await rpc('student_open_homework_target($1,$2)', [login.token, assigned.access]);
  const state = () => rpc('hw_state($1)', [token]);
  const { items } = await state();
  const groups = activityGroups(items);
  assert.deepEqual(groups.map(group => group.count), [2,3,1,4]);
  assert.ok(items[0].content.questions.every(q => q.style === 'meaning' && q.speak && q.choices.length === 4));
  assert.ok(items[1].content.questions.every(q => q.style === 'sentence' && q.prompt && q.tokens.length));
  const game=items[3].config.reviewPlay;
  assert.equal(game.game,'whack');
  assert.equal(game.rounds.length,4);
  assert.ok(game.rounds.every(q => q.speak && q.choices.length === 4));
  assert.equal(items[3].content.questions.length,0); // Practice rounds are not scored quiz questions.
  const done = new Set();
  let recordingPath;
  const bytes = await readFile(resolve(process.env.HOMEWORK_AUDIO_TOOLS || resolve(app,'node_modules/homework-test-tools'),
    process.env.HOMEWORK_AUDIO_FIXTURE || 'synthetic-recording.webm'));
  for (const [index,item] of items.entries()) {
    let meta = {};
    if (index === 2) {
      assert.equal(item.config.block.text, line.en);
      const data = new FormData();
      data.set('token',token); data.set('item',item.id); data.set('duration','1.1');
      data.set('audio',new File([bytes],'synthetic.webm',{type:'audio/webm'}));
      const uploaded = JSON.parse(await audioRequest('/audio/edge','POST',data));
      recordingPath = uploaded.path;
      assert.ok(recordingPath);
      meta = {watched:true, recording:recordingPath, duration:1.1, recordingCheck:'unavailable'};
    } else if (index===3) {
      meta={confirmed:true,response:'게임 점수 4점'};
    } else {
      for (const [qi,q] of draft.items[index].content.questions.entries()) {
        assert.equal(item.content.questions[qi].id,q.id);
        const response = q.qtype === 'order' ? JSON.stringify(q.correct) : String(q.correct);
        const result = await rpc('hw_submit($1,$2,$3,$4,$5,1200)',[token,item.id,qi,response,crypto.randomUUID()]);
        assert.equal(result.correct,true);
        if (index === 0 && qi === 0) {
          const reopened = await rpc('student_open_homework_target($1,$2)', [login.token,assigned.access]);
          assert.equal(reopened.token,token);
          assert.equal((await state()).answers.length,1);
        }
      }
    }
    await rpc("hw_progress($1,$2,'item_complete',$3,$4)",[token,item.id,JSON.stringify(meta),crypto.randomUUID()]);
    done.add(item.id);
    const next = nextActivityCard(items,groups,done,index);
    assert.deepEqual(next, index < items.length - 1 ? {index:index+1,transition:true} : null);
  }
  assert.deepEqual(await rpc('hw_finish($1)',[token]),{score:5,total:5});
  const finished = await state();
  const archived = (await home()).homework.find(hw => hw.access === assigned.access);
  assert.ok(finished.finished && archived.done && archived.finished_at === finished.finished_at);
  const results = await rpc('hw_block_results($1)',[issued.id]);
  assert.equal(results.find(row=>row.item_id===items[2].id).meta.recording,recordingPath);
  const jsonHeaders = {'content-type':'application/json'};
  for (const [body,headers] of [
    [{token,item:items[2].id},jsonHeaders],
    [{path:recordingPath},{...jsonHeaders,authorization:'Bearer fixture-staff'}],
  ]) {
    const signed = JSON.parse(await audioRequest('/audio/edge','POST',JSON.stringify(body),headers));
    const filePath = new URL(signed.url).pathname.slice('/test-rpc'.length);
    assert.deepEqual(await audioRequest(filePath,'GET'),bytes);
  }
  console.log('PASS one mobile homework: dispatch, reopen after one answer, choice 2 → order 3 → echo 1 (synthetic WebM) → whack 4 practice rounds, 5/5 graded, completion date and full student/teacher recording bytes.');
} finally {
  await db.close();
  await vite.close();
}
