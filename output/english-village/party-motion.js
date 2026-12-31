// Local-space skeletal overrides. The board keeps ownership of all rules,
// travel, dice, hit resolution and QR clocks. Every frame starts at the base pose.
function makeItemMotion({group,ring,ball,cyl,island,toys}){
 const {PI:pi,sin,cos}=Math, tau=2*pi
 const cap=x=>Math.max(0,Math.min(1,x))
 const bell=(x,a=0,b=1)=>sin(pi*cap((x-a)/(b-a)))
 const ease=x=>cap(x)**2*(3-2*cap(x))
 const fx=group(island)
 const halos=[0x7afaff,0x8e52ff,0xffd84d,0xff7cc1].map(c=>ring(fx,c,0,0,0,1,.046))
 const drops=Array.from({length:16},(_,i)=>ball(fx,i%3?0x31caff:0xe1ffff,0,0,0,1))
 const coins=Array.from({length:9},()=>cyl(fx,0xffc228,0,0,0,.154,.064))
 const flame=Array.from({length:6},(_,i)=>ball(fx,i%2?0xff6227:0xffe245,0,0,0,1))
 const motes=[...halos,...drops,...coins,...flame]
 function pose(rig,i,state,k,side){
   const {phase,active,action:a,held}=state
   const {b,head,limbs,ears}=rig
   const cast=phase==='cast'&&i===active,hit=phase==='impact'&&i===a.id
   const use=phase==='dice'&&i===active&&held
   const charged=phase==='hold'&&i===active&&state.power
   const returner=phase==='parry'&&i===a.id
   const receiver=phase==='parry'&&i===a.from
   const stopped=phase==='impact'&&a.block&&a.from===i&&a.id!==i
   if(phase==='impact'&&!a.block&&a.type==='swap'&&i===a.from){
     b.rotation.y=tau*ease(k)
     b.rotation.z=.36*sin(tau*k)
     for(const {sign,arm} of limbs)arm.rotation.z=sign*(.18+1.46*bell(k))
     return
   }
   if(!cast&&!hit&&!use&&!charged&&!returner&&!receiver&&!stopped)return
   const v=bell(k),wind=bell(k,0,.36),snap=bell(k,.24,.68),after=bell(k,.43,1)
   const bounce=Math.abs(sin(3*pi*k))*v,ringing=sin(8*pi*k)*(1-k),kick=bell(k,0,.32)
   const arms=(raise,spread,pump=0)=>{
     for(const {sign,arm} of limbs){
       arm.rotation.x=-raise+sign*pump
       arm.rotation.z=sign*(.18+spread)
     }
   }
   const feet=(swing,high)=>{
     for(const {foot,sign} of limbs){
       foot.rotation.x=sign*swing
       foot.position.y=.31+high*Math.max(0,sign*swing)
     }
   }
   if(charged){
     if(charged==='dash'){
       b.rotation.x=.49*v
       b.rotation.z=.16*v
       b.position.y=-.12*v+.09*bounce
       arms(-.63*v,.16*v,.88*v)
       feet(.67*v,.18)
     }else if(charged==='double'){
       b.position.y=.24*Math.abs(sin(tau*k))
       arms(1.71*v,.64*v,1.23*sin(tau*k))
       head.rotation.z=.25*sin(tau*k)
     }else if(charged==='gold'){
       b.rotation.y=tau*ease(k)
       b.position.y=.32*v
       arms(.41*v,1.78*v)
       head.rotation.x-=.17*v
     }
     return
   }
   if(use){
     if(held==='dash'){
       // Tuck low, spring into the ignition and pedal against the thrust.
       b.rotation.x=.48*wind-.31*snap+.19*after
       b.position.y=-.16*wind+.58*snap+.16*after
       b.rotation.z=-.17*after
       arms(-.98*v,.33*v,.4*sin(tau*k*3)*v)
       feet(1.2*sin(6*pi*k)*v,.21)
       head.rotation.x+=.22*snap
     }else if(held==='double'){
       // Toss with alternate hands, then catch the rhythm with two hops.
       const left=bell(k,.02,.47),right=bell(k,.3,.78)
       b.rotation.z=.21*(left-right)
       b.position.y=.31*(left+right)
       head.rotation.y=.46*(right-left)
       for(const {sign,arm} of limbs){
         const up=sign<0?left:right
         arm.rotation.x=-2.85*up
         arm.rotation.z=sign*(.19+.64*up)
       }
       feet(left-right,.21)
     }else if(held==='gold'){
       // Hug the purse, raise it, then bow as the coins fall.
       b.rotation.y=.34*wind-.34*after
       b.position.y=.32*snap-.115*after
       b.rotation.x=.46*after
       head.rotation.x+=.34*wind-.25*snap
       arms(1.62*wind+2.1*snap,.92*snap-.37*wind)
     }
     return
   }
   if(returner){
     b.rotation.y=side*(.85*wind-1.08*snap)
     b.rotation.x=.23*wind-.25*snap
     b.position.y=.4*snap
     arms(1.53*v,.3*wind+1.5*snap,.94*side*snap)
     feet(-side*snap,.2)
     return
   }
   if(receiver||stopped){
     const recoil=receiver?bell(k,.56,1):bell(k,.16,.96)
     head.rotation.z=.42*recoil
     b.rotation.x=-.4*recoil
     b.position.y=.2*recoil
     arms(.65*recoil,1.84*recoil)
     return
   }
   if(cast){
     // Each prop has its own wind-up, release and follow-through.
     switch(a.type){
       case 'splash':
         b.rotation.y=side*(-1.08*wind+.91*snap)
         b.rotation.x=-.26*wind+.56*snap
         feet(-side*wind,.33)
         for(const {arm,sign} of limbs)if(sign===side)arm.rotation.x=2.9*wind-2.28*snap
         break
       case 'trap':
         b.rotation.y=side*.45*v
         b.position.y=-.21*wind+.14*snap
         b.rotation.x=.46*wind+.21*snap
         arms(.63*wind+1.52*snap,.31*snap)
         head.rotation.x+=.32*wind
         break
       case 'fog':
         b.rotation.y=side*tau*ease(k/.7)
         b.position.y=.53*v
         b.rotation.z=.13*sin(4*pi*k)*v
         head.rotation.x-=.27*v
         arms(1.9*v,1.39*v)
         break
       case 'magnet':
         b.rotation.y=side*.58*v
         b.rotation.x=.4*wind-.43*snap-.2*after
         b.position.y=-.09*v
         arms(1.62*v-.42*snap,-.26*v)
         feet(side*.47*v,.02)
         break
       case 'warp':
         b.rotation.y=side*1.02*v
         b.rotation.x=-.28*wind+.35*snap
         b.position.y=.19*bounce
         arms(1.2*v,.94*v,side*1.5*sin(tau*k)*v)
         head.rotation.z=-side*.23*after
         break
       case 'swap':
         b.rotation.y=-side*tau*ease((k-.09)/.57)
         b.position.y=.68*bell(k,.12,.7)
         arms(.8*wind,1.7*v-.69*wind)
         feet(side*1.07*v,.26)
         break
       case 'thief':
         b.rotation.y=side*(.42*wind+.97*snap)
         b.rotation.x=.43*v
         head.rotation.y=-side*.55*wind
         head.rotation.z=side*.27*snap
         b.position.y=-.14*v+.084*bounce
         arms(.83*v,.24*wind,-side*1.36*snap)
         feet(.8*v*sin(tau*k*2),.18)
     }
     return
   }
   if(a.block){
     if(a.mirror){
       b.rotation.y=1.12*snap-.84*after
       arms(1.08*v,1.49*snap)
       b.position.y=.29*snap
     }else{
       b.position.y=-.19*kick+.16*after
       b.rotation.x=.28*kick-.17*after
       b.rotation.z=.12*ringing
       arms(1.54*(1-ease((k-.57)/.42)),.11*kick)
       feet(.52*kick,.04)
     }
     return
   }
   switch(a.type){
     case 'splash':
       b.rotation.x-=.72*kick
       head.rotation.z+=.26*ringing
       arms(-.76*kick,1.36*v,.86*ringing)
       feet(1.37*ringing,.3)
       break
     case 'trap':
       b.rotation.z=.41*sin(7*pi*k)*v
       b.position.y=.23*bounce-.13*v
       arms(.86*v,1.47*v,1.4*sin(9*pi*k)*v)
       feet(.9*sin(6*pi*k)*v,.23)
       break
     case 'fog':
       head.rotation.x+=.47*v
       b.position.y=-.24*v
       b.rotation.z=.17*sin(17*pi*k)*v
       arms(2.56*v,.6*v,.19*ringing)
       for(const {ear} of ears)ear.rotation.x+=.78*v
       break
     case 'magnet':
       b.rotation.z=-side*.59*v
       head.rotation.z=side*.31*v
       arms(1.35*v,-.34*v,.59*ringing)
       feet(-side*1.16*sin(10*pi*k)*v,.18)
       break
     case 'warp':
       b.rotation.y=2*tau*ease(k)
       b.scale.multiplyScalar(1-.55*v)
       b.rotation.z=.64*v
       arms(.33*v,1.33*v)
       break
     case 'swap':
       b.rotation.y=-tau*ease(k)
       b.rotation.z=-.54*sin(tau*k)
       arms(1.28*v,1.16*v,1.1*v)
       feet(1.34*sin(tau*k),.22)
       break
     case 'thief':
       head.rotation.y=.89*sin(3*pi*k)*v
       head.rotation.x+=.44*v
       b.rotation.x=.45*wind-.4*snap
       b.position.y=.45*snap
       arms(1.36*wind+1.1*snap,1.68*after-.4*wind)
   }
   if(a.reflected){b.rotation.z+=.56*kick;head.rotation.x-=.25*kick}
 }
 // Reuse the actual inventory meshes. All trails are pooled and world-space.
 function draw(state,k,side,flight,pos,dest,target,pawns){
   for(const m of motes)m.visible=false
   const {phase,action:a,held,active}=state
   const attack=phase==='cast',hit=phase==='impact',parry=phase==='parry'
   const self=phase==='dice'&&held
   const type=self?held:a?.type
   const wave=bell(k)
   const place=(m,pt,x,y,z,s)=>{
     m.visible=s>.001
     m.position.set(pt.x+x,pt.y+y,pt.z+z)
     m.scale.setScalar(s)
     m.rotation.set(0,0,0)
     return m
   }
   const ripple=(pt,index,u,h,rad)=>{
     const m=place(halos[index],pt,0,h,0,rad*(.35+.65*u))
     m.visible=u>0&&u<1
     m.rotation.x=pi/2
     m.scale.z*=bell(u)
   }
   if(phase==='walk'&&state.boost){
     flame.forEach((m,j)=>{
       const u=(state.k*10+j/6)%1
       place(m,pos,sin(j*7)*.3,.21-u*.49,cos(j*7)*.29,.24*(1-u))
     })
   }
   if(phase==='hold'&&state.power==='gold'){
     coins.forEach((o,j)=>{
       const a=j*tau/coins.length+tau*k
       place(o,pos,1.56*cos(a),.33+1.33*wave,.92*sin(a),wave).rotation.x=tau*k
     })
   }
   if(self){
     const up=bell(k,.1,.8)
     const m=toys[type]
     const scale=1.24*bell(k)**.45
     if(type==='dash'){
       place(m,pos,-.75,.6+.55*up,.52,scale).rotation.z=-.72
       flame.forEach((o,j)=>{
         const d=(k*3+j/6)%1
         place(o,m.position,-.48-d*.72,-.58-d*.6,.06*sin(j),(.32-.25*d)*wave)
       })
     }else if(type==='double'){
       // The board already draws both live dice.
       m.visible=false
       for(const s of [-1,1])ripple(pos,s+1,cap((k-(s<0?.06:.32))/.52),.21+1.2*wave,.94)
     }else if(type==='gold'){
       place(m,pos,.93*wave,.74+.87*up,.71,scale).rotation.z=-.42*up
       coins.forEach((o,j)=>{
         const u=cap((k-.18-.042*j)/.47)
         place(o,pos,cos(j*2.4)*1.48*u,.85+1.5*bell(u),.73+sin(j*2.4)*u,bell(u)).rotation.x=tau*u
       })
     }
     return
   }
   if(!attack&&!hit&&!parry)return
   if(attack){
     const m=toys[type],u=flight,arc=bell(u),lift=bell(k,0,.36)
     const startY={trap:.42,thief:.71,magnet:1,fog:2.52,warp:1.38,swap:1.74,splash:1.26}[type]
     const height={trap:.86,thief:.57,magnet:.36,fog:1.76,warp:1.08,swap:2,splash:2.8}[type]
     const endY=type==='trap'?.3:type==='fog'?2.85:1.22
     const reach=type==='splash'?.86:type==='trap'?.35:1
     place(m,pos,(dest.x-pos.x)*u+side*reach*(1-u),
       (1-u)*(startY+lift*(type==='splash'?.98:.29))+u*(dest.y-pos.y+endY)+height*arc,
       (dest.z-pos.z)*u+.64*(1-u)+arc*(type==='swap'?1.25:-.18)+u*.89,.15+1.06*cap(k*6))
     m.rotation.set(-.25,0,.15*sin(pi*k))
     if(type==='trap')m.scale.y*=1-.44*lift+.35*arc
     if(type==='splash')m.rotation.z=-side*tau*u
     if(type==='thief')m.rotation.z=side*(.57*arc+.14*sin(5*tau*u))
     if(type==='warp')m.rotation.z=tau*u
     if(type==='magnet')m.rotation.z=-side*1.24
     if(type==='swap')m.rotation.y=tau*u
     if(type==='fog')m.scale.multiplyScalar(.82+.53*u)
   }else if(parry||a.block){
     const shield=toys[parry||a.mirror?'mirror':'guard']
     const u=cap((k-.2)/.72)
     place(shield,target,-side*.48,.94,.83,1.5*cap(k*10)*cap((1-k)*5)).rotation.set(-.25,parry?tau*ease(u):0,.18*sin(tau*k))
     const r=place(halos[0],target,0,1.1,.73,1.57*bell(k,0,.74))
     r.rotation.x=-.4
     if(!parry&&type!=='trap'){
       const d=cap(k/.62)
       place(toys[type],target,-side*(.82+2.56*d),1.22+1.47*bell(d),1.13+d,.93*(1-d*d)).rotation.z=side*tau*d
     }
     if(parry){
       const to=pawns[a.from].p.position
       place(toys[type],target,(to.x-target.x)*u,1.4+1.54*bell(u)+(to.y-target.y)*u,
         (to.z-target.z)*u+.5,1.06).rotation.z=-tau*u
     }
   }else if(type==='splash'){
     drops.forEach((o,j)=>{
       const u=cap((k-j%3*.043)/.64),angle=j*2.4,r=.36+2*u
       place(o,target,r*cos(angle),.92*(1-u)+(1.24+j%4*.42)*bell(u),r*sin(angle),.18*bell(u)**.45)
       o.scale.y*=1.6
       o.rotation.z=cos(angle)*(u-.5)*3
     })
     ripple(target,0,cap(k*1.47),.07,2.2)
   }else if(type==='magnet'){
     const m=place(toys.magnet,target,-side*1.75,1.26,.35,1.3*wave**.45)
     m.rotation.z=-side*1.42
     if(a.amount)coins.forEach((o,j)=>{
       const u=cap((k-.048*j)/.48)
       place(o,target,-side*(.28+1.47*u),.78+.52*u+.59*bell(u),.75-.39*u,bell(u)).rotation.x=u*tau
     })
   }else if(type==='thief'&&a.stolen){
     const u=ease(cap(k/.74))
     place(toys.thief,target,-side*1.42,.81,.52,1.34*wave**.4).rotation.z=.24*sin(3*tau*k)
     place(toys[a.stolen],target,-side*1.42*u,1.03+1.33*bell(u),.62,.94*bell(u)**.42).rotation.z=tau*u
   }else if(type==='warp'||type==='swap'){
     ripple(target,1,cap(k*1.19),.16,1.64)
     ripple(target,0,cap((k-.11)/.89),.21+2.7*wave,1.28)
     if(type==='swap'){
       const other=pawns[a.from].p.position
       ripple(other,3,cap(k*1.1),.19,1.6)
       ripple(other,2,cap((k-.1)/.88),.21+2*wave,1.13)
     }
   }else if(type==='fog'){
     drops.forEach((o,j)=>{
       const u=(k*3+j*.17)%1
       place(o,target,.88*cos(j*2.4),3.08-2.94*u,.59*sin(j*2.4),.055*wave)
       o.scale.y*=4
     })
   }else if(type==='trap')ripple(target,3,cap(k*1.32),.16,1.56)
 }
 return {pose,draw,fx}
}
