import { MAX_YOUTUBE_WATCH_VIEWS } from './types';
import { formatHomeworkDeadline } from './deadline';

export type IssueDays = { start: string; end: string; weekdays: number[]; review?:boolean };
export type IssueSettings = {
  start?:string; end?:string; weekdays?:number[];
  totalViews?:number; dailyCap?:number; dailyViews?:number;
};
export const week = [1,2,3,4,5,6,7];
export const weekday = (day:string) => new Date(day+'T00:00:00Z').getUTCDay() || 7;
export const matchesIssueDay = (spec:IssueDays | undefined,day:string) =>
  !spec || (day>=spec.start && day<=spec.end && spec.weekdays.includes(weekday(day)));
const daysBetween = (a:string,b:string) => Math.floor((Date.parse(b)-Date.parse(a))/86400000)+1;
export function issueCount({start,end,weekdays}:IssueDays) {
  const days=daysBetween(start,end);
  if(!Number.isFinite(days)||days<=0) return 0;
  const first=weekday(start);
  return week.filter(d=>weekdays.includes(d)).reduce((n,d)=>n+Math.floor(days/7)+Number((d-first+7)%7<days%7),0);
}
export function issueSettings(input:IssueSettings, daily:boolean, due:string, today:string, videos:number,en:boolean) {
  const l=(ko:string,eng:string)=>en?eng:ko;
  const spec={start:(input.start??today).slice(0,10),end:(input.end??'').slice(0,10),weekdays:input.weekdays??week.slice(0,5)};
  const count=issueCount(spec);
  const goal=(daily?input.dailyViews:input.totalViews)??1;
  const cap=daily?goal:input.dailyCap??1;
  const remaining=daysBetween(today,due.slice(0,10));
  const dateError=daily ?
    !spec.start||!spec.end ? l('숙제 발행 기간을 선택해 주세요.','Choose an issue period.')
    : spec.start<today ? l('오늘 이후의 시작일을 선택해 주세요.','Choose today or a later start date.')
    : spec.end<spec.start ? l('종료일은 시작일과 같거나 이후여야 해요.','End date cannot precede start date.') : ''
    : !due ? l('숙제 마감일을 선택해 주세요.','Choose a deadline.')
    : !(remaining>0) ? l('오늘 이후의 마감일을 선택해 주세요.','Choose today or a later deadline.') : '';
  const dayError=!daily?'':!spec.weekdays.length ? l('발행할 요일을 한 개 이상 선택해 주세요.','Choose at least one weekday.')
    : !dateError&&!count ? l('선택한 기간에 해당하는 요일이 없어요.','No selected weekday falls in this period.') : '';
  const videoError=!videos?'': ![goal,cap].every(n=>Number.isInteger(n)&&n>=1&&n<=MAX_YOUTUBE_WATCH_VIEWS)||cap>goal
    ? l('영상 시청 횟수를 확인해 주세요.','Check the viewing counts.')
    : !daily&&!dateError&&remaining*cap<goal ?
      l(`현재 설정으로는 마감일까지 최대 ${remaining*cap}회 시청할 수 있어요. 마감일을 연장하거나 하루 최대 시청 횟수를 늘려 주세요.`,
        `Only ${remaining*cap} views are possible. Extend the deadline or raise the daily limit.`) : '';
  const issue=dateError||dayError||videoError;
  const date=formatHomeworkDeadline(due,en?'en':'ko');
  const guide=(study:string)=>{
    if(issue) return '';
    const learn=study||l('선택한 활동','the selected activities');
    if(daily) return l(`선택한 요일에 같은 숙제를 총 ${count}번 발행해요. `+(videos?
      `발행일마다 ${study?study+' 학습과 함께 ':''}영상 한 편당 ${goal}회씩 시청해요.`:`매번 ${learn} 학습을 진행해요.`),
      `Issued ${count} times. Each day: ${study||(!videos?learn:'')}${videos?(study?', ':'')+goal+' views per video':''}.`);
    return l(`숙제 1건을 발행해요. ${date}까지 `+(videos?
      `${study?study+' 학습과 ':''}영상 한 편당 총 ${goal}회 시청을 완료해요. 하루 최대 ${cap}회까지 시청할 수 있어요.`:`${learn} 학습을 완료하면 돼요.`),
      `One assignment due ${date}. ${study||(!videos?learn:'')}${videos?(study?', ':'')+goal+' views per video, up to '+cap+' per day':''}.`);
  };
  return {spec,goal,cap,count,issue,dateError,dayError,videoError,guide};
}
