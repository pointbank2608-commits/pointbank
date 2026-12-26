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
let prevDraw=0,lastRace=-1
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
function drawWorld(data,host,t,progress,localPick){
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
  const ask=data.phase==='ask',reveal=data.phase==='reveal',pre=data.phase==='count'
  const p=pre?0:progress
  const base=data.q*140%circuit
  const from=host?84:data.revealFrom
  dist=base+(pre?0:ask?p*84:from+p*(140-from))
  const elapsed=ask?p*data.ms:(host?data.questionMs:0)+p*data.ms
  // The camera follows the pack. Bank each kart's earned acceleration continuously.
  const travel=data.players.reduce((sum,r)=>sum+r.total-Math.max(0,r.boost+(r.pickedAt??0)-elapsed),0)
  dist+=travel/data.players.length*.0015
  const offset=data.players.reduce((sum,r)=>sum+r.total-r.boost,0)/data.players.length*.0015
  endLine.visible=data.q===data.size-1
  setLine(endLine,base+140-24+(reveal?travel/data.players.length*.0015:offset));setLine(liveGate,base+84+offset)
  liveGate.position.x+=data.lanes===2?2:0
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
   const age=racer.ready?Math.max(0,elapsed-racer.pickedAt):Infinity
   const activeBoost=age<racer.boost
   if(i===data.me)myBoost=activeBoost
   const tier=activeBoost?(racer.streak>=5?3:racer.streak>=3?2:1):0
   const chosen=i===data.me?localPick:(racer.ready?racer.lane:null)
   const grid=data.players.length===1?0:((i%3)-1)*3.85
   let target=pre||chosen==null?grid:(chosen-(data.lanes-1)/2)*3.85
   if(reveal)target+=(grid-target)*Math.min(1,progress*3)
   const surge=activeBoost?Math.min(1,age/360,(racer.boost-age)/510):0
   const slow=racer.good===false&&age<1250?sin(PI*age/1250):0
   // A tied start is a grid, not a single file. Keep the adjacent karts in view.
   const leadIndex=order.findIndex(r=>r.rank===racer.rank)
   const position=!host&&ask?leadIndex+Math.floor((index-leadIndex)/3):index
   const behind=position*2.46-surge*(1.35+.25*tier)+slow*.95
   if(lastRace!==data.id||k.behind===undefined)k.behind=behind
   k.behind+=(behind-k.behind)*(1-Math.exp(-dt*6))
   const z=dist-k.behind
   if(lastRace!==data.id||k.dx===undefined)k.dx=target
   k.dx+=(target-k.dx)*(1-Math.exp(-dt*9))
   k.u.visible=true;k.u.scale.setScalar(host?.64:.68);k.u.position.set(path(z)+k.dx,.05,-z)
   k.u.rotation.y=PI+yaw(z)-clamp((target-k.dx)*.115,-.34,.34)
   k.head.rotation.set(0,0,sin(t*6+i)*.036)
   exhaust(k,t,tier)
   k.wheels.forEach(w=>w.rotation.x=z*2.75)
  }
  lastRace=data.id
  if(host){
   const depth=(data.players.length-1)*2.46
   const back=9+depth*1.1
   cam.fov=52
   cam.position.set(path(dist-back),5.5+depth*.7,back-dist)
   cam.lookAt(path(dist-depth*.46),.5,depth*.46-dist)
  }else{
   const k=cars[data.me],myS=-k.u.position.z,back=portrait?6.4:6
   for(const other of cars)if(other!==k){
    const blocking=Math.abs(other.dx-k.dx)<1.85&&other.behind>k.behind-2.35
    other.u.visible=other.u.visible&&!blocking&&other.behind<=k.behind+.3
   }
   const lens=(portrait?63:53)+(myBoost?6:0)
   cam.fov+=(lens-cam.fov)*(1-Math.exp(-dt*8))
   cam.position.set(path(myS-back)+k.dx*1.1,3.35,-myS+back)
   cam.lookAt(path(myS+7)+k.dx*.74,.46,-myS-7)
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
