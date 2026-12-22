import assert from 'node:assert/strict';
import {fixtureIds} from './block-fixture.mjs';
import {issueWatch,credit} from './watch-day-fixture.mjs';

// Invoked from check-choice-review.mjs using its isolated students and SQL stack.
export async function checkWatchDays({db,students,staff,pupil,val,state,complete,finish,sessions,buildMaterialPlan,words}) {
  const sid=students[0].id;
  const secret='b'.repeat(64);
  await db.exec('reset role');
  await db.query("insert into parent_sessions(student_id,secret_hash,expires_at) values($1,extensions.digest($2,'sha256'),now()+interval '1 day')",[sid,secret]);
  for(const [goals,cap,mixed,expected] of [
    [[1],1,false,[1]], [[4],1,false,[1,1,1,1]], [[4],1,true,[2,1,1,1]],
    [[8],2,false,[2,2,2,2]], [[6],2,false,[2,2,2]], [[5],2,false,[2,2,1]], [[4,3],1,false,[2,2,2,1]],
  ]) {
    const title='watch '+goals.join('+')+' '+mixed;
    const quiz=mixed?buildMaterialPlan(words,{activities:['choice'],autoReview:true},[]).items:[];
    await staff();
    const issued=await issueWatch(db,buildMaterialPlan,sid,fixtureIds.c,goals,cap,quiz,title);
    await pupil();
    const open=async s=>(await val('student_open_homework($1,$2)',[s,issued.code])).token;
    const token=await open(sessions[0]);
    const items=(await state(token)).items;
    const videos=items.filter(i=>i.config.watch);
    const home=async()=> (await val('student_home($1)',[sessions[0]])).homework.find(h=>h.title===title);
    const calendar=async(parent=false)=> (await val((parent?'parent_calendar':'student_stamps')+'($1,current_date-10,current_date+1)',[parent?secret:sessions[0]])).filter(e=>e.title===title);
    const submit=day=>val('hw_submit_watch_day($1,$2)',[token,day]);
    assert.equal(videos.length,goals.length);
    if(mixed){
      for(const [idx,q] of quiz[0].content.questions.entries()){
        await val('hw_submit($1,$2,$3,$4,$5,1000)',[token,items[0].id,idx,String(idx===0?(q.correct+1)%q.choices.length:q.correct),crypto.randomUUID()]);
      }
      await complete(token,items[0].id);
    }
    let views=0;
    for(const [day,n] of expected.entries()){
      const before=await state(token);
      assert.equal(before.finished,false);
      assert.equal(before.watchDay.views,views);
      assert.equal(before.watchDay.capped.length,0);
      assert.equal(before.watchDay.receipt,null);
      assert.equal((await home()).watchSubmitted,false);
      assert.equal(before.watchDay.regularDone,mixed && day>0);
      const date=before.watchDay.day;
      await assert.rejects(submit(date),/incomplete/);
      for(const [i,video] of videos.entries()){
        const allowed=Math.min(cap,Math.max(0,goals[i]-day*cap));
        for(let j=0;j<allowed;j++){
          const key=crypto.randomUUID();
          if(goals[0]===1){
            await db.exec(`reset role;
              create function qa_fail_credit() returns trigger language plpgsql as $$begin raise exception 'offline'; end;$$;
              create trigger qa_fail_credit before insert on homework_watch_stamps for each row execute function qa_fail_credit();
            `);
            await pupil();
            await assert.rejects(credit(db,token,video.id,key),/offline/);
            assert.equal((await state(token)).watchDay.views,0);
            await db.exec('reset role; drop trigger qa_fail_credit on homework_watch_stamps; drop function qa_fail_credit()');
            await pupil();
          }
          const receipt=await credit(db,token,video.id,key);
          assert.equal(receipt.stamped,true);
          views++;
          const duplicate=await val('hw_watch_report($1,$2,$3,100,100)',[token,video.id,key]);
          assert.equal(duplicate.stampAwarded,false);
          assert.equal(duplicate.views,receipt.views);
          assert.equal((await calendar()).filter(e=>e.kind==='watch').length,views);
        }
        assert.equal((await credit(db,token,video.id)).completed,false);
      }
      if(mixed && !day){
        assert.equal((await home()).submission,null);
        assert.equal((await state(token)).answers.filter(a=>a.correct).length,quiz[0].content.questions.length-1);
        await assert.rejects(submit(date),/incomplete/);
        const review=(step,response='')=>val("hw_choice_review($1,$2,0,$3,$4,800,'')",[token,items[0].id,step,response]);
        await review('study');
        await review('retry',String(quiz[0].content.questions[0].correct));
      }
      assert.equal((await home()).submission,true);
      assert.equal((await state(token)).finished,false);
      await assert.rejects(finish(token),/incomplete/);
      if(goals[0]===5 && day===0){
        await db.exec('reset role');
        await db.query('delete from homework_watch_stamps where item_id=$1 and view_number=1',[videos[0].id]);
        await pupil();
        assert.equal((await calendar()).length,1);
      }
      const result=await submit(date);
      assert.deepEqual(await submit(date),result);
      const final=day===expected.length-1;
      assert.deepEqual(result.reward,{views,goal:goals.reduce((a,b)=>a+b),videos:videos.length,stamps:n,final,regular:mixed && !day});
      const saved=await state(token);
      assert.equal(saved.finished,final);
      if(mixed)assert.equal(saved.answers.length,quiz[0].content.questions.length);
      assert.deepEqual(saved.watchDay.receipt,result);
      if(!final){
        assert.equal((await home()).watchSubmitted,true);
        assert.equal(await open(sessions[0]),token);
      }
      assert.equal((await home()).done,final);
      for(const parent of [false,true])assert.equal((await calendar(parent)).length,views+Number(mixed));
      await staff();
      const staffDays=await val("staff_student_calendar($1,current_date-10,current_date+1)",[sid]);
      assert.equal(staffDays.filter(x=>x.title===title).length,views+Number(mixed));
      const summary=await val('hw_assignment_summary($1)',[issued.id]);
      assert.equal(summary.students[0].status,final?'done':'doing');
      if(mixed){
        assert.equal(summary.students[0].correct,quiz[0].content.questions.length);
        assert.equal(saved.item_attempts.find(x=>x.item_id===items[0].id).meta.choiceReview[0].correct,true);
      }
      const rows=await val('hw_watch_summary($1)',[issued.id]);
      assert.deepEqual(rows.map(x=>x.views),goals.map(g=>Math.min(g,(day+1)*cap)));
      assert.equal(rows.reduce((a,x)=>a+x.today_views,0),n-Number(result.reward.regular));
      await db.exec('reset role');
      if(!final){
        // Advance only the fixture's activity clock by one KST calendar day.
        await db.query("update homework_watch_views set started_at=started_at-interval '1 day',completed_at=completed_at-interval '1 day' where attempt_id=(select id from homework_attempts where token=$1)",[token]);
        await db.query("update homework_watch_stamps set earned_at=earned_at-interval '1 day' where assignment_id=$1",[issued.id]);
        await db.query("update homework_watch_submissions set day=day-100,submitted_at=submitted_at-interval '1 day' where assignment_id=$1",[issued.id]);
        await db.query("update homework_watch_submissions set day=day+99 where assignment_id=$1",[issued.id]);
      }
      await pupil();
    }
    console.log('PASS watch days',title,expected);
  }
}
