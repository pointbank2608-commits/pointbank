import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {chromium} from '../../node_modules/homework-test-tools/node_modules/@playwright/test/index.mjs';
import {createLessonUxServer} from './ux-server.mjs';
const out=resolve('output/lesson-ux');mkdirSync(out,{recursive:true});
const before=process.argv.includes('--before'),port=before?5417:5416;
const server=await createLessonUxServer(port,before);let browser,page;const checks=[],errors=[];
const pass=s=>{checks.push(s);console.log('PASS',s);};
async function verifyWordFishingRefresh(){
  await page.setViewportSize({width:1080,height:1050});
  await page.goto(`http://127.0.0.1:${port}/games/wordfishing`);
  const fish=page.locator('.ad-wordfishing .ad-fish').first();
  for(let visit=0;visit<3;visit++){
    if(visit)await page.reload();
    await fish.waitFor();
    assert.equal(await fish.isEnabled(),true);
    assert.equal(await page.locator('[data-play-mode]').getAttribute('data-play-mode'),'play');
    assert.equal(await page.locator('[data-game-ready-overlay]').count(),0);
    assert.equal(await page.locator('.ad-wordfishing .ad-buddy').count(),0);
  }
  pass('Word Fishing opens an interactive sample on the first visit and two reloads in the same session');
}
async function verifyGameControls(){
  await page.goto(`http://127.0.0.1:${port}/games/labeleddiagram`);
  await page.getByRole('button',{name:'게임설정',exact:true}).click();
  const settings = page.getByRole('dialog');
  await settings.getByRole('button',{name:'기존 그림에서 고르기',exact:true}).click();
  await settings.getByRole('button',{name:'apple 그림 사용',exact:true}).click();
  const photo = settings.locator('.ld-photo img');
  await photo.click();
  await settings.getByPlaceholder('이 핀의 정답 이름을 입력하세요').fill('apple');
  await settings.getByPlaceholder('이 핀의 정답 이름을 입력하세요').press('Enter');
  await settings.getByRole('button',{name:'적용',exact:true}).click();
  await settings.waitFor({state:'hidden'});
  await page.locator('[data-play-mode="play"] [data-game-fit]:not([inert])').first().waitFor();
  assert.equal(await page.locator('[data-game-ready-overlay]').count(),0);
  await page.locator('[data-skin-object="word-chip"]').getByText('apple',{exact:true}).click();
  await page.locator('[data-skin-object="pin"]').click();
  await page.getByRole('button',{name:'다시 플레이',exact:true}).click();
  await page.locator('[data-skin-object="word-chip"]').getByText('apple',{exact:true}).waitFor();
  await page.getByRole('button',{name:'다시하기',exact:true}).click();
  const restart = page.getByRole('dialog',{name:'처음부터 다시 시작할까요?'});
  await restart.getByRole('button',{name:'다시하기',exact:true}).click();
  await restart.waitFor({state:'hidden'});
  pass('Labeled diagram uses a library image and a teacher-entered pin; result replay and in-play restart remain distinct');
  await page.getByRole('button',{name:'게임설정',exact:true}).click();
  await settings.locator('input[type=file]').setInputFiles('app/public/phonics-images/ant.webp');
  await settings.locator('.ld-photo img[src="/phonics-images/ant.webp"]').waitFor();
  assert.equal(await page.evaluate(()=>window.__lessonQA.calls.filter(call=>call.name==='updateGameTemplate'&&call.args[0].startsWith('activity-draft:')).length),0);
  pass('Uploaded images enter the activity draft without a server update for the draft ID');
  await page.goto(`http://127.0.0.1:${port}/games/feedmonster`);
  await page.locator('[data-frame-restart]').getByText('다시하기',{exact:true}).waitFor();
  pass('The common overlay says Game Start before play and the toolbar says Restart during play');
}
try{
 await server.listen();browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});page=await browser.newPage({viewport:{width:1440,height:1000}});page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.addInitScript(()=>localStorage.setItem('classbank.selectedClassId','a'));
 if(process.argv.includes('--vocab-recommendations')){
  await page.goto(`http://127.0.0.1:${port}/curriculum`);
  for (const duration of [20,40,50,10]) {
    await page.getByRole('button',{name:/추천 구성으로 만들기/}).click();
    const modal=page.getByRole('dialog');
    await modal.getByRole('button',{name:'내 단어장',exact:true}).click();
    await modal.locator('select').first().selectOption('words-a');
    if(duration===10) await modal.getByRole('button',{name:'10분 복습',exact:true}).click();
    else {
      await modal.getByRole('button',{name:new RegExp('^'+duration+'\\s*분$')}).click();
      await modal.getByText(/새 단어와 복습 단어 고르기/).click();
      await modal.getByLabel('ant',{exact:true}).selectOption('review');
      await modal.getByLabel('axe',{exact:true}).selectOption('skip');
    }
    await modal.getByText('마무리 확인',{exact:true}).waitFor();
    await modal.getByRole('button',{name:'저장해 두기',exact:true}).click();
    await modal.waitFor({state:'hidden'});
    const stored=await page.evaluate(()=>window.__lessonQA.lessons.at(-1));
    const actual=stored.playlist.slice(1).map(slide=>slide.recall ?? slide.gameType ?? slide.kind);
    assert.deepEqual(actual,({
      20:['wordshow','word','check'],
      40:['word','wordshow','matchup','word','sentence','lightning','check'],
      50:['word','wordshow','matchup','word','sentence','lightning','check'],
      10:['study','matchup','check'],
    })[duration]);
    if(duration!==10){
      const intro=stored.playlist.find(slide=>slide.kind==='wordshow'&&!slide.recall);
      assert.deepEqual(intro.words.map(word=>word.word),['apple','bag','bat','bus','cap','cat','cup']);
      if(duration!==20)assert.deepEqual(stored.playlist[1].words.map(word=>word.word),['ant']);
    }
    pass(`Recommended vocabulary lesson: ${duration} minutes, selected words and saved slide order`);
  }
 }
 else if(process.argv.includes('--wordfishing-refresh')) {await verifyWordFishingRefresh();}
 else if(process.argv.includes('--game-controls')) {await verifyGameControls();} else {
 const go=()=>page.goto(`http://127.0.0.1:${port}/curriculum`);await go();
 await page.getByRole('heading',{name:'기존 리딩 수업',exact:true}).waitFor({state:'attached'});
 await page.screenshot({path:out+(before?'/before-home.png':'/after-home-desktop.png'),fullPage:true});
 if(before){
  await page.getByRole('button',{name:'추천 구성으로 만들기',exact:false}).click();
  const modal=page.getByRole('dialog');await modal.getByRole('button',{name:'다른 반',exact:true}).click();
  console.log('BEFORE',await modal.innerText());
  await modal.getByRole('button',{name:'내 단어장',exact:true}).click();
  assert.equal(await modal.locator('option').filter({hasText:'다른 반 단어장 C'}).count(),0);
  pass('Reproduced: popup class C cannot see C collection when parent class A supplied lists');
  await page.screenshot({path:out+'/before-wordlist-scope.png',fullPage:true});
  await modal.getByRole('button',{name:'닫기',exact:true}).click();
  await page.getByRole('button',{name:'직접 구성하기',exact:false}).click();
  await page.screenshot({path:out+'/before-editor.png',fullPage:true});
 }else{
  const cls=page.getByRole('button',{name:'3:30 리딩',exact:true});
  assert.ok((await cls.boundingBox()).y<(await page.getByRole('button',{name:'추천 구성으로 만들기',exact:false}).boundingBox()).y);
  await page.getByRole('heading',{name:'새 수업 만들기',exact:true}).waitFor({state:'attached'});
  assert.equal(await page.getByRole('heading',{name:'모든 반 공용 수업',exact:true}).count(),1);
  pass('Class tabs precede creation actions; existing and shared lesson cards remain');
  await page.getByRole('button',{name:'추천 구성으로 만들기',exact:false}).click();
  const modal=page.getByRole('dialog');
  await modal.getByRole('button',{name:'내 단어장',exact:true}).click();
  const options=()=>modal.locator('select').first();
  await options().locator('option[value="words-a"]').waitFor({state:'attached'});
  assert.equal(await options().locator('option[value="shared"]').count(),1);
  await modal.getByRole('button',{name:'다른 반',exact:true}).click();await options().locator('option[value="words-c"]').waitFor({state:'attached'});
  assert.equal(await options().locator('option[value="words-a"]').count(),0);
  await page.evaluate(()=>{window.__lessonQA.delays={a:700,c:40};});
  await modal.getByRole('button',{name:'3:30 리딩',exact:true}).click();await modal.getByRole('button',{name:'다른 반',exact:true}).click();
  await options().locator('option[value="words-c"]').waitFor({state:'attached'});await page.waitForTimeout(800);
  assert.equal(await options().locator('option[value="words-a"]').count(),0);
  pass('Popup fetches its own class plus shared words; delayed old-class response cannot replace the current class');
  await page.evaluate(()=>{window.__lessonQA.lists=window.__lessonQA.lists.filter(x=>x.id!=='shared');window.__lessonQA.delays={a:350};window.__saveLessonQA();});
  await modal.getByRole('button',{name:'단어장 없는 반',exact:true}).click();await modal.getByText('이 반에서 쓸 수 있는 단어장이 아직 없어요.',{exact:false}).waitFor({state:'attached'});
  await modal.getByRole('button',{name:'3:30 리딩',exact:true}).click();await modal.getByRole('status').filter({hasText:'단어장을 불러오는 중'}).waitFor({state:'attached'});
  assert.equal(await modal.getByText('이 반에서 쓸 수 있는 단어장이 아직 없어요.',{exact:false}).count(),0);
  await options().locator('option[value="words-a"]').waitFor({state:'attached'});
  await page.evaluate(()=>{window.__lessonQA.fail=true;});await modal.getByRole('button',{name:'다른 반',exact:true}).click();await modal.getByRole('alert').waitFor({state:'attached'});
  assert.equal(await modal.getByText('이 반에서 쓸 수 있는 단어장이 아직 없어요.',{exact:false}).count(),0);
  await page.evaluate(()=>{window.__lessonQA.fail=false;});await modal.getByRole('button',{name:'다시 시도',exact:true}).click();await options().locator('option[value="words-c"]').waitFor({state:'attached'});
  await modal.getByRole('button',{name:'3:30 리딩',exact:true}).click();await options().locator('option[value="words-a"]').waitFor({state:'attached'});await options().selectOption('words-a');
  await page.screenshot({path:out+'/after-wordlist-popup.png',fullPage:true});
  await modal.getByRole('button',{name:'저장해 두기',exact:true}).click();await modal.waitFor({state:'hidden'});
  let made=await page.evaluate(()=>window.__lessonQA.lessons.at(-1));assert.equal(made.class_id,'a');assert.equal(made.word_list_id,'words-a');
  assert.ok((await page.evaluate(()=>window.__lessonQA.templates)).some(x=>JSON.stringify(x).includes('apple')));
  pass('Loading, failure with retry, true empty states differ; selected collection content reaches generated lesson and games in selected class');
  await page.getByRole('button',{name:'추천 구성으로 만들기',exact:false}).click();await modal.getByRole('button',{name:'내 단어장',exact:true}).click();await options().locator('option[value="words-a"]').waitFor({state:'attached'});await modal.getByRole('button',{name:'닫기',exact:true}).click();
  await page.reload();await page.getByRole('button',{name:'추천 구성으로 만들기',exact:false}).click();await modal.getByRole('button',{name:'내 단어장',exact:true}).click();await options().locator('option[value="words-a"]').waitFor({state:'attached'});await modal.getByRole('button',{name:'닫기',exact:true}).click();
  pass('Collections reload correctly on modal re-entry and page refresh');
  await page.evaluate(()=>{window.__lessonQA.delays={a:650,b:20};});
  await page.getByRole('button',{name:'단어장 없는 반',exact:true}).click();await page.getByRole('button',{name:'3:30 리딩',exact:true}).click();await page.getByRole('button',{name:'단어장 없는 반',exact:true}).click();await page.waitForTimeout(800);
  assert.equal(await page.getByRole('heading',{name:'기존 리딩 수업',exact:true}).count(),0);assert.equal(await page.getByRole('heading',{name:'다른 반 수업',exact:true}).count(),1);assert.equal(await page.getByRole('heading',{name:'모든 반 공용 수업',exact:true}).count(),1);
  await page.getByRole('button',{name:'직접 구성하기',exact:false}).click();
  const form=()=>page.locator('[data-lesson-edit-form]');
  await form().getByText('저장 대상 반: 단어장 없는 반',{exact:true}).waitFor({state:'attached'});
  assert.equal(await form().getByRole('button',{name:'펼치기',exact:false}).getAttribute('aria-expanded'),'false');
  await form().getByRole('button',{name:'펼치기',exact:false}).click();assert.equal(await form().getByRole('button',{name:'접기',exact:false}).getAttribute('aria-expanded'),'true');await form().getByRole('button',{name:'접기',exact:false}).click();
  pass('Parent late responses cannot replace current class; direct creation captures class and recommendation starts collapsed but remains available');
  await form().getByRole('button',{name:'활동 추가',exact:false}).click();
  await page.locator('.lesson-activity-picker').locator('nav').getByRole('button',{name:'게임·퀴즈',exact:false}).click();
  await page.locator('[data-activity-id="game.wheel"]').click();
  assert.equal(await form().locator('[data-slide-id]').count(),1);
  await form().locator('[data-slide-id] button[title]').last().click();
  assert.equal(await form().locator('[data-slide-id]').count(),0);
  pass('Game with missing content adds immediately and can be removed with ×');
  await form().locator('input[type="text"]').first().fill('반 저장 검증');await form().getByRole('button',{name:'활동 추가',exact:false}).click();await page.locator('.lesson-activity-picker').locator('nav').getByRole('button',{name:'단어·문장 학습',exact:false}).click();await page.locator('[data-activity-id="learn.stem"]').click();await form().getByRole('button',{name:'저장',exact:true}).click();await form().waitFor({state:'hidden'});assert.equal(await page.evaluate(()=>window.__lessonQA.lessons.find(x=>x.name==='반 저장 검증').class_id),'b');
  await page.evaluate(()=>{localStorage.removeItem('classbank.lessonActivities.v1.academy.teacher');});
  await page.getByRole('button',{name:'3:30 리딩',exact:true}).click();await page.waitForTimeout(700);await page.getByRole('button',{name:'직접 구성하기',exact:false}).click();
  await form().locator('input[type="text"]').first().fill('UX 검증 수업');await form().locator('select').first().selectOption('words-a');
  const openPicker=async()=>{await form().getByRole('button',{name:'활동 추가',exact:false}).click();await page.locator('.lesson-activity-picker').waitFor({state:'attached'});};
  const picker=()=>page.locator('.lesson-activity-picker');
  const choose=async id=>{await picker().locator(`[data-activity-id="${id}"]`).click();await picker().waitFor({state:'hidden'});};
  await openPicker();await picker().getByRole('heading',{name:'기본 활동',exact:true}).waitFor({state:'attached'});
  assert.equal(await page.evaluate(()=>document.body.style.overflow),'hidden');
  const expected=await page.evaluate(async()=>{const m=await import('/src/lib/lessonActivities.ts');return m.GROUP_ACTIVITIES.map(x=>x.id).sort();});
  writeFileSync(out+'/activity-map.json',JSON.stringify(await page.evaluate(async()=>{const m=await import('/src/lib/lessonActivities.ts');return m.GROUP_ACTIVITIES.map(x=>({id:x.id,category:m.activityCategory(x),name:x.name??x.nameKey,slide:x.slide??null,helper:x.category==='helper'}));}),null,2));
  const found=[];for(const name of ['단어·문장 학습','게임·퀴즈','영상·이미지·웹','워크시트','직접 만들기']){await picker().locator('nav').getByRole('button',{name,exact:false}).click();found.push(...await picker().locator('[data-activity-id]').evaluateAll(rows=>rows.map(x=>x.dataset.activityId)));}
  assert.deepEqual([...new Set(found)].filter(id=>!id.startsWith('worksheet.')).sort(),expected);
  await picker().getByRole('textbox').fill('캔바');assert.equal(await picker().locator('[data-activity-id="media.web"]').count(),1);
  await picker().getByRole('textbox').fill('유튜브');assert.equal(await picker().locator('[data-activity-id="media.video"]').count(),1);
  await picker().getByRole('textbox').fill('쉐도잉');assert.equal(await picker().locator('[data-activity-id="learn.shadow"]').count(),1);
  await picker().getByRole('textbox').fill('');await picker().locator('nav').getByRole('button',{name:'직접 만들기',exact:false}).click();assert.equal(await picker().locator('[data-activity-id="helper.timer"]').isDisabled(),true);assert.equal(await picker().locator('[data-activity-id="helper.annotation"]').isDisabled(),true);
  pass(`All ${expected.length} existing group activities remain categorized and globally searchable, including original-name aliases and contextual tools`);
  await picker().locator('nav').getByRole('button',{name:'게임·퀴즈',exact:false}).click();await page.screenshot({path:out+'/after-picker-games-desktop.png'});
  await page.keyboard.press('Escape');await picker().waitFor({state:'hidden'});assert.equal(await form().locator('[data-slide-id]').count(),0);assert.ok(await form().getByRole('button',{name:'활동 추가',exact:false}).evaluate(e=>e===document.activeElement));
  const category = name => picker().locator('nav').getByRole('button',{name,exact:false}).click();
  const thumbs = () => form().locator('[data-slide-id]');
  const detail = () => form().locator('[data-lesson-slide-detail]');
  await openPicker();
  await category('단어·문장 학습');
  const intro = picker().locator('.activity-card').filter({has:page.locator('[data-activity-id="learn.wordShow"]')});
  assert.match(await intro.innerText(),/apple/);
  assert.ok(await intro.locator('img[src="/phonics-images/apple.webp"]').count());
  assert.match(await picker().locator('.activity-source').innerText(),/파닉스 A·B·C/);
  await intro.locator('.activity-preview-button').click();
  await picker().locator('.activity-expanded').waitFor();
  assert.equal(await thumbs().count(),0);
  await picker().getByRole('button',{name:'활동 목록으로',exact:false}).click();
  await choose('learn.wordShow');
  assert.equal(await thumbs().count(),1);
  await openPicker();await category('단어·문장 학습');await choose('learn.study');
  assert.equal(await thumbs().count(),2);
  assert.match(await detail().innerText(),/apple/);
  await thumbs().last().locator('button[title]').last().click();
  assert.equal(await thumbs().count(),1);
  await thumbs().last().locator('button[title]').last().click();
  assert.equal(await thumbs().count(),0);
  pass('ABC nine-word source is visible, large preview does not add, word introduction and study add with one click, × removes');
  await openPicker();await category('영상·이미지·웹');await choose('media.video');
  assert.equal(await thumbs().count(),1);
  await detail().getByLabel('영상 제목').fill('ABC 영상');
  await detail().getByLabel('유튜브 주소').fill('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  assert.equal(await detail().locator('img[src*="dQw4w9WgXcQ"]').count(),1);
  await openPicker();await category('워크시트');await choose('print.phonicsstage1');
  await detail().getByLabel('워크북 유닛').locator('option').nth(2).waitFor({state:'attached'});
  const unitId = await detail().getByLabel('워크북 유닛').locator('option').nth(2).getAttribute('value');
  await detail().getByLabel('워크북 유닛').selectOption(unitId);
  await detail().getByRole('button',{name:'다음 쪽',exact:true}).click();
  assert.match(await detail().locator('.lesson-paper-preview').innerText(),/2 \/ 2/);
  await openPicker();await category('워크시트');
  const tracing=picker().locator('.activity-card').filter({has:page.locator('[data-activity-id="worksheet.tracing"]')});
  assert.match(await tracing.innerText(),/apple/);
  await tracing.locator('.activity-preview-button').click();
  await picker().locator('.activity-expanded').getByRole('button',{name:'다음 쪽',exact:true}).click();
  assert.equal(await thumbs().count(),2);
  await picker().getByRole('button',{name:'활동 목록으로',exact:false}).click();
  for (const id of ['flashcards', 'memorycards', 'bingo']) {
    const card = picker().locator('.activity-card').filter({has:page.locator(`[data-activity-id="print.${id}"]`)});
    assert.ok(await card.locator('.lesson-paper-preview').count(), id);
  }
  await picker().getByRole('button',{name:'닫기',exact:true}).click();
  await openPicker();await category('직접 만들기');
  await picker().getByRole('button',{name:'줄 공책',exact:false}).click();
  const canvasCards=picker().locator('[data-canvas-layout]');
  assert.equal(await canvasCards.count(),3);
  const paperStyle = await canvasCards.last().locator('[style*="gradient"]').first().getAttribute('style');
  await canvasCards.last().click();
  assert.equal(await thumbs().count(),3);
  const thumbStyle = await thumbs().last().locator('[style*="gradient"]').first().getAttribute('style');
  assert.ok(paperStyle.includes('linear-gradient') && thumbStyle.includes('linear-gradient'));
  await thumbs().first().click();
  assert.equal(await detail().getByLabel('영상 제목').inputValue(),'ABC 영상');
  await thumbs().nth(1).click();
  assert.equal(await detail().getByLabel('워크북 유닛').inputValue(),unitId);
  pass('Video and workbook configure in place, printed pages turn, canvas examples share the selected theme');
  await openPicker();await category('단어·문장 학습');
  await page.screenshot({path:out+'/after-picker-learning-desktop.png'});
  await choose('learn.stem');
  await openPicker();await picker().getByRole('heading',{name:'최근 사용',exact:true}).waitFor({state:'attached'});assert.equal(await picker().locator('[data-activity-id="learn.stem"]').count(),1);
  await picker().getByRole('button',{name:'구성 보기',exact:true}).click();await form().getByRole('combobox',{name:'단어장 고르기',exact:false}).selectOption('words-a');
  await form().getByRole('button',{name:'단어 수업 묶음 추가',exact:false}).evaluate(el=>{el.click();el.click();});
  await page.waitForTimeout(500);assert.equal(await form().locator('[data-slide-id]').count(),8);
  await page.screenshot({path:out+'/after-editor.png',fullPage:true});
  pass('Recently added activities remain available; bundle adds exactly 4 activities once without replacing existing content');
  await page.evaluate(()=>{window.__lessonQA.failSave=true;});
  await form().getByRole('button',{name:'저장',exact:true}).click();
  await page.waitForFunction(()=>window.__lessonQA.notices.some(n=>n[0]==='Test save failure'));
  assert.equal(await thumbs().count(),8);
  await form().getByText('저장 전 변경사항이 있어요').waitFor();
  await page.evaluate(()=>{window.__lessonQA.failSave=false;});
  await form().getByRole('button',{name:'저장',exact:true}).click();await form().waitFor({state:'hidden'});
  await page.locator('.lesson-card-highlight').waitFor();
  assert.ok(await page.evaluate(()=>window.__lessonQA.notices.some(n=>n[0]==='수업을 저장했어요')));
  made=await page.evaluate(()=>window.__lessonQA.lessons.find(x=>x.name==='UX 검증 수업'));assert.equal(made.class_id,'a');assert.equal(made.word_list_id,'words-a');assert.deepEqual(made.playlist.map(x=>x.kind),['video','material','canvas','stem','wordshow','study','game','game']);
  const originalIds=made.playlist.map(x=>x.id);
  await page.reload();const card=page.locator('div.flex.flex-col').filter({has:page.getByRole('heading',{name:'UX 검증 수업',exact:true})}).last();
  await card.getByRole('button',{name:'수정',exact:false}).click();
  assert.equal(await form().locator('[data-slide-id]').count(),8);
  await openPicker();await picker().locator('nav').getByRole('button',{name:'직접 만들기',exact:false}).click();assert.equal(await picker().locator('[data-activity-id="helper.timer"]').isEnabled(),true);await choose('helper.timer');assert.equal(await form().locator('[data-slide-id]').count(),8);
  await openPicker();await picker().getByRole('textbox').fill('돌림판');await picker().locator('[data-activity-id="game.wheel"]').evaluate(el=>{el.click();el.click();});await picker().waitFor({state:'hidden'});assert.equal(await form().locator('[data-slide-id]').count(),9);
  assert.ok(await form().locator('[data-slide-id]').last().evaluate(el=>el.getAttribute('class').includes('border-primary')));
  assert.equal(await page.locator('[data-game-running=true]').count(),0);
  await form().getByRole('button',{name:'저장',exact:true}).click();await form().waitFor({state:'hidden'});await page.reload();
  const restored=await page.evaluate(()=>window.__lessonQA.lessons.find(x=>x.name==='UX 검증 수업'));
  assert.equal(restored.id,made.id);assert.deepEqual(restored.playlist.slice(0,8).map(x=>x.id),originalIds);assert.equal(restored.playlist[0].helpers[0].type,'timer');
  assert.equal(restored.playlist[0].title,'ABC 영상');
  assert.deepEqual(restored.playlist[1].phonicsUnitIds,[unitId]);
  assert.equal(restored.playlist[2].theme,'notebook');
  assert.equal(restored.word_list_id,'words-a');assert.equal(restored.playlist.at(-1).gameType,'wheel');
  pass('Edit-save-refresh preserves existing lesson ID, activity IDs and order; helper attaches to selected slide; rapid double-click adds one game without starting it');
  await page.evaluate(()=>{window.__lessonQA.lessons.find(x=>x.id==='lesson-shared').name='아주 긴 수업 이름으로 버튼 정렬을 확인하는 모든 반 공용 수업';window.__saveLessonQA();});await page.reload();
  await page.screenshot({path:out+'/after-cards-desktop.png',fullPage:true});
  const target=page.locator('div.flex.flex-col').filter({has:page.getByRole('heading',{name:'UX 검증 수업',exact:true})}).last();await target.getByRole('button',{name:'수정',exact:false}).click();
  await openPicker();await picker().locator('nav').getByRole('button',{name:'게임·퀴즈',exact:false}).click();
  const coverSamples = await picker().locator('.activity-card').evaluateAll(cards=>cards
    .filter(card=>card.querySelector('.activity-example > img, .activity-example > .material-symbols-outlined'))
    .map(card=>({id:card.querySelector('[data-activity-id]').dataset.activityId,name:card.querySelector('[data-activity-id]').getAttribute('aria-label')})));
  writeFileSync(out+'/abc-game-cover-samples.json',JSON.stringify(coverSamples,null,2));
  const anchors=await picker().locator(':scope > header, .activity-body > nav').evaluateAll(els=>els.map(x=>x.getBoundingClientRect().top));await picker().locator('.activity-list').evaluate(el=>el.scrollTop=el.scrollHeight);assert.deepEqual(await picker().locator(':scope > header, .activity-body > nav').evaluateAll(els=>els.map(x=>x.getBoundingClientRect().top)),anchors);
  await page.keyboard.press('Tab');assert.ok(await page.locator('dialog').evaluate(el=>el.contains(document.activeElement)));
  await page.setViewportSize({width:390,height:844});await picker().locator('nav').getByRole('button',{name:'단어·문장 학습',exact:false}).click();await page.screenshot({path:out+'/after-picker-mobile.png'});
  assert.ok(await picker().evaluate(el=>el.scrollWidth<=el.clientWidth+1));const closeBox=await picker().getByRole('button',{name:'닫기',exact:true}).boundingBox();assert.ok(closeBox.x>=0&&closeBox.x+closeBox.width<=390&&closeBox.y>=0);
  await page.setViewportSize({width:844,height:390});assert.ok(await picker().evaluate(el=>el.scrollHeight<=el.clientHeight+1));await page.screenshot({path:out+'/after-picker-landscape.png'});await page.setViewportSize({width:390,height:844});
  await page.keyboard.press('Escape');await form().getByRole('button',{name:'취소',exact:true}).click();await page.screenshot({path:out+'/after-home-mobile.png',fullPage:true});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  for(const width of [768,1024]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));assert.ok(await page.locator('.lesson-card-actions button').evaluateAll(els=>els.every(el=>el.scrollWidth<=el.clientWidth+1)));await page.screenshot({path:out+`/after-home-${width}.png`,fullPage:true});}
  pass('Wide cards, long lesson names, mobile/tablet layout, fixed search/categories and keyboard modal focus are verified');
  await page.setViewportSize({width:1440,height:1000});const cardButtons=page.locator('.lesson-card-actions').first();await cardButtons.getByRole('button',{name:'더보기',exact:false}).click();assert.equal(await page.getByRole('menuitem').count(),5);await page.keyboard.press('Escape');
  await cardButtons.getByRole('button',{name:'수업 시작',exact:false}).click();await page.getByRole('dialog').waitFor();await page.getByRole('dialog').getByRole('button',{name:'취소',exact:true}).click();
  const firstName=await page.locator('.lesson-card-grid h3').first().innerText();const firstLesson=await page.evaluate(name=>window.__lessonQA.lessons.find(x=>x.name===name),firstName);await cardButtons.getByRole('button',{name:'숙제 내기',exact:true}).click();await page.locator('[data-homework-link]').waitFor();const link=JSON.parse(await page.locator('[data-homework-link]').innerText());assert.equal(link.fromLessonId,firstLesson.id);assert.equal(link.fromClassId,firstLesson.class_id??'a');
  pass('Card start opens existing preflight, all 5 More actions remain, homework receives original lesson and class IDs');
  await page.goto(`http://127.0.0.1:${port}/curriculum/lesson-a/slide/lesson-aslide`);
  await page.getByText('Phonics A · B · C',{exact:true}).waitFor();
  await page.reload();
  await page.getByText('Phonics A · B · C',{exact:true}).waitFor();
  pass('A direct saved slide link and reload render the lesson instead of a blank preview');
  await go();
  await page.getByRole('button',{name:'직접 구성하기',exact:false}).click();
  await openPicker();
  await category('워크시트');
  for (const id of ['airport', 'doctor', 'icecream', 'restaurant', 'lightning', 'mysterybox', 'elementary800-original', 'elementary800-workbook', 'grammarworkbook']) {
    const material = picker().locator(`[data-activity-id="print.${id}"]`);
    await material.locator('.lesson-paper-preview').locator('.print-board, .e800-sheet').first().waitFor({state:'attached'});
    assert.equal(await material.locator('.activity-example > img').count(),0,id);
  }
  const grammarPreview = picker().locator('.activity-card').filter({has:page.locator('[data-activity-id="print.grammarworkbook"]')});
  await grammarPreview.locator('.activity-preview-button').click();
  await picker().locator('.activity-expanded').getByRole('button',{name:'다음 쪽',exact:true}).click();
  assert.match(await picker().locator('.activity-expanded .lesson-paper-preview').innerText(),/2 \/ 7/);
  await picker().getByRole('button',{name:'닫기',exact:true}).click();
  pass('Nine dedicated materials display their print content, and grammar preview pages advance');
  for (const id of ['phonicsstage1', 'cvcworkbook', 'longvowelworkbook', 'phonicsstage4workbook', 'phonicsstage5workbook']) {
    await openPicker();
    await category('워크시트');
    await choose(`print.${id}`);
    const printPreview = detail().locator('.lesson-paper-preview');
    if (id === 'cvcworkbook' || id === 'longvowelworkbook') {
      await detail().getByRole('button',{name:/^2\. /}).first().click();
    } else {
      const unit = detail().getByLabel('워크북 유닛');
      await unit.locator('option').nth(2).waitFor({state:'attached'});
      await unit.selectOption({index:2});
    }
    assert.equal(await printPreview.locator('.print-board').count(),2,id);
    await printPreview.getByRole('button',{name:'다음 쪽',exact:true}).click();
    assert.match(await printPreview.innerText(),/2 \/ 2/,id);
    await printPreview.getByRole('button',{name:'이전 쪽',exact:true}).click();
    assert.match(await printPreview.innerText(),/1 \/ 2/,id);
    if (id === 'phonicsstage5workbook') await printPreview.screenshot({path:out+'/workbook-stage5-actual.png',style:'header[data-app-chrome]{visibility:hidden}'});
  }
  pass('Phonics Levels 1–5 show the chosen unit’s two print sheets and page in both directions');
  await page.goto(`http://127.0.0.1:${port}/games`);
  const tabs = page.getByRole('group',{name:'게임 분류',exact:true});
  const labels = await tabs.getByRole('button').allTextContents();
  assert.deepEqual(labels.map(label=>label.trim().replace(/\s+\d+$/,'')),['전체','단어','문장','문법','파닉스','말하기·역할극','수업 도구']);
  const catalog = page.locator('.teacher-games-catalog');
  const allPaths = await catalog.locator('a.group').evaluateAll(links=>links.map(link=>link.getAttribute('href')));
  assert.equal(allPaths.length,new Set(allPaths).size);
  assert.equal(allPaths.filter(path=>path.startsWith('/phonics-games/')).length,48);
  for (const tab of ['단어','문장']) {
    await tabs.getByRole('button',{name:new RegExp(`^${tab} `)}).click();
    assert.equal(await catalog.locator('a.group[href="/games/flashcards"]').count(),1);
  }
  await tabs.getByRole('button',{name:/^문법 /}).click();
  assert.equal(await catalog.locator('a.group[href="/games/grammardetective"]').count(),1);
  assert.equal(await catalog.locator('a.group[href="/games/wordtrain"]').count(),0);
  await tabs.getByRole('button',{name:/^말하기·역할극 /}).click();
  assert.equal(await catalog.locator('a.group[href="/games/airport"]').count(),1);
  await tabs.getByRole('button',{name:/^수업 도구 /}).click();
  assert.equal(await catalog.locator('a.group[href="/games/wheel"]').count(),1);
  await catalog.locator('a.group[href="/games/wheel"]').click();
  await page.waitForURL('**/games/wheel');
  await page.locator('.game-workspace-stage').first().waitFor({state:'attached'});
  await page.goBack();
  await tabs.getByRole('button',{name:/^파닉스 /}).click();
  await catalog.locator('a.group[href^="/phonics-games/"]').first().click();
  await page.locator('[data-phonics-games]').waitFor();
  assert.equal(await page.getByRole('alert').count(),0);
  pass('Game tabs are ordered, shared game types are deduplicated, and phonics opens a real unit');
  await verifyGameControls();
 }
 }
 if(errors.length)throw Error(errors.join('\n'));
}catch(e){if(page)await page.screenshot({path:out+'/failure.png',fullPage:true});throw e;}finally{writeFileSync(out+(before?'/before-checks.json':process.argv.includes('--game-controls')?'/game-controls-checks.json':'/checks.json'),JSON.stringify({checks,errors},null,2));await browser?.close();await server.close();}
