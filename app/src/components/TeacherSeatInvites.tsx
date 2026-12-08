import {useEffect,useState} from 'react';
import {useTranslation} from 'react-i18next';
import {Link} from 'react-router-dom';
import {supabase} from '../lib/supabase';

type Invite={id:string;email:string;expires:string};
export default function TeacherSeatInvites(){
  const en=useTranslation().i18n.language.startsWith('en');
  const [email,setEmail]=useState(''),[invites,setInvites]=useState<Invite[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState(false);
  async function manage(action:string,id?:string){
    setBusy(true);setError(false);
    try{
      const {data,error}=await supabase.rpc('manage_teacher_seat_invites',{p_action:action,p_email:action==='invite'?email:null,p_id:id??null});
      if(error)throw error;
      setInvites(data);if(action==='invite')setEmail('');
    }catch{setError(true);}finally{setBusy(false);}
  }
  useEffect(()=>{void manage('list');},[]);
  return <section className="space-y-3 rounded-xl bg-white p-5 shadow-card">
    <h3 className="font-bold">{en?'Invite a teacher':'선생님 초대'}</h3>
    <p>{en?'Invited teachers share this academy’s homework seats. Only the owner manages payments.':'초대 선생님은 별도 계정으로 학원의 숙제 자리를 함께 씁니다. 결제는 원장만 할 수 있습니다.'}</p>
    <Link className="underline" to="/settings/billing">{en?'Manage teacher seats and billing':'선생님 자리 및 결제 관리'}</Link>
    <form className="flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();void manage('invite');}}>
      <label>{en?'Teacher email':'초대할 이메일'} <input type="email" required value={email} onChange={e=>setEmail(e.target.value)} className="rounded border p-2"/></label>
      <button disabled={busy} className="rounded border px-3">{en?'Create invitation code':'초대 코드 발급'}</button></form>
    {invites.length>0&&<p>{en?'Share the code directly. Sign in with the invited email, then select Join with an invitation during setup.':'아래 코드를 선생님께 전달해 주세요. 선생님은 초대받은 이메일로 로그인한 뒤, 학원 만들기 전에 ‘초대 코드로 합류’를 선택하면 됩니다.'}</p>}
    {invites.map(i=><div className="flex flex-wrap gap-2" key={i.id}><strong>{i.email}</strong>
      <code className="select-all">{i.id}</code><span>{en?'Expires':'만료'} {new Date(i.expires).toLocaleDateString()}</span>
      <button type="button" disabled={busy} onClick={()=>void manage('revoke',i.id)}>{en?'Revoke':'초대 취소'}</button></div>)}
    {error&&<p role="alert">{en?'Could not load or update invitations.':'초대를 불러오거나 변경하지 못했습니다.'}</p>}
  </section>;
}
