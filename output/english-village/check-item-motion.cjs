// Sample real Three.js transforms at deterministic points, independent of the GPU.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const T=require('./three.min.js')
const makeItemMotion=new Function(fs.readFileSync(__dirname+'/party-motion.js','utf8')+';return makeItemMotion')()
const attack=['splash','trap','fog','magnet','warp','swap','thief']
const self=['dash','double','gold']
const group=parent=>{const g=new T.Group();parent.add(g);return g}
const island=new T.Group()
const toys=Object.fromEntries([...attack,...self,'guard','mirror'].map(id=>[id,group(island)]))
const motion=makeItemMotion({group,ring:group,ball:group,cyl:group,island,toys})
function actor(x){
 const p=group(island),b=group(p),head=group(b)
 p.position.set(x,0,0)
 return {p,b,head,ears:[{ear:group(head)}],limbs:[-1,1].map(sign=>({sign,arm:group(b),foot:group(b)}))}
}
function sample(state,i,side){
 const frames=[]
 for(const k of [0,.15,.3,.45,.6,.75,.9,1]){
   const pawns=[actor(-2*side),actor(2*side)]
   const pos=pawns[0].p.position,target=pawns[state.action?.id??0].p.position
   pawns.forEach((rig,j)=>motion.pose(rig,j,state,k,side))
   motion.draw(state,k,side,k,pos,target,target,pawns)
   island.updateMatrixWorld(true)
   island.traverse(m=>assert(m.matrixWorld.elements.every(Number.isFinite),JSON.stringify(state)))
   const signature=[]
   pawns[i].p.traverse(m=>signature.push(...m.matrix.elements))
   frames.push(signature)
   pawns.forEach(({p})=>island.remove(p))
 }
 return JSON.stringify(frames)
}
for(const side of [-1,1]){
 const launch=new Set(),reaction=new Set()
 for(const type of attack){
   const action={from:0,id:1,type,amount:7,stolen:'dash'}
   launch.add(sample({phase:'cast',active:0,action},0,side))
   reaction.add(sample({phase:'impact',active:0,action},1,side))
   sample({phase:'impact',active:0,action:{...action,block:true}},1,side)
   if(type!=='swap'){
     sample({phase:'parry',active:0,action},1,side)
     sample({phase:'impact',active:0,action:{...action,id:0,reflected:true}},0,side)
   }
 }
 for(const held of self){
   launch.add(sample({phase:'dice',active:0,held},0,side))
   reaction.add(sample({phase:'hold',active:0,power:held},0,side))
 }
 for(const mirror of [false,true]){
   const action={type:'splash',from:0,id:1,block:!mirror}
   const state={phase:mirror?'parry':'impact',active:0,action}
   launch.add(sample(state,1,side))
   reaction.add(sample(state,0,side))
 }
 assert.equal(launch.size,12)
 assert.equal(reaction.size,12)
}
motion.draw({phase:'ready'},0)
assert(motion.fx.children.every(m=>!m.visible))
console.log('Passed: 12 distinct item uses and responses in both directions, finite transforms and particle cleanup')

// Capture Web Audio automation without a browser or speakers.
const events=[]
const param={setValueAtTime:(...v)=>events.push(v),linearRampToValueAtTime(){},exponentialRampToValueAtTime:(...v)=>events.push(v)}
const node=()=>({frequency:param,gain:param,connect(){},start(t){events.push(['start',t])},stop(){}})
const audio={sampleRate:8000,currentTime:0,createOscillator:node,createBufferSource:node,createBiquadFilter:node,createGain:node,
 createBuffer:(_,length)=>({getChannelData:()=>new Float32Array(length)})}
const fx=new Function('window','document','ctx','let sfx=true,paused=false;'+fs.readFileSync(__dirname+'/party-feedback.js','utf8')+
 ';return {feedback,mute:()=>{sfx=false}}')({AudioContext:true},{},audio)
function signature(...args){
 events.length=0
 fx.feedback.itemCue(...args)
 assert(events.some(e=>e[0]==='start'))
 return JSON.stringify(events)
}
const clips=[...attack.map(type=>signature('cast',{type})),...self.map(type=>signature('dice',null,type)),
 signature('impact',{block:true,type:'splash'}),signature('parry')]
assert.equal(new Set(clips).size,12)
for(const type of attack)signature('impact',{type})
signature('supply')
fx.mute()
events.length=0
fx.feedback.itemCue('supply')
fx.feedback.itemCue('cast',{type:'splash'})
assert.equal(events.length,0)
console.log('Passed: 12 distinct item cues, impacts, supply and mute')
