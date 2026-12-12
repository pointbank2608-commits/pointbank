import { judgeSpeech, type SpeechEvidence } from './speechAssessment';
type Result = ArrayLike<{transcript:string; confidence?:number}> & {isFinal?:boolean};
type Engine = {lang:string; continuous:boolean; interimResults:boolean; onresult:((e:{results:ArrayLike<Result>})=>void)|null;
  onerror:((e:{error:string})=>void)|null; onend:(()=>void)|null; start():void;stop():void;abort():void};
export type UtteranceCheck = 'matched' | 'different' | 'unrecognized' | 'unavailable';
export function checkEvidence(expected:string, accepted:string[], evidence:SpeechEvidence):UtteranceCheck {
  return ({correct:'matched',wrong:'different',review:'unrecognized',ungraded:'unavailable'} as const)[judgeSpeech(expected,accepted,evidence)];
}
export function listenForSpeech(onResult:(value:Pick<SpeechEvidence,'state'|'heard'|'confidence'>)=>void) {
  const browser=window as Window & {SpeechRecognition?:new()=>Engine;webkitSpeechRecognition?:new()=>Engine};
  const Constructor=browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
  if (!Constructor) return null;
  let active=true, received=false, speech:Engine|undefined;
  try {
    speech=new Constructor();
    speech.lang='en-US'; speech.continuous=true; speech.interimResults=false;
    speech.onresult=({results})=>{
      const final=Array.from(results).filter(r=>r.isFinal!==false && r[0]?.transcript.trim());
      if (!active || !final.length) return;
      received=true;
      const confidence=final.map(r=>r[0].confidence);
      onResult({state:'result',heard:final.map(r=>r[0].transcript).join(' ').trim().slice(0,1000),
        confidence:confidence.every(n=>typeof n==='number' && n>0 && n<=1)?Math.min(...confidence as number[]):null});
    };
    speech.onerror=({error})=>{if(active){active=false;onResult({state:error==='no-speech'?'silent':'error',heard:'',confidence:null});}};
    speech.onend=()=>{if(active && !received) onResult({state:'silent',heard:'',confidence:null}); active=false;};
    speech.start();
    const engine=speech;
    let timeout:number|undefined;
    function abort() {
      window.clearTimeout(timeout);
      active=false;
      try {engine.abort();} catch {/* Already ended. */}
    }
    return {
      stop() {
        if (!active || timeout!==undefined) return;
        // Bound late final events without delaying submission of a saved recording.
        timeout=window.setTimeout(abort,1500);
        try {engine.stop();} catch {abort();}
      },
      abort
    };
  } catch {active=false;try{speech?.abort();}catch{/* Unavailable. */}return null;}
}
