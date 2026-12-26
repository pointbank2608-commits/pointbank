(()=>{
// Only the host's sanitized race snapshot is sent to this frame.
let snapshot, startTime, painted=false
function renderRaceFrame(time){
  if (!snapshot) return
  const elapsed = time - startTime
  try { drawWorld(snapshot, true, time / 1000, Math.min(1, Math.max(0, elapsed / snapshot.ms)), null) } catch { parent.postMessage("track-error",location.origin);return }
  if(!painted){parent.postMessage("track-painted",location.origin);painted=true}
  requestAnimationFrame(renderRaceFrame)
}
addEventListener('message', e => {
  if(e.origin !== location.origin || e.source !== parent || e.data?.game !== 'race') return
  if(typeof cars === "undefined"){parent.postMessage("track-error",location.origin);return}
  const first = !snapshot
  snapshot = e.data
  startTime = performance.now() - snapshot.elapsed
  for(const k of cars){
    k.u.visible = false
    const id = 'tag'+k.i
    const player = snapshot.players.find(p => p.i === k.i)
    let label = document.getElementById(id)
    if(!player){label?.remove();continue}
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
