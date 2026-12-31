(()=>{
// Both views receive only render data from their own parent, never a token.
let snapshot, painted=false, lastTime=-Infinity
const driver=location.search==='?driver'
document.querySelector('canvas').addEventListener('webglcontextlost',()=>parent.postMessage('track-error',location.origin))
function renderRaceFrame(time){
  if (!snapshot) return
  if(snapshot.frozen){requestAnimationFrame(renderRaceFrame);return}
  if(driver&&time-lastTime<32){requestAnimationFrame(renderRaceFrame);return}
  lastTime=time
  try { drawWorld(snapshot, !driver, time / 1000, snapshot.pick??null) } catch { parent.postMessage("track-error",location.origin);return }
  if(!painted){parent.postMessage("track-painted",location.origin);painted=true}
  requestAnimationFrame(renderRaceFrame)
}
addEventListener('message', e => {
  if(e.origin !== location.origin || e.source !== parent || e.data?.game !== 'race') return
  if(typeof cars === "undefined"||!Array.isArray(e.data.players)||!e.data.players.length){parent.postMessage("track-error",location.origin);return}
  const first = !snapshot
  if(driver&&e.data.items&&!snapshot?.items){try{bay.portraits()}catch{resize()}}
  snapshot = e.data
  snapshot.receivedAt=performance.now()
  for(const k of cars){
    k.u.visible = false
    if(k.bay)k.bay.u.visible=false
    const id = 'tag'+k.i
    const player = snapshot.players.find(p => p.i === k.i)
    let label = document.getElementById(id)
    if(!player||driver){label?.remove();continue}
    if(!label){
      label = document.createElement('span')
      label.id = id
      document.body.append(label)
    }
    label.textContent = player.rank+'위 '+player.name+(player.incoming?' ⚠':player.slow?' 감속':player.shield?' 방어':'')
  }
  if(first) requestAnimationFrame(renderRaceFrame)
})
})()
