// Run synchronously from the existing Start click. A platform may still require
// a tap on the speaker, so never treat this as proof of audible playback.
export function prepareListening(){
  try {
    const synth=window.speechSynthesis;
    synth?.getVoices();
    if(synth?.paused) synth.resume();
  } catch { /* A missing voice service is handled by the playback attempt. */ }
}

export function preloadWord(url?:string){
  if(!url || typeof Audio==='undefined') return;
  const audio=new Audio();
  audio.preload='auto';
  audio.src=url;
  return ()=>{audio.removeAttribute('src');};
}
