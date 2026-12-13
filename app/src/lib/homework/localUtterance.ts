import { judgeSpeech, type SpeechEvidence } from './speechAssessment';
type Result = ArrayLike<{transcript:string; confidence?:number}> & {isFinal?:boolean};
type Engine = {lang:string; continuous:boolean; interimResults:boolean; onresult:((e:{results:ArrayLike<Result>})=>void)|null;
  onerror:((e:{error:string})=>void)|null; onend:(()=>void)|null; start():void;stop():void;abort():void};
export type UtteranceCheck = 'matched' | 'different' | 'unrecognized' | 'unavailable';
export function checkEvidence(expected:string, accepted:string[], evidence:SpeechEvidence):UtteranceCheck {
  return ({correct:'matched',wrong:'different',review:'unrecognized',ungraded:'unavailable'} as const)[judgeSpeech(expected,accepted,evidence)];
}
export function listenForSpeech(onResult:(value:Pick<SpeechEvidence,'state'|'heard'|'confidence'|'reason'>)=>void) {
  const browser=window as Window & {SpeechRecognition?:new()=>Engine;webkitSpeechRecognition?:new()=>Engine};
  const Constructor=browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
  if (!Constructor) return null;
  let active=true, speech:Engine|undefined;
  let latest:Pick<SpeechEvidence,'heard'|'confidence'>|undefined;
  let timeout:number|undefined;
  let resolve!:()=>void;
  const finished = new Promise<void>(done=>{resolve=done;});
  function finish() {
    if (!active) return;
    active=false;
    window.clearTimeout(timeout);
    if (speech) {
      speech.onresult=null;
      speech.onerror=null;
      speech.onend=null;
    }
    resolve();
  }
  function abort() {
    finish();
    try {speech?.abort();} catch {/* Already ended. */}
  }
  try {
    speech=new Constructor();
    speech.lang='en-US'; speech.continuous=true; speech.interimResults=false;
    speech.onresult=({results})=>{
      if (!active) return;
      // resultIndex marks the first change in a cumulative snapshot. Replace
      // the transcript, preserving distinct final segments with the same words.
      const final=Array.from(results).filter(r=>r.isFinal!==false && r[0]?.transcript.trim());
      if (!final.length) return;
      const heard=final.map(r=>r[0].transcript).join(' ').trim().slice(0,1000);
      const scores=final.map(r=>r[0].confidence);
      const confidence=scores.every(n=>typeof n==='number' && n>0 && n<=1)?Math.min(...scores as number[]):null;
      if (latest?.heard===heard && latest.confidence===confidence) return;
      latest={heard,confidence};
      onResult({state:'result',...latest});
    };
    speech.onerror=({error})=>{
      if (!active) return;
      finish();
      if (latest && error==='no-speech') return;
      onResult({reason:error==='network'?'network':error==='not-allowed'?'denied':error==='no-speech'?'silent':'service',state:error==='no-speech'?'silent':'error',heard:'',confidence:null});
    };
    speech.onend=()=>{
      if (!active) return;
      finish();
      if (!latest) onResult({reason:'silent',state:'silent',heard:'',confidence:null});
    };
    speech.start();
    const engine=speech;
    return {
      finished,
      stop() {
        if (!active || timeout!==undefined) return;
        // Bound the wait for any last
        // final result before the take is submitted, even if onend never fires.
        timeout=window.setTimeout(abort,1500);
        try {engine.stop();} catch {abort();}
      },
      abort
    };
  } catch {abort();return null;}
}
