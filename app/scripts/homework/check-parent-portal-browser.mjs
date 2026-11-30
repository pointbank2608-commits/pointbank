import assert from 'node:assert/strict';
import { createECDH } from 'node:crypto';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createServer } from 'vite';

const modules = process.env.PARENT_TEST_NODE_MODULES
  ? pathToFileURL(resolve(process.env.PARENT_TEST_NODE_MODULES) + '/')
  : new URL('../../node_modules/homework-test-tools/node_modules/', import.meta.url);
const { chromium } = await import(new URL('playwright-core/index.mjs', modules));
const curve = createECDH('prime256v1');
curve.generateKeys();
const publicPushKey = curve.getPublicKey().toString('base64url');
process.env.VITE_PARENT_PUSH_PUBLIC_KEY = '';
process.env.VITE_SUPABASE_URL = 'https://parent-qa.invalid';
process.env.VITE_SUPABASE_ANON_KEY = 'synthetic-only';
const origin = 'http://127.0.0.1:5439';
const fixturePath = '/parent-staff-qa-fixture.js';
const fixtureId = '\0parent-staff-qa-fixture.js';
const server = await createServer({
  root: fileURLToPath(new URL('../..', import.meta.url)),
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 5439, strictPort: true, hmr: false },
  plugins: [{
    name: 'parent-staff-qa-fixture',
    configureServer(vite) {
      vite.middlewares.use('/parent-staff-qa', (_req, res) => {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end(`<!DOCTYPE html><html lang="ko"><div id="root"></div><script type="module" src="${fixturePath}"></script></html>`);
      });
    },
    resolveId(id) { if (id === fixturePath) return fixtureId; },
    load(id) {
      if (id === fixtureId) return `
        import { createElement, useState } from 'react';
        import { createRoot } from 'react-dom/client';
        import {AuthProvider} from '/src/context/AuthContext.tsx';
        import ClassHomeworkCalendar from '/src/components/homework/teacher/ClassHomeworkCalendar.tsx';
        import {ToastProvider} from '/src/context/ToastContext.tsx';
        import ClassCommunication from '/src/components/ClassCommunication.tsx';
        import StudentOverviewDialog from '/src/components/StudentOverviewDialog.tsx';
        import ParentAccessPanel from '/src/components/ParentAccessPanel.tsx';
        import AddStudentModal from '/src/components/AddStudentModal.tsx';
        import '/src/i18n/index.ts';
        function Fixture() {
          const [form,setForm]=useState(null);
          const [revision,setRevision]=useState(0);
          const [name,setName]=useState('민서');
          if(location.search==='?overview') return form ? createElement(StudentOverviewDialog,{student:{id:'overview',name:'학생 가'},className:'가 반',month:'2026-08',onStats:()=>{},onClose:()=>setForm(null)}) : createElement('button',{onClick:()=>setForm({})},'학생 가');
          if(location.search==='?calendar') return createElement(ToastProvider,null,createElement(ClassHomeworkCalendar,{classId:'class',onChanged:()=>{}}));
          return createElement('div',null,
            createElement('button',{onClick:()=>setForm({})},'학생 등록'),
            createElement(ClassCommunication,{classId:'class',userId:'teacher',owner:true}),
            createElement(ParentAccessPanel,{
              students:[{id:'student',name}],revision,onEditStudent:student=>setForm({student}),
            }),
            form&&createElement(AddStudentModal,{
              academyId:'academy',classId:'class',existingNames:[name],student:form.student,
              onClose:()=>setForm(null),onAdded:next=>{setForm(null);setName(next);setRevision(n=>n+1);},
            }),
          );
        }
        createRoot(document.getElementById('root')).render(createElement(AuthProvider,null,createElement(Fixture)));
      `;
    },
  }],
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ executablePath: process.env.PARENT_TEST_CHROME, headless: true });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR', permissions: ['notifications'] });
  const token = 'b'.repeat(64);
  const endpoint = 'https://fcm.googleapis.com/fcm/send/test';
  const snapshot = '2026-11-18T12:00:00Z';
  let enabled = false, read = '2026-11-17T00:00:00Z', linked = false;
  let account = null;
  let phoneReads = 0;
  let publishedFeedback = '';
  const settings = { published:true,started:false,completed:true,overdue:true,attendance:true,feedback:true,inquiry:false };
  const threads = [];
  let calendarCopy;
  let stampKind='missing', stampRevision=0;
  let teacherSubscribed = false, studentSubscribed = false;
  await ctx.addInitScript((url) => {
    let current = null;
    const fake = { endpoint: url, unsubscribe: async () => { current = null; return true; }, toJSON: () => ({ keys: { p256dh: 'a'.repeat(87), auth: 'a'.repeat(22) } }) };
    PushManager.prototype.getSubscription = async () => current;
    PushManager.prototype.subscribe = async () => (current = fake);
  }, endpoint);
  await ctx.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.continue();
    if (url.hostname !== 'parent-qa.invalid') return route.abort();
    const fn = url.pathname.split('/').pop();
    const args = route.request().postDataJSON();
    let data = null;
    if (fn === 'hw_class_calendar') data = [{ id:'original',title:'검사 원본',day:args.p_month.slice(0,8)+'03',closed:true,
      students:[{id:'missing',name:'학생 가',started:true,eligible:true,status:'missing',followups:[]},
        {id:'done',name:'학생 나',started:true,eligible:true,status:'done',followups:[]}] }];
    else if(fn==='students') data=[{id:'missing',name:'학생 가'},{id:'done',name:'학생 나'}];
    else if(fn==='hw_publication') data={classId:'class',version:'v',title:'검사 원본',closed:true,students:['missing','done'],itemIds:['one'],
      items:[{kind:'quiz',title:'뜻 확인',config:{block:{type:'recall',schemaVersion:1,completion:'answers',text:'',videoUrl:'',hiddenWords:[],stages:[]}},
        content:{questions:[{id:'q',prompt:'사과',qtype:'text',style:'spell',correct:'apple',word:'apple',skill:'vocab.spelling'}]}}]};
    else if(fn==='hw_reissue_missing'){calendarCopy=args; data={id:'copy',code:'123456'};}
    else if (fn === 'parent_account_status') data = account;
    else if (fn === 'parent_calendar' || fn === 'student_stamps') {
      const day = args.p_from.slice(0,8)+'03';
      data = [{day,kind:'missing',title:'철자 연습'}, {day,kind:'done',title:'단어 연습'}];
      if (fn === 'parent_calendar') data.push({day,kind:'attendance',title:''});
    }
    else if (fn === 'student_home_with_vocab_schedule') data = {name:'QA',class_name:'QA',academy:'QA',homework:[],lessons:[]};
    else if (fn === 'student_homework_push_state') data = { key:publicPushKey, enabled:studentSubscribed };
    else if (fn === 'student_set_homework_push') studentSubscribed = args.p_enabled;
    else if (fn === 'staff_student_calendar') {assert.equal(args.p_student,'overview'); data=[{day:args.p_from.slice(0,8)+'02',kind:stampKind,title:'복습 숙제',retainedId:'original',revision:stampRevision},{day:args.p_from.slice(0,8)+'02',kind:'attendance',title:''}];}
    else if (fn === 'staff_edit_retained_stamp') {
      assert.deepEqual(args,{p_student:'overview',p_assignment:'original',p_revision:0,p_kind:'done'});
      stampKind=args.p_kind; stampRevision++;
    }
    else if (fn === 'staff_student_recent_feedback') data=[{id:'one',published_at:snapshot,body:'철자를 스스로 썼어요.'}];
    else if (fn === 'student_learning_card') data={graded:0,completed_activities:0,skills:[],passbook_homework:{done:0,missing:0},habit:{assigned:0,finished:0},retries:{count:0,corrected:0}};
    else if (fn === 'student_info_contacts' && args.p_student==='overview') data={parent:{name:'가 보호자',last4:'0042'},can_reveal:false};
    else if (fn === 'student_info_contacts') data = {parent:account,login_last4:'9876',can_reveal:true};
    else if (fn === 'student_guardian_reveal' || fn === 'parent_contact_reveal') {
      phoneReads++; data = fn === 'parent_contact_reveal' ? '01012345678' : '01088889876';
    }
    else if (fn === 'class_communication') data = { settings,subscribed:teacherSubscribed,teacher:'teacher',teachers:[{id:'teacher',name:'담임'}],threads,push_key:publicPushKey };
    else if (fn === 'teacher_set_inquiry_push') teacherSubscribed = args.p_enabled;
    else if (fn === 'class_set_channel') settings[args.p_channel] = args.p_enabled;
    else if (fn === 'parent_ask') threads.push({ id:args.p_request,question:args.p_question,created_at:snapshot,answer:null });
    else if (fn === 'parent_answer') threads.find(i => i.id === args.p_thread).answer = args.p_answer;
    else if (fn === 'student_save_info') {
      assert.equal(args.p_class, 'class');
      assert.equal(args.p_parent_name, '김보호');
      assert.equal(args.p_parent_phone, '010-1234-5678');
      assert.equal(args.p_parent_consent, true);
      account = { name: args.p_parent_name, last4: '5678' };
      data = { student_id: 'student' };
    } else if (fn === 'parent_publish_feedback') {
      assert.ok(account);
      assert.equal(args.p_student, 'student');
      publishedFeedback = args.p_body;
      data = args.p_request;
    } else if (fn === 'parent_login') {
      assert.deepEqual(args, { p_name: '김보호', p_phone: '010-1234-5678' });
      linked = true;
      data = { sessions: [{ id: 'e35b49c4-2fa5-489b-89ce-2c15cfd54c9a', token, student_id: 'student' }] };
    } else if (fn === 'parent_home') {
      assert.equal(args.p_token, token);
      data = linked ? { name: '민서', academy: 'QA 학원', read_through: read, snapshot,
        settings, threads, push_key: publicPushKey,
        push_enabled: enabled && args.p_endpoint === endpoint, homework: [
          { assignment_id: '1', source: 'online', title: '철자 숙제', published_at: '2026-11-18T01:00:00Z',
            due_at: '2026-11-19T14:59:00Z', completed_at: '2026-11-18T03:00:00Z', status: 'completed' },
        ], attendance: [
          { id: 'presence', day: '2026-11-18', present: true, check_in_kind: 'day', checked_in_at: null, checked_out_at: null },
        ], notices: [
          { source: 'online', assignment_id: '1', kind: 'published', happened_at: '2026-11-18T01:00:00Z', title: '철자 숙제', body: null, details: {} },
          { source: 'online', assignment_id: '1', kind: 'completed', happened_at: '2026-11-18T03:00:00Z', title: '철자 숙제', body: null, details: {} },
          { source: 'feedback', assignment_id: '2', kind: 'feedback', happened_at: '2026-11-18T04:00:00Z', title: null, body: publishedFeedback, details: {} },
        ] } : { error: 'expired' };
    } else if (fn === 'parent_set_family_push') {
      assert.equal(args.p_endpoint, endpoint);
      assert.deepEqual(args.p_tokens, [token]);
      enabled = args.p_enabled;
      data = { enabled };
    } else if (fn === 'parent_read') read = args.p_through;
    else if (fn === 'parent_logout') linked = false;
    await route.fulfill({ json: data });
  });
  const overview=await ctx.newPage();
  await overview.goto(origin+'/parent-staff-qa?overview');
  await overview.getByRole('button',{name:'학생 가'}).click();
  const profile=overview.getByRole('dialog');
  await profile.getByText('2026년 8월',{exact:true}).waitFor();
  await profile.getByRole('button',{name:/2.*출석.*미완료/}).click();
  await profile.getByText('미완료 · 복습 숙제',{exact:true}).waitFor();
  await profile.getByRole('button',{name:'도장 수정'}).click();
  await profile.getByRole('button',{name:'취소',exact:true}).click();
  assert.equal(stampRevision,0);
  await profile.getByRole('button',{name:'도장 수정'}).click();
  await profile.getByRole('button',{name:'완료로 저장'}).click();
  await profile.getByText('완료 · 복습 숙제',{exact:true}).waitFor();
  for (const value of ['철자를 스스로 썼어요.','가 보호자','***-****-0042','어휘']) await profile.getByText(value,{exact:true}).waitFor();
  assert.equal(await profile.getByRole('button',{name:/전화번호 보기/}).count(),0);
  await overview.keyboard.press('Escape');
  await profile.waitFor({state:'hidden'});
  await overview.close();
  const calendar=await ctx.newPage();
  await calendar.goto(origin+'/parent-staff-qa?calendar');
  await calendar.getByRole('button',{name:/3.*완료 1.*미완료 1/}).click();
  await calendar.getByRole('checkbox',{name:/학생 가/}).check();
  await calendar.getByRole('button',{name:/선택한 학생에게 다시 내기/}).click();
  const copyDialog=calendar.getByRole('dialog');
  await copyDialog.getByRole('checkbox',{name:'학생 가'}).waitFor();
  assert.equal(await copyDialog.getByRole('checkbox').count(),1);
  await copyDialog.getByLabel('숙제 이름').fill('가 학생 보충');
  await copyDialog.getByRole('button',{name:'학생 1명에게 재발행',exact:true}).click();
  await copyDialog.waitFor({state:'hidden',timeout:5000}).catch(async e=>{throw new Error(await copyDialog.innerText(),{cause:e});});
  assert.deepEqual(calendarCopy.p_students,['missing']);
  assert.equal(calendarCopy.p_draft.title,'가 학생 보충');
  assert.ok(calendarCopy.p_due);
  await calendar.close();
  const staff = await ctx.newPage();
  await staff.goto(origin + '/parent-staff-qa');
  await staff.getByText('학부모 계정·피드백', { exact: true }).click();
  await staff.getByRole('button', { name: '학생 정보 수정', exact: true }).click();
  await staff.getByRole('heading', { name: '학생 정보 수정', exact: true }).waitFor();
  await staff.getByLabel('학부모 성함', { exact: true }).fill('김보호');
  await staff.getByLabel('학부모 전화번호', { exact: true }).fill('01012345678');
  const saveInformation = staff.getByRole('button', { name: '저장', exact: true });
  assert.equal(await saveInformation.isEnabled(), false);
  await staff.getByRole('checkbox').check();
  await saveInformation.click();
  await staff.getByText(/김보호.*5678/).waitFor();
  await staff.getByRole('button', { name: '학부모 로그인 주소 복사' }).waitFor();
  await staff.getByRole('button', {name:'학생 정보 수정',exact:true}).click();
  const dialog=staff.getByRole('dialog');
  await dialog.getByText('***-****-9876',{exact:true}).waitFor();
  await dialog.getByText('***-****-5678',{exact:true}).waitFor();
  assert.equal(phoneReads,0);
  for(const [label,number,suffix] of [['학생 로그인','010-8888-9876','9876'],['학부모','010-1234-5678','5678']]){
    await dialog.getByRole('button',{name:'등록된 '+label+' 전화번호 보기',exact:true}).click();
    await dialog.getByText(number,{exact:true}).waitFor();
    await dialog.getByRole('button',{name:'등록된 '+label+' 전화번호 숨기기',exact:true}).click();
    await dialog.getByText('***-****-'+suffix,{exact:true}).waitFor();
  }
  assert.equal(phoneReads,2);
  assert.equal(await dialog.getByRole('checkbox').count(),0);
  await dialog.getByRole('button',{name:'닫기',exact:true}).click();
  await staff.getByLabel('학생 피드백', { exact: true }).fill('road 철자를 혼자 썼어요. 내일 다시 확인해 주세요.');
  await staff.getByRole('button', { name: '학부모에게 보내기', exact: true }).click();
  await staff.getByText('학부모에게 피드백을 보냈어요.', { exact: true }).waitFor();
  assert.ok(publishedFeedback.includes('road'));
  await staff.getByRole('button', { name: '학생 등록', exact: true }).click();
  await staff.getByRole('heading', { name: '학생 등록', exact: true }).waitFor();
  await staff.getByLabel('학생 이름', { exact: true }).fill('지우');
  await staff.getByLabel('학부모 성함', { exact: true }).fill('김보호');
  await staff.getByLabel('학부모 전화번호', { exact: true }).fill('01012345678');
  const registerStudent = staff.getByRole('button', { name: '등록', exact: true });
  assert.equal(await registerStudent.isEnabled(),false);
  await staff.getByRole('checkbox').check();
  await registerStudent.click();
  await staff.getByRole('dialog').waitFor({state:'hidden'});
  await staff.getByText('이 반의 학부모 소통 설정·문의').click();
  await staff.getByRole('checkbox',{name:'문의',exact:true}).click();
  await staff.getByRole('heading',{name:'학부모 문의',exact:true}).waitFor();
  await staff.getByRole('button',{name:'이 기기 문의 푸시 켜기'}).click();
  await staff.getByRole('button',{name:'이 기기 문의 푸시 끄기'}).waitFor();
  assert.equal(teacherSubscribed,true);
  const page = await ctx.newPage();
  await page.goto(origin + '/p');
  await page.getByRole('heading', { name: '우리 아이 소식' }).waitFor();
  assert.equal(await page.locator('link[rel=manifest]').getAttribute('href'), '/parent.webmanifest');
  assert.equal(new URL(page.url()).hash, '');
  await page.getByLabel('학부모 성함', { exact: true }).fill('김보호');
  await page.getByLabel('학부모 전화번호', { exact: true }).fill('01012345678');
  await page.getByRole('button', { name: '로그인', exact: true }).click();
  await page.getByText('철자 숙제', { exact: true }).waitFor();
  await page.getByRole('button', { name: '푸시 켜기' }).click();
  await page.getByRole('button', { name: '푸시 끄기' }).waitFor();
  assert.equal(enabled, true);
  await page.getByRole('button', {name:'캘린더',exact:true}).click();
  await page.getByRole('heading', {name:'출석·숙제 캘린더'}).waitFor();
  await page.getByRole('button',{name:/3.*출석.*완료.*미완료/}).click();
  await page.getByText('미완료 · 철자 연습', {exact:true}).waitFor();
  await page.getByText('완료 · 단어 연습', {exact:true}).waitFor();
  const studentPage = await ctx.newPage();
  await studentPage.addInitScript(()=>sessionStorage.setItem('classbank.studentToken','fake-student-token'));
  await studentPage.goto(origin+'/s');
  await studentPage.getByRole('button',{name:'푸시 켜기'}).click();
  await studentPage.getByRole('button',{name:'푸시 끄기'}).waitFor();
  assert.equal(studentSubscribed,true);
  await studentPage.goto(origin+'/s?tab=calendar');
  await studentPage.getByRole('button',{name:/3.*완료.*미완료/}).click();
  await studentPage.getByText('미완료 · 철자 연습',{exact:true}).waitFor();
  await studentPage.close();
  await page.getByRole('button', { name: '출석', exact: true }).click();
  await page.getByText('출석 기록 있음', { exact: true }).waitFor();
  assert.equal(await page.getByText('12:00', { exact: false }).count(),0);
  await page.getByRole('button', { name: '알림함 · 3' }).click();
  await page.getByText('숙제를 완료했어요', { exact: false }).waitFor();
  await page.getByText(publishedFeedback, { exact: true }).waitFor();
  await page.getByRole('button', { name: '모두 읽음' }).click();
  await page.getByRole('button', { name: '알림함', exact: true }).waitFor();
  assert.equal(read, snapshot);
  await page.getByRole('button', { name: '푸시 끄기' }).click();
  await page.getByRole('button', { name: '푸시 켜기' }).waitFor();
  assert.equal(enabled, false);
  await page.getByRole('button',{name:'선생님께 문의하기'}).click();
  await page.getByLabel('문의 내용').fill('숙제 범위를 알려 주세요.');
  await page.getByRole('button',{name:'문의 보내기'}).click();
  await page.getByText('숙제 범위를 알려 주세요.',{exact:true}).waitFor();
  await staff.reload(); await staff.getByText('이 반의 학부모 소통 설정·문의').click();
  await staff.getByLabel('답변 내용').fill('3과까지예요.');
  await staff.getByRole('button',{name:'답변 보내기'}).click();
  await staff.getByText('3과까지예요.',{exact:false}).waitFor();
  await page.goto(origin+'/p?inquiry='+threads[0].id);
  await page.getByText('3과까지예요.',{exact:false}).waitFor();
  assert.equal(await page.evaluate(() => document.activeElement.id), 'inquiry-'+threads[0].id);
  await staff.close();
  await page.getByRole('button', { name: '로그아웃', exact: true }).click();
  await page.getByRole('heading', { name: '학부모 로그인' }).waitFor();
  await page.waitForFunction(() => localStorage.getItem('classbank.parentSessions') === '[]');
  await ctx.close();

  const ios = await browser.newContext({
    locale: 'ko-KR', viewport: { width: 390, height: 844 },
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_4 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1',
  });
  await ios.route('**/*', (route) => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  const apple = await ios.newPage();
  await apple.goto(origin + '/p');
  await apple.getByRole('heading', { name: '학부모 로그인' }).waitFor();
  await apple.getByText(/Safari 공유 메뉴/).waitFor();
  console.log('PASS: parent registration inside student add/edit, teacher feedback, parent login, attendance, student/parent stamp calendars and student push opt-in, private inquiries and replies, teacher and family push (simulated API).');
} finally {
  await browser?.close();
  await server.close();
}
