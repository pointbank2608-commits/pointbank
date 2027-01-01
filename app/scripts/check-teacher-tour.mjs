// Local Chrome UI test. All remote HTTP requests are mocked or blocked. Use 0 for signup, 1–8 for lessons and append m for phone width.
import { chromium } from '../node_modules/homework-test-tools/node_modules/@playwright/test/index.mjs';
import { createServer } from '../node_modules/vite/dist/node/index.js';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const root = fileURLToPath(new URL('..', import.meta.url));
import { randomUUID } from 'node:crypto';
process.env.VITE_SUPABASE_URL = 'https://teacherqa.supabase.co';
process.env.VITE_SUPABASE_ANON_KEY = 'qa-demo';
const server = await createServer({ root, server: { host: '127.0.0.1', port: 5643 }, logLevel: 'error' });
const uid = randomUUID(), aid = randomUUID(), cid = randomUUID(), lid = randomUUID(), sid = randomUUID(), now = new Date().toISOString();
const user = { id: uid, aud: 'authenticated', role: 'authenticated', email: 'demo@example.invalid', app_metadata: {}, user_metadata: {}, created_at: now };
const exp = Math.floor(Date.now() / 1000) + 86000, b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const session = { access_token: b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: uid, role: 'authenticated', exp }) + '.qa', refresh_token: 'r', expires_at: exp, expires_in: 86400, token_type: 'bearer', user };
const words = ['apple', 'banana', 'orange', 'mango', 'kiwi', 'grape', 'berry', 'cherry'].map((word, i) => ({ id: randomUUID(), word, meaning: ['사과', '바나나', '오렌지', '망고', '키위', '포도', '열매', '체리'][i] }));
const base = { created_at: now, updated_at: now, academy_id: aid, created_by: uid, class_id: cid };
const fixture = { profiles: [{ id: uid, academy_id: aid, display_name: '선생님', role: 'owner', created_at: now }], academies: [{ id: aid, name: '연습 교실', plan: 'paid', features: { group: true, solo: true, homework: true }, plan_status: 'active', created_at: now, point_unit: '별' }], classes: [{ ...base, id: cid, name: '햇살반', sort_order: 0 }], students: [{ ...base, id: sid, name: '테스트', status: 'active' }], word_lists: [{ ...base, id: lid, name: '과일', items: words }], curriculum_lessons: [{ ...base, id: randomUUID(), name: '과일 복습', playlist: [{ id: 'one', kind: 'wordshow' }, { id: 'two', kind: 'game', gameType: 'wheel' }], word_list_id: lid }] };
let browser;
try {
  await server.listen();
  const origin = server.resolvedUrls.local[0];
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const tasks = process.argv.slice(2);
  const firstCases = ['words','wordsm','hoops', 'racem', 'hoopsm', 'race', 'detour', 'invite', 'custom'];
  const trialCases = ['trial', 'trial-start', 'trial-done', 'trial-last', 'trial-seen', 'expired', 'free', 'paid'];
  for (const n of tasks.length ? tasks : ['0', '0m', ...firstCases, '1', '2', '3', '4', '5', '6', '7', '8', '1m', ...trialCases, 'admin']) {
    assert.ok(/^[0-8]m?$/.test(n) || firstCases.includes(n) || trialCases.includes(n) || n === 'admin');
    const game = n.startsWith('race') ? 'race' : n.startsWith('hoops') ? 'hoops' : null;
    const onboarding = !!game || n.startsWith('0') || ['invite','custom'].includes(n);
    const tables = structuredClone(fixture);
    const events = [], queries = [];
    if (n === 'admin') tables.profiles[0].role = 'admin';
    const account = structuredClone(user);
    const trialCase = trialCases.includes(n);
    let preferenceWrites = 0;
    if (trialCase || onboarding) {
      const days = n === 'expired' ? -10 : n === 'trial-start' ? 0 : 6;
      const date = new Date(Date.now() + 9 * 3600000 + days * 86400000).toISOString().slice(0, 10);
      Object.assign(tables.academies[0], {plan: n === 'paid' ? 'paid' : 'free', trial_ends_at: n === 'free' ? null : date});
      if (n === 'trial-start') tables.profiles[0].role = 'teacher';
      if (n === 'trial-seen') account.user_metadata.teacher_tour_welcome_v1 = true;
    }
    let gameWords, completed = false;
    const width = n.endsWith('m') || n === 'trial-start' ? 390 : 1360;
    const page = await browser.newPage({ viewport: { width, height: 850 }, locale: 'ko-KR', serviceWorkers: 'block' });
    page.setDefaultTimeout(3500);
    page.on('pageerror', e => console.log('ERR', e.message.slice(0, 160)));
    page.on('dialog', d => d.accept('연습반'));
    const calls = new Set();
    let sent = false, register = onboarding;
    const hw = { id: randomUUID(), title: '복습', code: '000000', kind: 'class', group_id: null, due_at: null, closed_at: null, created_at: now, target_count: 1, done: 0, doing: 0, avg_pct: null, kinds: null, question_count: 8, custom_student: null };
    if (!game) await page.addInitScript(session => localStorage.setItem('sb-teacherqa-auth-token', JSON.stringify(session)), session);
    if (n === 'trial-start') {
      await page.addInitScript(() => {
        new MutationObserver(() => {
          if (document.querySelector('[role=dialog][aria-modal=true]')) window.trialReminderShown = true;
        }).observe(document, { childList: true, subtree: true });
      });
    }
    if (n === 'trial-done' || n === 'trial-last') {
      await page.addInitScript(({ uid, n }) => localStorage.setItem('classbank.teacherTour.v1.' + uid,
        JSON.stringify(n === 'trial-last' ? {last: 'lesson', done: []} : {done: ['words']})), {uid, n});
    }
    await page.route('**/*', async (route) => {
      const req = route.request(), url = new URL(req.url());
      if (req.url().startsWith(origin))
        return route.continue();
      if (url.host !== 'teacherqa.supabase.co')
        return route.abort();
      const headers = { 'access-control-allow-origin': '*', 'access-control-allow-methods': '*', 'access-control-allow-headers': '*' };
      if (req.method() === 'OPTIONS')
        return route.fulfill({ status: 204, headers });
      const table = url.pathname.split('/').at(-1), single = req.headers().accept?.includes('vnd.pgrst.object');
      calls.add(req.method() + ' ' + table);
      if (table === 'my_referral')
        return route.fulfill({headers,json:{code:'DEMO',joined:0,earned:0,bonus:false,balance:0,nextCredit:null,entries:[]}});
      if (table === 'record_teacher_tour') {
        const payload = req.postDataJSON();
        assert.deepEqual(Object.keys(payload).sort(), ['p_action','p_topic']);
        events.push(payload);
        return route.fulfill({headers,status:204});
      }
      if (table === 'admin_teacher_tour') {
        queries.push(req.postDataJSON());
        const topics = ['sample','game','words','roster','lesson','present','preview','send']
          .map((topic,i)=>({topic,started:[18,14,11,9,8,8,7,5][i],completed:[15,11,9,7,7,6,6,3][i]}));
        const row = {display_name:'선생님 A',academy:'연습 교실',joined:now,opened:now,started:now,
          attempted:['sample','preview','send'],completed:['sample','preview'],topic:'send',action:'recipients',last_at:now};
        const rows = [row,{...row,display_name:'선생님 B',action:'complete',first_send:now,after_start:now,after_preview:now,
          completed:['sample','preview','send']}].slice(0,req.postDataJSON().p_filter==='waiting'?1:2);
        return route.fulfill({headers,json:{asOf:now,since:now,total:30,partial:5,opened:25,welcome:22,later:4,started:20,
          lastHints:[{topic:'send',action:'recipients',people:2},{topic:'lesson',action:'save',people:1},{topic:'game',action:'input',people:1}],
          completed:16,allDone:2,sent:10,converted:7,firstAfter:6,afterPreview:4,withoutStart:2,topics,matching:rows.length,rows}});
      }
      if (url.pathname === '/auth/v1/signup') {
        assert.equal(req.postDataJSON().data.trial_game, game);
        account.user_metadata.trial_game = game;
        return route.fulfill({headers, json:{...session,user:account,expires_in:86400}});
      }
      if (table === 'academies' && (game || n.startsWith('0'))) await new Promise(resolve => setTimeout(resolve, 180));
      if (url.pathname === '/auth/v1/user') {
        if (req.method() === 'PUT') {
          assert.deepEqual(req.postDataJSON().data, {teacher_tour_welcome_v1: true});
          preferenceWrites++;
          account.user_metadata.teacher_tour_welcome_v1 = true;
        }
        return route.fulfill({headers, json:account});
      }
      let rows = tables[table] || [];
      if (req.method() === 'POST' && !url.pathname.includes('rpc/')) {
        const body = req.postDataJSON(), row = { ...base, id: randomUUID(), ...(Array.isArray(body) ? body[0] : body) };
        (tables[table] ??= []).unshift(row);
        rows = [row];
      }
      if (url.searchParams.get('id')?.startsWith('eq.'))
        rows = rows.filter(r => r.id === url.searchParams.get('id').slice(3));
      if (table === 'profiles' && register)
        rows = [];
      if (table === 'accept_teacher_seat_invite') {
        assert.deepEqual(req.postDataJSON(),{p_name:'선생님',p_code:'DEMO'});
        tables.profiles[0].role = 'teacher';
        register = false;
        rows = aid;
      }
      if (table === 'create_academy') {
        assert.notEqual(n,'invite');
        assert.deepEqual(req.postDataJSON(), {p_name:n==='custom'?'햇살교실':'선생님의 수업 공간',p_display_name:'선생님',p_point_unit:n==='custom'?'하트':'별'});
        register = false;
        rows = aid;
      }
      if (table === 'hw_send_with_seats') {
        if (!calls.has('quote')) {
          calls.add('quote');
          rows = { id: hw.id, title: hw.title, count: 1, held: 1, free: 0, needed: 0, state: 'ready' };
        }
        else {
          sent = true;
          rows = { result: { id: hw.id, code: hw.code } };
        }
      }
      if (table === 'hw_class_overview' && sent)
        rows = [hw];
      if (table === 'hw_assignment_summary')
        rows = { items: [], students: [], class_wrong_words: [], title: hw.title };
      if (table === 'game_templates' && req.method() === 'POST')
        gameWords = rows[0].items?.map(i => i.label);
      const json = table === 'student_save_info' ? { student_id: sid } : table === 'learning_homework_summary' ? { plans: [] } : table === 'my_deletion_request' ? null : url.pathname.includes('/auth/') ? user : single ? rows[0] || {} : rows;
      await route.fulfill({ headers, json });
    });
    const shot = tag => process.env.TOUR_SHOTS ? (tag === 'welcome' || tag === 'menu' ? page.locator('.teacher-tour-menu') : page).screenshot({ path: process.env.TOUR_SHOTS + '/' + n + '-' + tag + '.png', timeout: 6000 }) : Promise.resolve();
    try {
      if (n === 'words' || n === 'wordsm') {
        const button = name => page.getByRole('button',{name,exact:true});
        const rail = page.locator('.rg-rail');
        const openRail = async () => { if (width < 500) await page.locator('.rg-mobile').click(); };
        await page.goto(origin+'dashboard',{waitUntil:'domcontentloaded',timeout:45000});
        await page.locator('.hub-home .feature').click({timeout:20000});
        await page.locator('[data-hoops-teams]').waitFor({timeout:18000});
        await openRail();
        await rail.getByText('내 단어 넣기').click();
        const words = 'ice cream\t아이스크림\nsoccer ball | 축구공\npost office,우체국';
        await page.locator('dialog textarea').fill(words);
        await button('이 단어로 시작').click();
        await page.locator('dialog textarea').waitFor({state:'hidden'});
        await page.locator('[data-hoops-teams]').filter({hasText:/ice cream|post office|soccer ball/}).waitFor();
        if (width < 500) await page.locator('[data-tools-toggle]').click();
        await button('내 단어/문장').click();
        await button('직접 입력 · 엑셀 붙여넣기').click();
        assert.equal(await page.locator('textarea:visible').inputValue(),words);
        await page.locator('textarea:visible').fill(words+'\nnew year 새해');
        await button('이 단어로 시작').click();
        await page.locator('textarea:visible').waitFor({state:'hidden'});
        await button('나가기').click();
        const lesson = page.locator('.hub-home .lesson');
        await lesson.filter({hasText:'new year'}).waitFor();
        await page.reload();
        await lesson.filter({hasText:'new year'}).waitFor({timeout:15000});
        assert.equal(tables.word_lists.length,1);
        await shot('return');
        await page.locator('.hub-home .change').click();
        await button('직접 입력 · 엑셀 붙여넣기').click();
        assert.equal(await page.locator('.word-composer textarea').inputValue(),words+'\nnew year 새해');
        await button('이 단어로 적용').click();
        if (width < 500) await page.locator('[data-tour=menu]').click();
        await page.locator('[data-tour=games]:visible').first().click();
        await page.getByText(/단어장 선택 해제/).waitFor({timeout:15000});
        await page.locator('.hub-game[href="/games/wordhoops"]').click();
        await page.locator('[data-hoops-teams]').waitFor({timeout:15000});
        await openRail();
        await rail.locator('.rg-card').filter({hasText:'매치업'}).first().click();
        await page.locator('.matchup-clay__tile').filter({hasText:'post office'}).waitFor({timeout:15000});
        await openRail();
        await rail.getByText('단어장에 저장').click();
        await rail.locator('form input').fill('내 영어 표현');
        await rail.locator('form [type=submit]').click();
        await rail.getByText(/저장 완료/).waitFor();
        assert.equal(tables.word_lists.length,2);
        assert.deepEqual(tables.word_lists[0].items.map(c=>[c.word,c.meaning]),[['ice cream','아이스크림'],['soccer ball','축구공'],['post office','우체국'],['new year','새해']]);
        await rail.getByText('워크시트 만들기').click();
        await page.waitForURL('**/materials/worksheet');
        await page.locator('body').filter({hasText:'post office'}).waitFor({timeout:15000});
        await page.goto(origin+'dashboard',{waitUntil:'domcontentloaded',timeout:45000});
        await page.locator('[data-tour=create-game]').click({timeout:18000});
        await page.locator('[data-tour=kind-word]').click();
        assert.equal(await page.locator('[data-tour=game-text]').inputValue(),words+'\nnew year 새해');
        await page.locator('[data-tour=game-text]').fill('hot dog 핫도그\npolar bear 북극곰\nbus stop 정류장');
        assert.deepEqual(await page.locator('[data-game-create] ol li b').allTextContents(),['hot dog','polar bear','bus stop']);
        await page.locator('[data-tour=game-next]').click();
        await page.locator('[data-kind="word"]').filter({hasText:'단어 농구'}).first().click();
        await page.getByRole('button',{name:/게임 시작/}).last().click({timeout:15000});
        await page.locator('[data-hoops-teams]').filter({hasText:/hot dog|polar bear|bus stop/}).waitFor({timeout:15000});
        console.log('DONE words',n);
        await page.close();
        continue;
      }
      if (n === 'admin') {
        await page.goto(origin+'admin/traffic?view=tutorial',{timeout:35000,waitUntil:'domcontentloaded'});
        await page.getByText('신규 가입자의 튜토리얼 이용').waitFor({timeout:18000});
        assert.equal(await page.locator('main details').count(),2);
        assert.equal(await page.locator('main section > ol > li').count(),8);
        await page.locator('main summary').first().click();
        await page.getByText('시작 후 실제 발송').waitFor();
        await page.getByText('완료 전 마지막으로 본 안내').waitFor();
        if (process.env.TOUR_SHOTS) await page.locator('main .space-y-5.text-deep-navy').screenshot({path:process.env.TOUR_SHOTS+'/admin-overview.png'});
        await page.getByRole('button',{name:'최근 30일'}).click();
        await page.getByLabel('진행 상황 필터').selectOption('waiting');
        await page.getByText('선생님 B').waitFor({state:'detached'});
        assert.deepEqual(queries.at(-1),{p_days:30,p_filter:'waiting',p_page:0});
        await page.setViewportSize({width:390,height:844});
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        if (process.env.TOUR_SHOTS) {
          await page.setViewportSize({width:390,height:3000});
          await page.locator('main .space-y-5.text-deep-navy').screenshot({path:process.env.TOUR_SHOTS+'/admin-phone.png'});
        }
        assert.equal(events.length,0);
        await page.close();
        console.log('DONE admin');
        continue;
      }
      if (game) {
        await page.goto(origin,{waitUntil:'domcontentloaded',timeout:45000});
        await page.locator('.trial-card').nth(game === 'hoops' ? 0 : 1).click({timeout:20000});
        await page.locator('dialog[open] .trial-action').click();
        await page.locator('#teacher-phone').waitFor({timeout:15000});
        assert.equal(new URL(page.url()).searchParams.get('game'), game);
        await page.fill('#email', user.email);
        await page.fill('#password','qa-example-only');
        await page.fill('#teacher-phone','01000000000');
        await page.locator('form button[type=submit]').click();
      } else await page.goto(origin + (n === 'trial-start' ? 'games' : 'dashboard'), { timeout: 35000, waitUntil: 'domcontentloaded' });
      if (trialCase) {
        const dialog = page.locator('.teacher-tour-menu');
        await page.locator(width < 500 ? '[data-tour=menu]' : '[data-tour=more]:visible').waitFor({ timeout: 16000 });
        await page.waitForTimeout(600);
        assert.equal(await dialog.count(), 0, n);
        assert.equal(preferenceWrites, 0);
        if (n === 'trial') {
          await page.locator('[data-tour=more]:visible').click();
          await page.getByRole('button',{name:'튜토리얼',exact:true}).click();
          await dialog.waitFor();
          assert.equal(await dialog.locator('li').count(), 8);
        }
        console.log('DONE', n);
        await page.close();
        continue;
      }
      if (register) {
        await page.locator('#oname').waitFor({ timeout: 18000 });
        assert.equal(await page.locator('#aname').isVisible(), false);
        await shot('space');
        if (n === 'invite') {
          await page.getByRole('button',{name:'초대 코드로 합류'}).click();
          await page.getByLabel('초대 코드').fill('DEMO');
        } else if (n === 'custom') {
          await page.locator('form summary').click();
          await page.fill('#aname','햇살교실');
          await page.fill('#punit','하트');
        }
        await page.locator('#oname').fill('선생님');
        await page.locator('form button[type=submit]').click();
        await page.locator('.feature').waitFor({timeout:16000});
        assert.equal(new URL(page.url()).pathname, '/dashboard');
        assert.equal(await page.locator('.teacher-tour-menu').count(), 0);
        await shot('home');
        if (game) {
          assert.match(await page.locator('.hub-home .lesson').innerText(), /banana/);
          await page.getByRole('button',{name:'내 단어 넣기'}).click();
          await page.fill('#trial-input','red 빨강');
          await page.locator('.trial-continue [type=submit]').click();
          await page.locator('.trial-continue [role=alert]').waitFor();
          await page.fill('#trial-input','ice cream 아이스크림\nsoccer ball 축구공\npost office 우체국');
          assert.deepEqual(await page.locator('.trial-continue ol li b').allTextContents(), ['ice cream','soccer ball','post office']);
          await page.locator('.trial-continue [type=submit]').click();
        } else await page.locator('.feature').click();
        if (game === 'race') {
          await page.locator('dialog .driver-race').waitFor({timeout:15000});
          await page.locator('dialog .driver-options button').first().click();
          await shot('play');
          await page.keyboard.press('Escape');
          await page.locator('dialog.trial-racing').waitFor({state:'detached'});
        } else {
          const board = page.locator('[data-hoops-teams]');
          await board.waitFor({timeout:15000});
          await page.waitForTimeout(650);
          if (game) assert.match(await board.innerText(), /ice cream|soccer ball|post office/);
          await shot('play');
          const tools = page.locator('[data-tools-toggle]');
          assert.equal(await tools.isVisible(),width < 500);
          if (width < 500) {
            assert.ok((await board.boundingBox()).height > 400);
            await tools.click();
            await page.locator('[data-tour=saves]').waitFor();
            await tools.click();
            assert.ok(!await page.locator('[data-tour=saves]').isVisible());
          }
        }
        console.log('DONE first classroom',n);
        await page.close();
        continue;
      }
      if (width < 500)
        await page.locator('[data-tour=menu]').click({ timeout: 15000 });
      await page.locator('[data-tour=more]:visible').click({ timeout: 16000 });
      await page.getByRole('button', { name: '튜토리얼', exact: true }).click();
      await page.locator('.teacher-tour-menu li').first().waitFor();
      assert.equal(await page.locator('.teacher-tour-menu li').count(), 8);
      if (n === 'detour') {
        await page.locator('.teacher-tour-menu li button').first().click();
        await page.locator('[data-tour=games]:visible').first().click();
        await page.locator('.hub-game[href="/games/wordhoops"]').click();
        await page.locator('[data-hoops-teams]').waitFor({timeout:15000});
        await page.locator('.teacher-tour-coach').waitFor({state:'detached'});
        await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key))?.done.includes('sample'), 'classbank.teacherTour.v1.'+uid);
        console.log('DONE detour');
        await page.close();
        continue;
      }
      if (n.startsWith('1')) await shot('menu');
      await page.locator('.teacher-tour-menu li button').nth(parseInt(n) - 1).click();
      let last = '';
      for (let i = 0; i < 23; i++) {
        await page.waitForTimeout(540);
        if ((await page.locator('.teacher-tour-coach strong').textContent())?.includes('✓')) {
          completed = true;
          await shot('done');
          break;
        }
        const target = page.locator('[data-tour-highlight]');
        await target.waitFor({ timeout: 8000 });
        const action = await target.evaluate(el => el.dataset.tour || el.className || el.tagName);
        if (i === 0 || ['spin', 'swap', 'lesson-list', 'kind-sample', 'hw-words', 'new-list', 'send'].includes(action))
          await shot(i);
        if (action === last && action !== 'menu') {
          await page.waitForTimeout(450);
          continue;
        }
        last = action;
        if (action === 'add-class') {
          await target.click();
          await page.locator('[data-class-chip-row] button').filter({ hasText: '연습반' }).last().click({ timeout: 5000 });
          continue;
        }
        const input = { 'game-text': 'apple\nbanana\ncat\ndog', 'list-name': '동물 친구들', word: 'cat', meaning: '고양이', 'student-name': '연습생', 'student-phone': '010' + '0'.repeat(8) };
        if (input[action])
          await target.fill(input[action]);
        else if (action === 'lesson-list')
          await target.selectOption({ index: 1 });
        else if (await target.evaluate(el => el.getAttribute('maxlength') === '120'))
          await target.fill('단어 복습');
        else
          await target.click({ timeout: 2500 });
        if (action === 'spin')
          await page.waitForFunction(() => document.querySelector('[data-tour=spin]')?.dataset.spun === 'true', null, { timeout: 18000, polling: 300 });
      }
      assert.ok(completed, 'Tutorial ' + n + ' did not finish');
      const topic=['sample','game','words','roster','lesson','present','preview','send'][parseInt(n)-1];
      assert.ok(events.some(e=>e.p_action==='menu'));
      for (const action of ['start','complete'])
        assert.equal(events.filter(e=>e.p_topic===topic && e.p_action===action).length,1);
      assert.ok(events.some(e=>e.p_topic===topic && !['start','complete'].includes(e.p_action)));
      if (parseInt(n) === 2)
        assert.deepEqual(gameWords, ['apple', 'banana', 'cat', 'dog']);
      if (parseInt(n) === 7)
        assert.ok(!calls.has('quote') && !sent);
      if (parseInt(n) === 8)
        assert.ok(sent);
      await page.getByText('메뉴 → 더보기 → 튜토리얼', {exact:true}).waitFor({timeout:4000});
      if (['words','preview','send'].includes(topic)) {
        const here = page.url();
        if (width < 500) await page.locator('[data-tour=menu][data-tour-highlight]').click({timeout:4000});
        await page.locator('[data-tour=more][data-tour-highlight]').click({timeout:4000});
        await page.getByText('다시 해 보고 싶을 때는 여기를 누르세요.').waitFor({timeout:4000});
        await shot('return');
        await page.locator('[data-tour=tutorial][data-tour-highlight]').click({timeout:4000});
        assert.equal(page.url(),here);
        if (topic==='preview') {
          assert.equal(await page.locator('.material-review-selected').count(),1);
          assert.ok(!sent);
        }
      } else await page.locator('.teacher-tour-coach .tour-actions button').first().click();
      await page.locator('.teacher-tour-menu li small').waitFor();
      assert.equal(await page.locator('.teacher-tour-menu li small').innerText(), '완료');
      console.log('DONE', n);
    }
    catch (e) {
      await shot('stop').catch(() => { });
      throw e;
    }
    await page.close();
  }
}
finally {
  await browser?.close();
  await server.close();
}
