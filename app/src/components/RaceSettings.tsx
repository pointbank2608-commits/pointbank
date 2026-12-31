import {areaItems,gear,defaults,type Rules} from '../lib/itemRace'
import './item-race.css'

export default function RaceSettings({value,onChange,timed}:{timed?:boolean;value?:Rules;onChange:(v?:Rules)=>void}){
  const rules={...defaults,...value}
  function row<K extends keyof Rules>(title:string,key:K,choices:[Rules[K],string][]){
    return <div className="ps-row" role="group" aria-label={title}><span>{title}</span>
      <div className="ps-options">{choices.map(([v,label])=><button key={label} type="button"
        aria-pressed={rules[key]===v} onClick={()=>onChange({...rules,[key]:v})}>{label}</button>)}</div>
    </div>
  }
  return <>
    <div className="ps-row" role="group" aria-label="경기 방식"><span>경기 방식</span>
      <div className="ps-options">
        <button type="button" aria-pressed={!value} onClick={()=>onChange()}>스피드전</button>
        <button type="button" aria-pressed={!!value} onClick={()=>onChange(rules)}>아이템전</button>
      </div>
    </div>
    {!!value&&<>
      <p>정답마다 {rules.catchup==='off'?'1초':rules.catchup==='high'?'0.7~1.6초':'0.8~1.4초'} 가속 · {rules.combo}연속 정답에 룰렛! 지급 후 정답 4개를 모아도 받아요. 아이템이 꽉 차면 추가 가속해요.</p>
      <details className="bay-config"><summary>아이템 설정　{rules.slots}칸 · 자동 방어 {rules.auto?'켜짐':'꺼짐'}</summary>
        {row('연속 정답','combo',[[1,'1개'],[2,'2개'],[3,'3개'],[4,'4개']])}
        {row('보관','slots',[[1,'1칸'],[2,'2칸']])}
        {row('역전 보정','catchup',[['off','끄기'],['normal','보통'],['high','강하게']])}
        {rules.catchup!=='off'&&<p>순위가 낮고 선두와 멀수록 더 빠르고 오래 가속해요. 강한 아이템도 더 자주 나와요.</p>}
        {row('자동 방어','auto',[[true,'켜기'],[false,'끄기']])}
        {row('아이템 효과음','sound',[[true,'켜기'],[false,'끄기']])}
        <div className="bay-guide"><strong>전체 공격 · 우리 팀 제외</strong>
          {areaItems.map(id=><p key={id}>{gear[id][0]}　{gear[id][1]}</p>)}
        </div>
        <p>팀원은 각자 아이템을 얻고 팀 카트 한 대를 함께 움직여요. 방패는 팀 전체를 보호해요. {timed?'경기 종료 시점의 주행 거리로 순위를 매겨요.':'마지막 문제 뒤 약 6초간 달려서 주행 거리로 순위를 매겨요.'} 퀴즈 점수는 따로 집계해요.</p>
      </details>
    </>}
  </>
}