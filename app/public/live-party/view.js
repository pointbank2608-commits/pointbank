const liveGate=group(scene),arches=[],posts=[]
for(let i=0;i<4;i++){
 const post=group(liveGate,-6+i*4,0,0)
 posts.push(post)
 box(post,ink,0,2.16,0,.126,4.28,.2)
 for(let j=0;j<5;j++)box(post,j%2?W:Y,0,j*.68+.35,0,.17,.6,.26)
}
for(let i=0;i<3;i++){
 let u=group(liveGate,(i-1)*4,0,0)
 let beam=soft(u,B,0,3.96,0,3.95,.87,.4,.12),pad=box(u,B,0,.036,0,3.85,.02,2)
 const label=tex(256,96,(g,w,h)=>{g.fillStyle='white';g.textAlign='center';g.font='900 80px Arial';g.fillText(i+1,128,78)})
 sign(u,label,0,3.958,.21,2.25,.83)
 for(let k of [-1,1])box(u,W,k*.38,.057,0,.94,.02,.18).rotation.y=-k*.58
 arches.push({beam,pad})
}
function setLine(obj,s){obj.position.set(path(s),0,-s);obj.rotation.y=yaw(s)}
const reduceRaceMotion=window.matchMedia('(prefers-reduced-motion: reduce)')
let cameraPush=0,cameraBank=0,lastDx=0
let prevDraw=0,lastRace=-1
let roadDistance=0,gateNumber=-1,gateCrossedAt=null
// A new question changes the signs, never the road position. Carry earned
// acceleration across the boundary without restarting it on a state refresh.
function kartBoost(k,racer,data,now){
 if(lastRace!==data.id||k.boostUntil===undefined){k.boostGate=-1;k.boostUntil=0}
 if(racer.boost>0&&k.boostGate!==data.q){
  k.boostGate=data.q
  const age=Math.max(0,data.elapsed+now-data.receivedAt-racer.pickedAt)
  k.boostUntil=Math.max(k.boostUntil,now+racer.boost-age)
  k.tier=racer.streak>=5?3:racer.streak>=3?2:1
 }
 return now<k.boostUntil?k.tier:0
}
function exhaust(k,t,tier){
 k.flames.visible=tier>0
 if(!tier)return
 k.rainbow.visible=tier===3
 const length=(tier===1?1.9:3.1)+.23*sin(t*31+k.i)
 for(const [n,jet] of k.jets.entries()){
  const core=n%2
  const size=(core?.37:.66)*length
  jet.position.z=-1.79-size
  jet.scale.z=size
  jet.scale.x=jet.scale.y=core?.18:.25
  jet.material=mat(core?0xfff9bd:tier===1?0x00dbff:0xff7619)
 }
}
function drawWorld(data,host,t,localPick){
 const dt=Math.min(.12,t-prevDraw);prevDraw=t
 const idle=!data||data.game==='quiz'||['lobby','end'].includes(data.phase),portrait=cam.aspect<1
 startLine.visible=idle;liveGate.visible=!idle&&data.phase==='ask';endLine.visible=!idle
 let dist=0
 if(idle){
  let order=[0,1,2,3]
  if(data?.me>0)order=[data.me,...order.filter(i=>i!==data.me)].slice(0,4)
  for(const k of cars)k.u.visible=order.includes(k.i)
  order.forEach((id,j)=>{
   const b=cars[id];b.u.scale.setScalar(1);b.flames.visible=false
   b.u.position.set(portrait?[0,-3,3,1][j]:[2.52,.04,5.05,1.8][j],.05,[0,-3.82,-3.91,-8.29][j])
   b.u.rotation.y=j===0?-.49+.05*sin(t*.72):-.28
   b.head.rotation.set(0,.15,.035*sin(t+j))
  })
  cam.fov=portrait?56:Math.max(41,Math.min(54,76/cam.aspect))
  cam.position.set(.12,portrait?2.75:2.2,portrait?7.9:7.64)
  cam.lookAt(portrait?0:.78,portrait?-.87:-.19,-5.5)
 }else{
  const now=t*1000
  if(lastRace!==data.id)roadDistance=0
  if(lastRace!==data.id||gateNumber!==data.q){gateNumber=data.q;gateCrossedAt=null}
  if(data.passed&&gateCrossedAt===null)gateCrossedAt=t
  const crossing=gateCrossedAt===null?0:t-gateCrossedAt
  let boosted=0
  for(const r of data.players){
   const k=cars[r.i]
   k.activeTier=data.items?(r.boost>now-data.receivedAt+(data.snapshotAge||0)&&r.slowLeft<=now-data.receivedAt+(data.snapshotAge||0)?(r.cast?.kind==='shark'&&r.cast.age<4000?3:2):0):kartBoost(k,r,data,now)
   if(k.activeTier)boosted++
  }
  const accelerating=host?boosted/data.players.length:Number(!!cars[data.me].activeTier)
  const mine=data.items&&!host&&data.players.find(r=>r.i===data.me)
  let pace=14+accelerating*11
  if(mine&&mine.speed!=null){
   pace=mine.boost>now-data.receivedAt+(data.snapshotAge||0)?mine.speed:14
   if(mine.slowLeft>now-data.receivedAt+(data.snapshotAge||0))pace=mine.area?pace*mine.factor:4
  }
  roadDistance=(roadDistance+dt*pace)%circuit
  dist=roadDistance
  const approach=Math.min(1,(data.elapsed+now-data.receivedAt)/data.ms)
  const ahead=(host?24:16)-approach*6
  liveGate.visible=crossing<.65
  endLine.visible=data.q===data.size-1&&crossing>0&&crossing<1.25&&!data.items
  if(data.items&&data.finishing){gateCrossedAt??=t;liveGate.visible=false}
  setLine(endLine,dist+35-crossing*38)
  posts[3].visible=data.lanes!==2
  arches.forEach(({beam,pad},i)=>{
   beam.material=pad.material=mat(i===localPick?0xffaa00:B)
   beam.parent.visible=data.lanes!==2||i!==2
  })
  // Tied racers can share a lane. Queue them along that lane instead of
  // moving a late arrival into an answer lane they did not choose.
  const order=[...data.players].sort((a,b)=>a.rank-b.rank||a.i-b.i)
  let myBoost=false
  for(const [index,racer] of order.entries()){
   const {i}=racer,k=cars[i]
   const tier=k.activeTier
   if(i===data.me)myBoost=tier>0
   const chosen=i===data.me?localPick:(racer.ready?racer.lane:null)
   const grid=data.players.length===1?0:((i%3)-1)*3.85
   const target=chosen==null||crossing>.65?grid:(chosen-(data.lanes-1)/2)*3.85
   // A tied start is a grid, not a single file. Keep the adjacent karts in view.
   const leadIndex=order.findIndex(r=>r.rank===racer.rank)
   const position=!host?leadIndex+Math.floor((index-leadIndex)/3):index
   const behind=data.items&&racer.distance!=null?position*1.85+Math.min(8,(order[0].distance-racer.distance)*.21):position*2.46-(tier?1.35+.25*tier:0)
   if(lastRace!==data.id||k.behind===undefined)k.behind=behind
   k.behind+=(behind-k.behind)*(1-Math.exp(-dt*6))
   const z=dist-k.behind
   if(lastRace!==data.id||k.dx===undefined)k.dx=target
   k.dx+=(target-k.dx)*(1-Math.exp(-dt*9))
   k.u.visible=true;k.u.scale.setScalar(host?.64:.68);k.u.position.set(path(z)+k.dx,.05,-z)
   k.u.rotation.y=PI+yaw(z)-clamp((target-k.dx)*.115,-.34,.34)
   k.body.rotation.set(0,0,0)
   k.head.rotation.set(0,0,sin(t*6+i)*.036)
   exhaust(k,t,tier)
   if(data.items&&racer.distance!=null)bay.update(k,racer,t,now-data.receivedAt+(data.snapshotAge||0))
   k.wheels.forEach(w=>w.rotation.x=z*2.75)
  }
  lastRace=data.id
  const focus=host?dist:-cars[data.me].u.position.z
  setLine(liveGate,focus+ahead-crossing*(host?52:38))
  liveGate.position.x+=data.lanes===2?2:0
  if((data.items||data.size===0)&&data.finishLeft!=null){const left=(data.finishLeft-now+data.receivedAt)/1000;endLine.visible=left<3;setLine(endLine,dist+left*21)}
  if(host){
   const depth=(data.players.length-1)*2.46
   const back=9+depth*1.1+(data.items?4:0)
   cam.fov=52
   cam.position.set(path(dist-back),5.5+depth*.7+(data.items?2:0),back-dist)
   cam.lookAt(path(dist-depth*.46),.5,depth*.46-dist)
  }else{
   // Keep the gates readable while the chase camera trails acceleration and steering.
   const k=cars[data.me],myS=-k.u.position.z
   const delta=now-data.receivedAt+(data.snapshotAge||0)
   const motion=!reduceRaceMotion.matches
   const impact=mine?.hit,cast=mine?.cast
   const impactAge=(impact?.age??2000)+delta
   const shake=motion&&impact?.result==='crash'?Math.max(0,1-impactAge/360)**2:0
   const recoil=motion&&cast?sin(PI*Math.min(1,(cast.age+delta)/380)):0
   const accel=motion&&myBoost?Math.min(1.2,(pace-14)/11):0
   cameraPush+=(accel-cameraPush)*(1-Math.exp(-dt*(myBoost?10:5)))
   const steer=motion?clamp((yaw(myS+6)-yaw(myS))*.25+(k.dx-lastDx)*.04,-.045,.045):0
   lastDx=k.dx
   cameraBank+=(steer-cameraBank)*(1-Math.exp(-dt*7))
   const back=(portrait?6.4:6)+cameraPush*.43+recoil*.18-.29*shake
   for(const other of cars)if(other!==k){
    const blocking=Math.abs(other.dx-k.dx)<1.85&&other.behind>k.behind-2.35
    other.u.visible=other.u.visible&&!blocking&&other.behind<=k.behind+.3
    if(other.bay)other.bay.u.visible=other.u.visible
   }
   const lens=(portrait?63:53)+7*cameraPush-4*shake+1.2*recoil
   cam.fov+=(lens-cam.fov)*(1-Math.exp(-dt*8))
   cam.position.set(path(myS-back)+k.dx*1.1+.14*shake*sin(impactAge*.086),3.35-.23*cameraPush+.11*shake*sin(impactAge*.058),-myS+back)
   cam.lookAt(path(myS+7)+k.dx*.74,.46,-myS-7)
   cam.rotateZ(cameraBank+.035*shake*sin(impactAge*.062))
  }
 }
 cam.updateProjectionMatrix();scenery(dist,t);renderer.render(scene,cam)
 if(!idle)for(let k of cars){
  const label=document.getElementById('tag'+k.i)
  if(!label)continue
  const pt=k.u.position.clone();pt.y=host?1.45:2.4;pt.project(cam)
  label.hidden=pt.z>1||pt.z<0||pt.y<(host?-.93:-.6)
  label.style.transform='translate('+((pt.x+1)*innerWidth*.5)+'px,'+((1-pt.y)*innerHeight*.5)+'px) translate(-50%,-100%)'
 }
}
