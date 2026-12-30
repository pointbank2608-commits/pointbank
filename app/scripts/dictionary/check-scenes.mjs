import assert from 'node:assert/strict';import fs from 'node:fs/promises';import {fileURLToPath} from 'node:url';
const {chromium,expect}=await import(process.env.PLAYWRIGHT_TEST_MODULE||'../../node_modules/@playwright/test/index.mjs');
const origin='http://127.0.0.1:5537',out=new URL('../../../output/dictionary-scenes/',import.meta.url);await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});const context=await browser.newContext({viewport:{width:1360,height:1050},hasTouch:true});
const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));let remote=0;
await context.route('**/*',r=>{if(new URL(r.request().url()).origin===origin)r.continue();else{remote++;r.abort();}});
await context.addInitScript(()=>{window.__sceneSpeech=[];if(window.speechSynthesis)window.speechSynthesis.speak=u=>window.__sceneSpeech.push(u.text);});
try{
 await page.goto(origin+'/dictionary');await page.getByRole('button',{name:'몸',exact:true}).click();
 const launcher=page.locator('.dsg-launcher');await expect(launcher).toBeVisible();await launcher.getByRole('button',{name:/학습 모드/}).click();
 const dialog=page.getByRole('dialog');await expect(dialog).toBeVisible();await expect(page.locator('.dsg-stage>img')).toHaveJSProperty('complete',true);await expect(page.locator('.dsg-lens')).toBeVisible();
 const source=await page.evaluate(async()=>{const {fetchWordBank}=await import('/src/lib/api.ts');return fetchWordBank();});
 const labCheck=await page.evaluate(async()=>{
  const {dictionaryScene,categoryTargets}=await import('/src/lib/dictionaryScenes.ts');
  const {labObjects,labRooms,labImage}=await import('/src/lib/scienceLab.ts');
  const sample=labObjects.map(s=>({id:s.id,word:s.word,part_of_speech:s.pos,sense_number:1,meaning:'source',example_sentence:null}));
  const scope=categoryTargets(dictionaryScene('과학'),sample);
  const pictures=scope.filter(s=>s.kind==='picture');
  const assets=await Promise.all(labRooms.map(async r=>{const img=new Image();img.src=labImage(r);await img.decode();return img.naturalWidth*3===img.naturalHeight*4}));
  return [scope.length,new Set(pictures.map(t=>t.id)).size,...labRooms.map(r=>pictures.filter(s=>s.lab.room===r).length),
    assets.every(Boolean),pictures.every(t=>t.entry.example_sentence.includes(t.entry.word)&&t.lab.example.includes('___')&&t.x>0&&t.x<100&&t.y>0&&t.y<100),
    sample.every(e=>e.meaning==='source'),categoryTargets(dictionaryScene('과학'),[{...sample[0],sense_number:2}])[0].kind];
 });
 assert.deepEqual(labCheck,[58,58,11,11,13,12,11,true,true,true,'card']);
 const artCheck=await page.evaluate(async()=>{
  const {worldFor,pieceFor}=await import('/src/lib/wordWorlds.ts');
  const manifest=await (await fetch('/dictionary-scenes/world-prompts.json')).json();
  const worlds=manifest.backdrops.flatMap(atlas=>atlas.categories.map(cat=>worldFor(cat).background));
  const ids=manifest.pieces.flatMap(atlas=>atlas.ids);
  const pieces=ids.map(id=>pieceFor({id,word:id.replaceAll('-',' '),sense_number:1,part_of_speech:'명사'}));
  const urls=new Set([...worlds,...pieces].map(style=>style.backgroundImage.slice(5,-2)));
  await Promise.all(Array.from(urls,async url=>{const image=new Image();image.src=url;await image.decode();}));
  return [new Set(worlds.map(s=>JSON.stringify(s))).size,new Set(pieces.map(s=>JSON.stringify(s))).size,urls.size,
   pieceFor({id:'chicken',word:'chicken',sense_number:2,part_of_speech:'명사'})];
 });
 assert.deepEqual(artCheck,[49,64,17,null]);
 const byId=new Map(source.map(e=>[e.id,e]));
 const logic=await page.evaluate(async()=>{const {dictionaryScene,sceneTargets,sceneAnswerMatches}=await import('/src/lib/dictionaryScenes.ts');
  const base={id:'correct-eye',word:'eye',meaning:'눈',part_of_speech:'명사',sense_number:1,example_sentence:null,category:'몸',image_url:null,sort_order:0};
  const rows=sceneTargets(dictionaryScene('몸'),[{...base,id:'wrong-eye',meaning:'바늘귀'},base,{...base,id:'verb-eye',part_of_speech:'동사'}]);
  return {ids:rows.map(s=>s.entry.id),accepts:sceneAnswerMatches(rows[0],' EYES! '),rejects:sceneAnswerMatches(rows[0],'ear')};});
 assert.deepEqual(logic,{ids:['correct-eye'],accepts:true,rejects:false});
 await page.locator('[data-spot="eye"]').click();await expect(page.locator('.dsg-word h3')).toHaveText('eye');await expect(page.locator('.dsg-meaning')).toHaveText('눈');
 await dialog.getByRole('button',{name:'단어 발음 듣기',exact:true}).click();assert.ok((await page.evaluate(()=>window.__sceneSpeech)).includes('eye'));
 await page.locator('[data-spot="hand"]').click();await expect(page.locator('.dsg-word h3')).toHaveText('hand');
 await dialog.screenshot({path:fileURLToPath(new URL('body-learn-desktop.png',out))});
 await page.setViewportSize({width:390,height:844});assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
 await page.locator('.dsg-stage').scrollIntoViewIfNeeded();const box=await page.locator('.dsg-stage').boundingBox();
 await page.touchscreen.tap(box.x+box.width*.49,box.y+box.height*.235);
 // Real touch taps and keyboard numbered controls share the same mapped source.
 await page.locator('.dsg-spot-list').getByRole('button',{name:'3번 살펴보기',exact:true}).click();await expect(page.locator('.dsg-word h3')).toHaveText('ear');
 await dialog.evaluate(el=>el.scrollTop=0);await dialog.screenshot({path:fileURLToPath(new URL('body-learn-mobile.png',out))});
 await dialog.getByRole('button',{name:'더 탐험하기 1개',exact:true}).click();
 await page.locator('[data-card="feet"]').click();await expect(page.locator('.dsg-word h3')).toHaveText('feet');
 await dialog.getByRole('button',{name:'퀴즈 모드',exact:true}).click();
 await expect(page.locator('.dsg-word')).toHaveCount(0);await expect(page.locator('.dsg-meaning')).toHaveCount(0);await expect(page.locator('.dsg-spot')).toHaveCount(0);
 const total=Number((await page.locator('.dsg-count').innerText()).match(/\/ (\d+)/)[1]),seen=[];
 for(let i=0;i<total;i++){
  const id=await page.locator('.dsg-question').getAttribute('data-question-entry');seen.push(id);const correct=byId.get(id).word;
  if(i===0){const buttons=page.locator('.dsg-choices button');const wrong=(await buttons.allTextContents()).find(w=>w!==correct);await buttons.filter({hasText:new RegExp('^'+wrong+'$')}).click();await expect(page.locator('.dsg-feedback')).toContainText('아직 맞지');
   await dialog.getByRole('button',{name:'직접 쓰기',exact:true}).click();await dialog.getByRole('textbox',{name:'영어 답'}).fill('  '+correct.toUpperCase()+'! ');await dialog.getByRole('button',{name:'정답 확인',exact:true}).click();
  }else if(i===1){await page.locator('.dsg-help button').first().click();await expect(page.locator('.dsg-hint')).toHaveText(id==='feet'?'첫 글자 · f':byId.get(id).meaning);await dialog.getByRole('textbox',{name:'영어 답'}).fill(correct);await dialog.getByRole('button',{name:'정답 확인',exact:true}).click();
  }else if(i===2){await dialog.getByRole('button',{name:'정답 보기',exact:true}).click();}
  else {await dialog.getByRole('textbox',{name:'영어 답'}).fill(correct);await dialog.getByRole('button',{name:'정답 확인',exact:true}).click();}
  await expect(page.locator('.dsg-feedback strong')).toHaveText(correct);
  if(i===0){await dialog.evaluate(el=>el.scrollTop=0);await dialog.screenshot({path:fileURLToPath(new URL('body-quiz-mobile.png',out))});}
  await dialog.getByRole('button',{name:i===total-1?'결과 보기 →':'다음 문제 →',exact:true}).click();
 }
 assert.equal(new Set(seen).size,total);assert.deepEqual(new Set(seen),new Set(source.filter(e=>e.category==='몸').map(e=>e.id)));await expect(page.locator('.dsg-results strong').first()).toHaveText((total-3)+' / '+total);await expect(page.locator('.dsg-results strong').nth(1)).toHaveText('3');
 await dialog.screenshot({path:fileURLToPath(new URL('body-results-mobile.png',out))});
 await dialog.getByRole('button',{name:'더 연습할 단어 다시 풀기',exact:true}).click();await expect(page.locator('.dsg-count')).toHaveText('1 / 3 문제');
 await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);await expect(launcher.getByRole('button',{name:/학습 모드/})).toBeFocused();
 await page.getByRole('textbox').first().fill('nose');await expect(launcher.getByRole('button',{name:/퀴즈 모드/})).toBeEnabled();await launcher.getByRole('button',{name:/학습 모드/}).click();await expect(page.locator('.dsg-spot')).toHaveCount(1);await page.keyboard.press('Escape');
 await page.getByRole('textbox').first().fill('no-such-word');await expect(launcher.getByRole('button',{name:/학습 모드/})).toBeDisabled();await page.getByRole('textbox').first().fill('');
 await page.getByRole('button',{name:'교통',exact:true}).click();await launcher.getByRole('button',{name:/퀴즈 모드/}).click();await expect(page.locator('.dsg-lens')).toBeVisible();await expect(page.locator('.dsg-choices button')).toHaveCount(4);await expect(page.locator('.dsg-word')).toHaveCount(0);
 await page.setViewportSize({width:1360,height:1050});await dialog.screenshot({path:fileURLToPath(new URL('traffic-quiz-desktop.png',out))});
 await dialog.getByRole('button',{name:'학습 모드',exact:true}).click();await page.locator('[data-spot="bus"]').click();await expect(page.locator('.dsg-word h3')).toHaveText('bus');await expect(page.locator('.dsg-meaning')).toHaveText('버스');await dialog.screenshot({path:fileURLToPath(new URL('traffic-learn-desktop.png',out))});await page.setViewportSize({width:390,height:844});assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1));await dialog.evaluate(el=>el.scrollTop=0);await dialog.screenshot({path:fileURLToPath(new URL('traffic-learn-mobile.png',out))});
 await page.keyboard.press('Escape');await page.getByRole('button',{name:'동물',exact:true}).click();await expect(page.getByRole('button',{name:/카드로 외우기/})).toBeVisible();
 await launcher.getByRole('button',{name:/학습 모드/}).click();await page.locator('[data-card="cat"]').click();
 await expect(page.locator('.dsg-world .dsg-reaction')).toHaveCount(1);
 await expect(page.locator('.dsg-world .dsg-ring')).toHaveCount(1);
 await dialog.getByRole('button',{name:'자동 발음 켜짐'}).click();
 const utterances=await page.evaluate(()=>window.__sceneSpeech.length);
 await page.locator('[data-card="cat"]').press('Enter');
 assert.equal(await page.evaluate(()=>window.__sceneSpeech.length),utterances);
 await expect(page.locator('.dsg-word h3')).toHaveText('cat');
 await dialog.getByRole('button',{name:'퀴즈 모드',exact:true}).click();await expect(page.locator('.dsg-clue')).toContainText('고양이');await expect(page.locator('.dsg-reaction')).toHaveCount(0);await expect(page.locator('.dsg-world .is-selected')).toHaveCount(1);
 await expect(page.locator('.dsg-choices')).toHaveCount(0);await page.locator('#scene-answer').fill('cat');await dialog.getByRole('button',{name:'정답 확인'}).click();
 await expect(page.locator('.dsg-feedback strong')).toHaveText('cat');await page.keyboard.press('Escape');
 await page.goto(origin+'/dictionary?lang=en');await page.getByRole('button',{name:'몸',exact:true}).click();await launcher.getByRole('button',{name:/Learn/}).click();await expect(dialog.getByRole('heading',{name:'Explore the body at the clinic'})).toBeVisible();await page.keyboard.press('Escape');
 const failureContext=await browser.newContext();await failureContext.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());const failurePage=await failureContext.newPage();await failurePage.route('**/dictionary-scenes/traffic-town.webp',r=>r.abort());
 await failurePage.goto(origin+'/dictionary');await failurePage.getByRole('button',{name:'교통',exact:true}).click();await failurePage.locator('.dsg-launcher').getByRole('button',{name:/퀴즈 모드/}).click();const failureDialog=failurePage.getByRole('dialog');await expect(failureDialog.getByText('장면 그림을 불러오지 못했어요. 다시 불러온 뒤 시작해 주세요.')).toBeVisible();for(const button of await failurePage.locator('.dsg-choices button').all())await expect(button).toBeDisabled();
 await failurePage.unroute('**/dictionary-scenes/traffic-town.webp');await failureDialog.getByRole('button',{name:'그림 다시 불러오기'}).click();await expect(failurePage.locator('.dsg-lens')).toBeVisible();await failurePage.keyboard.press('Escape');await failureContext.close();
 assert.deepEqual(errors,[]);const result={passed:true,bodyQuestions:total,scenes:3,checks:['49 backdrops and 64 sense-specific pieces','five science labs and 58 mapped senses','dictionary category entry','real sense IDs and homograph rejection','word and example audio','uncropped mobile mapping','learning and quiz isolation','typed and choice answers','first answers separate from hints/retries/reveals','missed word retry','filter scope','keyboard close/focus return','object category and single word typing','all source IDs in mixed quiz','English UI','image failure prevents quiz then retry','no production requests'],remoteRequestsBlocked:remote};await fs.writeFile(new URL('checks.json',out),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}catch(error){await page.screenshot({path:fileURLToPath(new URL('failure.png',out)),fullPage:true});console.log((await page.locator('body').innerText()).slice(-2000));throw error;}finally{await browser.close();}
