// Run from app with node scripts/homework/check-teacher-schedule.mjs.
import assert from 'node:assert/strict';
import {createServer} from 'vite';
const server=await createServer({configFile:false,optimizeDeps:{noDiscovery:true},appType:'custom',server:{middlewareMode:true,hmr:false}});
try{
  const {range,schedule,shiftMonth,entry,progress,groups,videoState,combine,dateOf}=await server.ssrLoadModule('/src/lib/homework/teacherSchedule.ts');
  const day='2026-12-22',now=Date.parse(day+'T14:59:59Z');
  const week=range(day,true);
  assert.equal(dateOf('2026-12-21T15:00:00Z'),day);
  assert.deepEqual([week[0],week.at(-1)],['2026-12-21','2026-12-27']);
  assert.equal(shiftMonth(day,1),'2027-01-01');
  assert.equal(range('2026-05-01',false).length,42);
  assert.equal(range('2028-02-15',false).includes('2028-02-29'),true);
  const base={student:'first',name:'Same',id:'hw1',start:week[0],due_at:day+'T14:59:59Z',items:[],opened:true};
  const item={id:'q',title:'Choice',questions:10,answered:6,correct:4,last:day+'T04:00Z'};
  const active={...base,items:[item]};
  const submitted={...active,submitted:day+'T09:00Z'};
  assert.equal(entry(base,day,now).state,'pending');
  assert.equal(entry(active,day,now).state,'started');
  assert.equal(groups(active.items)[0].count,6);
  assert.equal(entry(submitted,day,now).state,'done');
  assert.equal(entry(base,day,now+1).state,'missing');
  assert.equal(entry(active,day,now+1).state,'missing');
  assert.equal(entry(submitted,day,now+1).state,'done');
  assert.equal(entry({...base,due_at:null},day,now+1).state,'pending');
  assert.equal(combine(['pending','done']),'started');
  assert.equal(combine(['missing','done','started']),'missing');
  const video={...base,id:'video',due_at:week[6]+'T12:00Z',long:true,end:week[6],
    items:[{id:'a',goal:4,views:[day,day]},{id:'b',goal:4,views:[]}]};
  const {byDay,ongoing}=schedule([submitted,video,{...base,student:'second'}],week,now);
  assert.equal(byDay.get(day).size,2);
  assert.equal(byDay.get(day).get('first').state,'done');
  assert.equal(byDay.get(day).get('second').state,'pending');
  assert.equal(byDay.get(day).get('third'),undefined);
  assert.equal(byDay.get(week[2]).size,0);
  assert.equal(byDay.get(week[6]).get('first').state,'started');
  assert.equal(ongoing.size,1);
  assert.equal(progress(video).count,2);
  assert.equal(progress(video).goal,8);
  assert.equal(progress({...video,items:[{goal:4,views:Array(8)},{goal:4}]}).credited,4);
  for(const [count,expired,state] of [[0,false,'pending'],[2,false,'started'],[4,false,'done'],[3,true,'missing'],[6,true,'done']])
    assert.equal(videoState(count,4,expired),state);
  const review={...base,id:'copy',reissued:true,start:day,due_at:week[5]+'T12:00Z',items:[{...item,review:2,retried:1}]};
  const daily={...base,id:'daily',daily:true,practice:day,history:{[week[0]]:{done:true,activities:[item]}}};
  const mixed=schedule([submitted,review,{...review,id:'again'},daily],week,now).byDay;
  assert.equal(mixed.get(day).size,1);
  assert.equal(mixed.get(day).get('first').entries.length,4);
  assert.equal(mixed.get(day).get('first').state,'started');
  assert.equal(mixed.get(week[0]).get('first').state,'done');
  assert.equal(mixed.get(week[2]).size,0);
  assert.equal(groups([{...item,group:'word'},{...item,id:'2',group:'sentence'},...video.items]).length,4);
  console.log('PASS KST dates, weekly/monthly grids, combined state, multi-video counts, same-name IDs, daily history and reissues');
}finally{await server.close();}
