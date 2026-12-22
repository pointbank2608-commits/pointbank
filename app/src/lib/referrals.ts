import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { useAuth } from '../context/AuthContext';

type Entry = {kind:'earn'|'reverse'|'spend'|'restore'; amount:number; created_at:string};
type Referral = {
  code:string; joined:number; earned:number; bonus:boolean;
  balance:number|null; nextCredit:number|null; entries:Entry[]|null;
};
export function useReferral(userId?:string) {
  const [state,setState]=useState<{id:string;info:Referral|null;failed:boolean}>();
  const [revision,retry]=useState(0);
  useEffect(()=>{
    if (!userId) return;
    let active=true;
    void supabase.rpc('my_referral').then(({data,error})=>{
      if (active) setState({id:userId,info:data as Referral|null,failed:!!error});
    });
    return ()=>{active=false;};
  },[userId,revision]);
  return {info:state?.id===userId ? state?.info : null, failed:state?.id===userId && state?.failed, retry:()=>retry(n=>n+1)};
}

export function useRenewalDiscount(active=true) {
  const {academy,profile}=useAuth();
  const enabled=active && profile?.role==='owner' && academy?.plan_status==='active' && !!academy.next_billing_at;
  const {info}=useReferral(enabled ? profile.id : undefined);
  return info?.nextCredit ?? 0;
}
