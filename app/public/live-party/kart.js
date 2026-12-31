function soft(p,c,x,y,z,w,h,d,r){
 let geo=shape('round'+[w,h,d,r],()=>{
  let g=new T.BoxGeometry(w,h,d,6,6,6),pos=g.attributes.position,n=g.attributes.normal
  let lim=new T.Vector3(w/2-r,h/2-r,d/2-r),neg=lim.clone().negate()
  for(let i=0;i<pos.count;i++){
   let v=new T.Vector3().fromBufferAttribute(pos,i),o=v.clone().clamp(neg,lim),a=v.sub(o).normalize()
   n.setXYZ(i,a.x,a.y,a.z);o.addScaledVector(a,r);pos.setXYZ(i,o.x,o.y,o.z)
  }
  return g
 })
 return mesh(p,geo,c,x,y,z)
}
const colors=[0xff3039,0x1880fe,0xffb400,0x7651f4,0x00b97a,0xff52ad,0xff7417,0x9cd923,0x17cfe7,0xcbd6e5,0x402fb2,0x088278,0xffa3c2,0x994416,0x753652,0x366480]
const ink=0x122043,black=0x232c40,silver=0xbacde3,cream=0xfff6de
function digit(no){
 return tex(256,256,(g,w,h)=>{
 g.fillStyle='#fff9e7';g.beginPath();g.arc(128,128,122,0,2*PI);g.fill()
 g.fillStyle='#132348';g.textAlign='center';g.font='italic 1000 137px Arial';g.fillText(no,119,178)})
}
function driver(p,c,i){
 let head=group(p,0,1.71,-.24),fur=[cream,0xffb966,0xd49b65,0xf4dcff][i%4]
 oval(head,c,0,.06,0,.78,.75,.74)
 for(let a=-1;a<=1;a++){
  let stripe=mesh(head,shape('stripe',()=>new T.TorusGeometry(.737,.037,8,48)),a===0?Y:W,a*.079,.06,0);stripe.rotation.y=PI/2
 }
 oval(head,ink,0,.013,.315,.753,.623,.512)
 oval(head,fur,0,-.024,.368,.686,.557,.51)
 for(let k of [-1,1]){
  let u=group(head,.375*k,.651,-.057);u.rotation.z=-k*(i===0?.21:.44)
  let h=i===0?.49:.22
  oval(u,fur,0,.155,0,.188,h,.169);oval(u,0xff92a1,0,.165,.075,.115,h*.77,.107)
  oval(head,ink,k*.238,.002,.842,.062,.119,.047)
  oval(head,W,k*.246,.046,.882,.022)
  oval(head,0xff8994,k*.398,-.112,.784,.111,.054,.038).rotation.y=k*.41
  cyl(head,ink,k*.75,0,0,.242,.096).rotation.z=PI/2
  cyl(head,Y,k*.806,0,0,.17,.041).rotation.z=PI/2
  oval(head,ink,k*.257,.445,.585,.315,.208,.15).rotation.x=-.5
  oval(head,0x2872a2,k*.257,.462,.62,.261,.154,.135).rotation.x=-.5
  oval(head,0x9defff,k*.257-.075,.5,.738,.079,.028,.01).rotation.z=.2
 }
 oval(head,ink,0,-.084,.882,.056,.038,.026)
 for(let k of [-1,1]){
  let curve=new T.QuadraticBezierCurve3(new T.Vector3(0,-.116,.879),new T.Vector3(.045*k,-.205,.876),new T.Vector3(.109*k,-.142,.868))
  mesh(head,new T.TubeGeometry(curve,10,.014,6,false),ink,0,0,0)
 }
 soft(head,ink,0,.164,-.723,.47,.155,.069,.025)
 for(let i=-1;i<=1;i++)box(head,silver,i*.12,.167,-.763,.055,.05,.012)
 batch(head)
 return head
}
function kart(i){
 const c=colors[i],u=group(scene),body=group(u),p=group(body),wheels=[],label=digit(String(i+1).padStart(2,'0'))
 shadow(u,.13,0,4.25,5.7,.054);shadow(u,0,0,3.8,4.15,.057)
 soft(p,ink,0,.42,0,2.14,.38,3.15,.16)
 soft(p,c,0,.7,0,1.98,.66,2.98,.27)
 soft(p,ink,0,1,-.28,1.56,.22,1.59,.1)
 soft(p,c,0,.893,.976,1.76,.49,1.51,.23).rotation.x=.16
 soft(p,W,0,.79,1.637,.44,.47,.2,.092).rotation.x=.18
 soft(p,Y,0,.79,1.662,.131,.47,.2,.055).rotation.x=.18
 soft(p,W,0,1.134,1,.44,.064,1.25,.021).rotation.x=.16
 soft(p,Y,0,1.139,1,.13,.068,1.25,.021).rotation.x=.16
 sign(p,label,0,1.205,.968,.65,.65).rotation.x=-PI/2+.16
 soft(p,ink,0,.376,1.587,2.34,.27,.39,.11)
 soft(p,c,0,.523,1.693,2.31,.185,.27,.08)
 soft(p,ink,0,.475,-1.57,2.34,.33,.34,.128)
 soft(p,c,0,.669,-1.576,2.31,.18,.32,.07)
 soft(p,ink,0,.87,-1.53,1.1,.32,.2,.068)
 for(let k of [-1,1]){
  soft(p,c,k*.93,.576,-.04,.53,.55,1.43,.18)
  soft(p,Y,k*1.171,.59,-.04,.06,.12,1.31,.023)
  soft(p,ink,k*.777,.775,1.54,.504,.36,.3,.137)
  soft(p,0xffef95,k*.777,.796,1.635,.396,.261,.224,.11)
  soft(p,W,k*.777,.825,1.681,.32,.19,.197,.086)
  soft(p,0xff4820,k*.8,.858,-1.485,.44,.197,.18,.084)
  soft(p,Y,k*.8,.858,-1.576,.305,.11,.045,.021)
  cyl(p,silver,k*.642,.404,-1.746,.155,.27).rotation.x=PI/2
  cyl(p,ink,k*.642,.404,-1.89,.118,.044).rotation.x=PI/2
  rod(p,ink,[k*.74,.84,-1.36],[k*.74,1.36,-1.59],.067)
  soft(p,c,k*1.121,1.36,-1.62,.14,.295,.677,.06)
  oval(p,c,k*.453,1.084,.132,.22,.218,.425)
  oval(p,W,k*.453,1.15,.393,.164,.156,.171)
  for(let z of [-.999,.964]){
   let a=group(u,k*1.07,.445,z);wheels.push(a)
   cyl(a,black,0,0,0,.438,.45,.438,24).rotation.z=PI/2
   for(let j of [-1,1]){let t=mesh(a,shape('tyre',()=>new T.TorusGeometry(.366,.083,8,28)),black,j*.201,0,0);t.rotation.y=PI/2}
   for(let [offset,col,r] of [[.232,ink,.362],[.256,silver,.285],[.273,c,.222],[.289,Y,.1]])cyl(a,col,k*offset,0,0,r,.044,r,20).rotation.z=PI/2
   for(let j=0;j<5;j++)cyl(a,ink,k*.295,sin(j*1.257)*.153,cos(j*1.257)*.153,.037,.013,.037,8).rotation.z=PI/2
   batch(a)
  }
 }
 soft(p,c,0,1.392,-1.615,2.29,.167,.537,.079).rotation.x=.07
 soft(p,W,0,1.482,-1.615,.46,.045,.523,.019).rotation.x=.07
 soft(p,Y,0,1.49,-1.615,.154,.045,.523,.019).rotation.x=.07
 soft(p,ink,0,1.079,-.784,1.3,.58,.217,.099)
 const plate=tex(256,64,g=>{g.fillStyle='#fff4cb';g.textAlign='center';g.font='italic 900 55px Arial';g.fillText('CB • '+String(i+1).padStart(2,'0'),128,52)})
 sign(p,plate,0,.88,-1.635,.83,.2).rotation.y=PI
 batch(p)
 const head=driver(body,c,i)
 let flames=group(u)
 for(let k of [-1,1]){
  oval(flames,0x00daff,.644*k,.41,-2.433,.17,.16,.66)
  oval(flames,0xfaff92,.644*k,.41,-2.194,.18,.18,.37)
 }
 // Each pair of exhaust jets keeps its root attached to the bumper.
 const jets=flames.children.slice()
 const rainbow=group(flames)
 for(let n=0;n<6;n++){
  const color=[0xff4164,0xff9631,0xffdf38,0x43ff9e,0x37deff,0xab74ff][n]
  box(rainbow,new T.MeshBasicMaterial({color}),(n-2.5)*.27,.32,-3.6,.26,.08,3.65)
 }
 flames.visible=false
 return {u,head,body,wheels,flames,jets,rainbow,i}
}
const cars=colors.map((_,i)=>kart(i))
