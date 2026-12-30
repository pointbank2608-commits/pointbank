import {supabase} from './supabase'

export type RemoteView={
 step:number; seat:number; hero?:number|null; points:number; turn:number; total:number; coinGoal?:number;
 phase:string; prompt:string; buttons:string[]
}
export type Packet=
 | {type:'hello';device:string}
 | {type:'press';device:string;step:number;index:number}
 | {type:'view';device:string;view?:RemoteView;busy?:boolean;closed?:boolean}

export function randomTicket(){
 return Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('')
}

// One short-lived invitation per seat. No lesson records, names or account
// identifiers are part of the invitation. Rejoins keep the existing seat.
export function seatChannel(ticket:string,onMessage:(p:Packet)=>void,status:(online:boolean)=>void){
 const channel=supabase.channel('village-'+ticket)
 let disposed=false,online=false
 channel.on('broadcast',{event:'board'},({payload})=>{
  if(!disposed&&typeof payload?.device==='string'&&/^[0-9a-f]{32}$/.test(payload.device))onMessage(payload)
 }).subscribe(s=>{
  online=s==='SUBSCRIBED'
  if(!disposed)status(online)
 })
 return {
  send(payload:Packet){
   if(online&&!disposed)void channel.send({type:'broadcast',event:'board',payload}).catch(()=>{})
  },
  close(){disposed=true;void supabase.removeChannel(channel)}
 }
}
