(()=>{
// Both views receive only render data from their own parent, never a token.
let snapshot, startTime, painted=false, lastTime=-Infinity
const driver=location.search==='?driver'
document.querySelector('canvas').addEventListener('webglcontextlost',()=>parent.postMessage('track-error',location.origin))
function renderRaceFrame(time){
  if (!snapshot) return
  if(driver&&time-lastTime<32){requestAnimationFrame(renderRaceFrame);return}
  lastTime=time
  const elapsed = time - startTime
  try { drawWorld(snapshot, !driver, time / 1000, Math.min(1, Math.max(0, elapsed / snapshot.ms)), snapshot.pick??null) } catch { parent.postMessage("track-error",location.origin);return }
  if(!painted){parent.postMessage("track-painted",location.origin);painted=true}
  requestAnimationFrame(renderRaceFrame)
}
addEventListener('message', e => {
  if(e.origin !== location.origin || e.source !== parent || e.data?.game !== 'race') return
  if(typeof cars === "undefined"||!Array.isArray(e.data.players)||!e.data.players.length){parent.postMessage("track-error",location.origin);return}
  const first = !snapshot
  const sameQuestion=driver&&snapshot?.phase==='ask'&&e.data.phase==='ask'&&snapshot.q===e.data.q
  const sameReveal=driver&&snapshot?.phase==='reveal'&&e.data.phase==='reveal'&&snapshot.q===e.data.q
  const revealFrom=sameReveal?snapshot.revealFrom:driver&&snapshot?.phase==='ask'&&snapshot.q===e.data.q
    ? Math.min(84,84*(performance.now()-startTime)/snapshot.ms):84
  snapshot = e.data
  snapshot.revealFrom=revealFrom
  if(!sameReveal&&(!sameQuestion||Math.abs(performance.now()-startTime-snapshot.elapsed)>350)){
    startTime = performance.now() - snapshot.elapsed
  }
  for(const k of cars){
    k.u.visible = false
    const id = 'tag'+k.i
    const player = snapshot.players.find(p => p.i === k.i)
    let label = document.getElementById(id)
    if(!player||driver){label?.remove();continue}
    if(!label){
      label = document.createElement('span')
      label.id = id
      document.body.append(label)
    }
    label.textContent = player.rank+'위 '+player.name+(player.boost?' 🚀':'')
  }
  if(first) requestAnimationFrame(renderRaceFrame)
})
})()
