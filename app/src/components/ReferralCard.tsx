import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { useReferral } from '../lib/referrals';

export default function ReferralCard({referral}:{referral:ReturnType<typeof useReferral>}) {
  const {i18n}=useTranslation();
  const l=(ko:string,en:string)=>i18n.language.startsWith('en')?en:ko;
  const money=(n:number)=>l(n.toLocaleString('ko-KR')+'원','₩'+n.toLocaleString('en-US'));
  const [feedback,setFeedback]=useState('');
  const {info,failed,retry}=referral;
  if (failed) return <button type="button" className="text-primary underline" onClick={retry}>
    {l('추천 정보 다시 불러오기','Retry loading referrals')}</button>;
  if (!info) return null;
  const url='https://classddak.com/refer/'+info.code;
  async function copy(value:string) {
    try { await navigator.clipboard.writeText(value); setFeedback(l('복사했어요.','Copied.')); }
    catch { setFeedback(l('아래 링크나 코드를 직접 선택해 복사해 주세요.','Select the link or code to copy it.')); }
  }
  async function share() {
    try { await navigator.share({url,title:l('수업뚝딱','Classddak'),text:l(
      '이 링크로 새 학원을 만들면 수업뚝딱을 21일 무료로 쓸 수 있어요. 첫 구독 결제 시 추천 학원에 5,000원이 적립돼요.',
      'Try Classddak free for 21 days. Your first subscription payment earns the referring academy ₩5,000.')}); }
    catch(e) { if(!(e instanceof Error && e.name==='AbortError')) await copy(url); }
  }
  const labels={earn:l('추천 적립','Reward'),reverse:l('적립 취소','Reversal'),spend:l('정기결제 사용','Renewal'),restore:l('사용액 복원','Restored')};
  const button='rounded-full border border-outline-variant bg-white px-4 py-2 text-sm font-bold text-primary';
  return <section id="referrals" className="space-y-4 rounded-2xl bg-white p-5 text-deep-navy shadow-card">
    <div className="flex flex-wrap items-center gap-2">
      <span aria-hidden="true" className="material-symbols-outlined text-primary">redeem</span>
      <h3 className="text-lg font-bold">{l('친구 선생님 추천하기','Refer a teacher')}</h3>
      {info.bonus && <span className="rounded-full bg-primary-fixed px-3 py-1 text-xs font-bold">{l('가입 혜택 7일 적용 완료','7 bonus days applied')}</span>}
    </div>
    <p className="text-sm leading-relaxed">{l('친구가 새 학원을 만들면 14일에 7일을 더해 총 21일 무료로 이용해요. 친구가 처음 구독료를 결제하면 우리 학원에 5,000원이 쌓여요.',
      'A new academy gets 21 free days instead of 14. Its first subscription payment earns your academy ₩5,000.')}</p>
    <div className="space-y-2 rounded-xl bg-primary/5 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <strong className="select-all font-mono text-lg tracking-wider">{info.code}</strong>
        <button type="button" className={button} onClick={()=>void copy(info.code)}>{l('코드 복사','Copy code')}</button>
      </div>
      <p className="select-all break-all text-sm">{url}</p>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="rounded-full bg-primary px-4 py-2 text-sm font-bold text-white" onClick={()=>void copy(url)}>{l('추천 링크 복사','Copy referral link')}</button>
        {typeof navigator.share==='function' && <button type="button" className={button} onClick={()=>void share()}>{l('공유하기','Share')}</button>}
        <span role="status" className="text-sm">{feedback}</span>
      </div>
    </div>
    <dl className="flex flex-wrap gap-x-8 gap-y-3 text-sm">
      <div><dt>{l('내 추천 가입','My signups')}</dt><dd className="text-lg font-bold">{info.joined}</dd></div>
      <div><dt>{l('내 추천으로 적립','My rewards')}</dt><dd className="text-lg font-bold">{money(info.earned)}</dd></div>
      {info.balance!==null && <div><dt>{l('우리 학원 잔액','Academy balance')}</dt><dd className="text-lg font-bold text-primary">{money(info.balance)}</dd></div>}
    </dl>
    <p className="text-sm text-on-surface-variant">{l(
      '같은 학원 선생님 초대에는 적용되지 않아요. 매월 정기결제에서 5,000원씩 자동으로 사용하고 남은 금액은 이월해요. 첫 결제를 전액 취소하면 적립도 취소돼요.',
      'Inviting staff into the same academy does not qualify. ₩5,000 is applied per scheduled monthly charge. Unused credit rolls over. A full refund reverses the reward.')}</p>
    {!!info.entries?.length && <details>
      <summary className="cursor-pointer text-sm font-bold text-primary">{l('적립금 내역 · 최근 20건','Recent credit activity · last 20')}</summary>
      {info.entries.map((entry,i)=><div className="flex flex-wrap justify-between gap-2 border-b border-outline-variant/40 py-2 text-sm" key={i}>
        <time>{new Date(entry.created_at).toLocaleDateString(i18n.language,{timeZone:'Asia/Seoul'})}</time>
        <span>{labels[entry.kind]}</span><b>{entry.amount>0?'+':''}{money(entry.amount)}</b>
      </div>)}
    </details>}
  </section>;
}
