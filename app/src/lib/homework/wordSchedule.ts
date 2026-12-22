import {week,weekday} from './issueSchedule';

export type WordOptions={fixed?:boolean; fixedStart?:string; fixedWeek?:number[]; fixedCount?:number; fixedReview?:boolean; customWeek?:boolean};

// Input and output are Seoul civil dates. UTC arithmetic keeps the device zone out of the calculation.
export function studyDates(start:string, days:number, weekdays:number[]){
  const dates:string[]=[];
  const first=Date.parse(start+'T00:00:00Z');
  if(!Number.isFinite(first)||days>5000||!week.some(n=>weekdays.includes(n)))return dates;
  for(let i=0;dates.length<days;i++){
    const day=new Date(first+i*86400000).toISOString().slice(0,10);
    if(weekdays.includes(weekday(day)))dates.push(day);
  }
  return dates;
}
export function wordSchedule(form:WordOptions,total:number,today:string,en:boolean){
  const start=form.fixedStart??today, weekdays=form.fixedWeek??week;
  const count=form.fixedCount??10, review=form.fixedReview!==false;
  const issue=!Number.isInteger(count)||count<1||count>100?
    (en?'Enter 1–100 new words per day.':'하루 새 단어는 1~100 사이의 정수로 입력해 주세요.'):
    count>total?(en?'Select more words or reduce the daily count.':'하루 새 단어 수가 선택한 단어 수보다 많아요. 수량을 줄여 주세요.'):
    start<today?(en?'Choose today or later.':'오늘 이후의 시작일을 선택해 주세요.'):
    !weekdays.length?(en?'Choose a study day.':'학습할 요일을 한 개 이상 선택해 주세요.'):
    total>5000?(en?'Choose at most 5,000 words.':'단어를 5,000개 이하로 선택해 주세요.'):'';
  const dates=issue?[]:studyDates(start,Math.ceil(total/count),weekdays);
  return {issue,dates,count,total,spec:{start,end:dates.at(-1)??'',weekdays,review}};
}
