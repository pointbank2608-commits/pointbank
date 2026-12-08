import { useState, type FormEvent } from 'react';
import { supabase } from '../../lib/supabase';

type Item = { key: string; text: string; evidence: string[] };
type Answer = { days: number; asOf: string; attributionNote?: string; items: Item[] };
type Exchange = { question: string; answer: Answer };

const sources = [
  ['Google Analytics', 'https://support.google.com/analytics/answer/9327974?hl=en'],
  ['Amplitude', 'https://amplitude.com/docs/analytics/charts/funnel-analysis/funnel-analysis-interpret'],
  ['Microsoft', 'https://exp-platform.com/Documents/2017-08%20KDDMetricInterpretationPitfalls.pdf'],
];

function history(exchanges: Exchange[]) {
  return exchanges.slice(-4).flatMap(({question,answer})=>[
    {role:'user',content:question},
    {role:'assistant',content:answer.items.map(i=>i.text+' ('+i.evidence.join(' / ')+')').join('\n').slice(0,3500)},
  ]);
}

export default function TrafficAdvisor({days,en}:{days:number;en:boolean}) {
  const tr = (ko:string,eng:string)=>en?eng:ko;
  const [exchanges,setExchanges] = useState<Exchange[]>([]);
  const [question,setQuestion] = useState('');
  const [pending,setPending] = useState(false);
  const [error,setError] = useState('');
  const suggestedQuestion = tr('가입으로 이어지지 않는 이유를 확인하려면 무엇부터 볼까요?',
    'What should I check first to understand why visitors are not signing up?');
  const heading: Record<string,string> = {
    strength:tr('강점','Strength'), weakness:tr('약점','Weakness'), bottleneck:tr('우선 확인할 병목','Priority bottleneck'),
    experiment:tr('먼저 해볼 실험','First experiment'),
  };
  const initial = tr('선택한 기간의 강점·약점과 병목을 분석하고 우선할 실험을 제안해 줘.',
    'Analyze strengths, weaknesses and bottlenecks for this period and recommend a first experiment.');
  async function ask(text:string) {
    if (pending) return;
    setPending(true);
    setError('');
    try {
      const {data,error:failure} = await supabase.functions.invoke<Answer>('traffic-advisor',{
        body:{days,language:en?'en':'ko',question:text,history:history(exchanges)},
      });
      if (failure || data?.days!==days || !data.items?.length) throw failure ?? Error('invalid response');
      setExchanges(prev=>[...prev,{question:text || initial,answer:data}]);
      setQuestion('');
    } catch (err) {
      const response = err instanceof Error && 'context' in err ? err.context : null;
      const code = response instanceof Response ? (await response.json().catch(()=>null))?.error : '';
      setError(code==='report_too_large' ? tr('게시물 집계가 한 번에 분석할 수 있는 분량을 넘었습니다.','The report exceeds the analysis capacity.') :
        code==='not_configured' ? tr('운영 AI 연결 설정을 확인해 주세요.','Check the AI service configuration.') :
        tr('AI 답변을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.','Could not load the AI response. Please try again.'));
    } finally {setPending(false);}
  }
  function submit(e:FormEvent) {
    e.preventDefault();
    if (question.trim()) void ask(question.trim());
  }
  return <section aria-labelledby="traffic-advice-heading" className="space-y-4 rounded-2xl border border-outline-variant bg-white p-5 shadow-card">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 id="traffic-advice-heading" className="text-xl font-bold">{tr('AI 마케팅 피드백','AI marketing feedback')}</h2>
      <span className="text-sm text-on-surface-variant">{days===1?tr('오늘','Today'):tr('최근 '+days+'일','Last '+days+' days')}</span>
    </div>
    {!exchanges.some(e=>e.answer.items.some(i=>i.key==='strength')) && <button type="button" disabled={pending} onClick={()=>void ask('')}
      className="rounded-lg bg-primary px-4 py-2 font-semibold text-white disabled:opacity-50">{tr('강점·병목 분석하기','Analyze strengths and bottlenecks')}</button>}
    {exchanges.map(({question:q,answer},i)=><article key={i} className="space-y-2 border-t pt-3">
      <p className="font-semibold">{q}</p>
      <p className="text-xs text-on-surface-variant">{tr('집계 기준','Metrics as of')} {new Date(answer.asOf).toLocaleString(en?'en-GB':'ko-KR',{timeZone:'Asia/Seoul'})} KST</p>
      {answer.attributionNote && i===0 && <p className="rounded-lg border border-outline-variant p-3 text-sm">{answer.attributionNote}</p>}
      <div className={answer.items.length>1?'grid gap-3 md:grid-cols-2':'space-y-2'}>
        {answer.items.map(item=><div key={item.key} className="space-y-2 rounded-lg bg-surface-container-low p-3 text-sm">
          {heading[item.key] && <h3 className="font-bold">{heading[item.key]}</h3>}
          <p className="whitespace-pre-wrap break-words">{item.text}</p>
          <details><summary className="cursor-pointer text-primary">{tr('근거 수치','Supporting metrics')}</summary>
            <ul className="mt-2 list-disc space-y-1 pl-5">{item.evidence.map(f=><li key={f}>{f}</li>)}</ul></details>
        </div>)}
      </div>
    </article>)}
    <form onSubmit={submit} className="space-y-2">
      <div className="flex flex-wrap items-baseline gap-x-3">
        <label htmlFor="traffic-advisor-question" className="font-semibold">{tr('데이터에 대해 질문하기','Ask about these results')}</label>
        {!question && !pending && <span id="traffic-advisor-tab-hint" className="text-xs text-on-surface-variant">
          {tr('Tab으로 예상 질문 입력','Press Tab to use the suggested question')}
        </span>}
      </div>
      <textarea id="traffic-advisor-question" rows={2} maxLength={1000} value={question} onChange={e=>setQuestion(e.target.value)}
        placeholder={suggestedQuestion} aria-describedby={!question && !pending ? 'traffic-advisor-tab-hint' : undefined}
        onKeyDown={e=>{
          if (e.key !== 'Tab' || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey || e.nativeEvent.isComposing || e.currentTarget.value) return;
          e.preventDefault();
          setQuestion(suggestedQuestion);
        }}
        className="w-full rounded-lg border border-outline-variant p-3 text-sm" disabled={pending}/>
      <button type="submit" disabled={pending || !question.trim()} className="rounded-lg border px-4 py-2 font-semibold disabled:opacity-50">{tr('질문 보내기','Send question')}</button>
      {pending && <span role="status" className="ml-2 text-sm">{tr('집계 데이터를 분석하고 있어요…','Analyzing the metrics…')}</span>}
      {error && <p role="alert" className="text-sm text-error">{error}</p>}
    </form>
    <details className="text-sm text-on-surface-variant"><summary className="cursor-pointer">{tr('분석 방법과 출처','Method and sources')}</summary>
      <p className="mt-2">{tr('체험을 거친 경로와 전체 가입 경로를 따로 보고, 채널·게시물마다 몇 명 중 몇 명이 다음 단계로 갔는지 비교합니다. 병목 원인은 가설로 제시하고, 비교 대상과 성공 지표를 정해 실험을 제안합니다.',
        'The analysis separates the demo path from overall acquisition, compares counts and rates by channel and post, and proposes a control and success metric for testing each hypothesis.')}</p>
      <div className="mt-2 flex flex-wrap gap-4">{sources.map(([name,href])=><a key={name} href={href} target="_blank" rel="noreferrer" className="text-primary underline">{name}</a>)}</div>
      <p className="mt-2">{tr('질문할 때 최신 집계와 최근 네 번의 문답을 사용합니다. 기간을 바꾸거나 화면을 나가면 대화가 초기화됩니다.',
        'Each question uses fresh metrics and the last four exchanges. Changing the period or leaving this page resets the chat.')}</p>
    </details>
  </section>;
}
