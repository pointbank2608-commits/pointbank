const T=THREE,$=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)]
const PI=Math.PI, sin=Math.sin,cos=Math.cos,clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
let seed=42
const rnd=()=>((seed=seed*16807%2147483647)-1)/2147483646
const scene=new T.Scene(),cam=new T.PerspectiveCamera(54,1,.08,260)
const renderer=new T.WebGLRenderer({canvas:$('#world'),antialias:true,alpha:false,powerPreference:'high-performance'})
function resize(){
  cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix()
  const mobile=location.search==='?driver'
  renderer.setPixelRatio(Math.min(devicePixelRatio,mobile?1.25:1.45,(mobile?920:1500)/Math.max(innerWidth,innerHeight)));renderer.setSize(innerWidth,innerHeight,false)
}
resize();addEventListener('resize',resize)
scene.fog=new T.FogExp2(0xc4eeff,.009)
const sky=new T.Mesh(new T.SphereGeometry(224,32,24),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,
vertexShader:'varying float h;void main(){h=normalize(position).y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
fragmentShader:'varying float h;void main(){gl_FragColor=vec4(mix(vec3(.83,.964,1.),mix(vec3(.17,.78,1.),vec3(.02,.39,.94),smoothstep(.15,.8,h)),smoothstep(-.09,.27,h)),1.);}' }))
scene.add(sky,new T.HemisphereLight(0xfffcf5,0xa4b6f7,1.76))
const sun=new T.DirectionalLight(0xfff0d6,2.05);sun.position.set(-6,10,5);scene.add(sun)
const paint=new Map(),shapes=new Map()
function shape(key,fn){if(!shapes.has(key))shapes.set(key,fn());return shapes.get(key)}
function mat(c){
 if(c.isMaterial)return c
 if(!paint.has(c))paint.set(c,new T.MeshLambertMaterial({color:c}))
 return paint.get(c)
}
function put(p,o,x=0,y=0,z=0){o.position.set(x,y,z);p.add(o);return o}
const group=(p,...a)=>put(p,new T.Group(),...a)
function mesh(p,g,c,x,y,z,a=1,b=1,d=1){const o=put(p,new T.Mesh(g,mat(c)),x,y,z);o.scale.set(a,b,d);return o}
const cube=new T.BoxGeometry(), low=new T.DodecahedronGeometry(1), ball=new T.SphereGeometry(1,24,16)
const box=(p,c,x,y,z,a,b,d)=>mesh(p,cube,c,x,y,z,a,b,d)
const rock=(p,c,x,y,z,a,b=a,d=a)=>mesh(p,low,c,x,y,z,a,b,d)
const oval=(p,c,x,y,z,a,b=a,d=a)=>mesh(p,ball,c,x,y,z,a,b,d)
function cyl(p,c,x,y,z,r,h,b=r,n=12){
 return mesh(p,shape('c'+[b/r,n],()=>new T.CylinderGeometry(1,b/r,1,n)),c,x,y,z,r,h,r)
}
function rod(p,c,a,b,w){
 const A=new T.Vector3(...a),B=new T.Vector3(...b),M=A.clone().lerp(B,.5)
 const o=cyl(p,c,M.x,M.y,M.z,w,A.distanceTo(B),w,7)
 o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),B.sub(A).normalize());return o
}
function tex(w,h,draw){
 const cvs=document.createElement('canvas');cvs.width=w;cvs.height=h;draw(cvs.getContext('2d'),w,h)
 const t=new T.CanvasTexture(cvs);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return new T.MeshBasicMaterial({map:t,transparent:true})
}
const plane=new T.PlaneGeometry()
function sign(p,c,x,y,z,w,h){return mesh(p,plane,c,x,y,z,w,h,1)}
const shade=tex(128,128,g=>{let t=g.createRadialGradient(64,64,5,64,64,64);t.addColorStop(0,'#172145cc');t.addColorStop(.57,'#18224385');t.addColorStop(1,'#18244400');g.fillStyle=t;g.fillRect(0,0,128,128)})
shade.depthWrite=false
function shadow(p,x,z,w,d,y=.036){let o=sign(p,shade,x,y,z,w,d);o.rotation.x=-PI/2;return o}
// Batch static props by geometry. Positions are relative to the group, including nested rotations.
function batch(g){
 g.updateWorldMatrix(true,true);const inv=g.matrixWorld.clone().invert(),map=new Map()
 g.traverse(m=>{if(!m.isMesh)return;let key=m.geometry.uuid+(m.material.map?m.material.uuid:'')
 if(!map.has(key))map.set(key,[]);map.get(key).push(m)})
 g.clear()
 for(let list of map.values()){
  let m=list[0],im=new T.InstancedMesh(m.geometry,m.material.map?m.material:mat(0xffffff),list.length)
  list.forEach((o,i)=>{im.setMatrixAt(i,new T.Matrix4().multiplyMatrices(inv,o.matrixWorld));if(!m.material.map)im.setColorAt(i,o.material.color)})
  g.add(im)
 }
}
const W=0xfffaf0,R=0xff3e39,N=0x153259,Y=0xffc321,A=0x08bfcd,B=0x1778de,P=0xff699a
// Repeat the waterfront for long question sets without running out of road.
const circuit=4*140
const path=s=>{
 const pos=((s%circuit)+circuit)%circuit,t=Math.max(0,pos-13)
 const blend=.5-.5*cos(PI*clamp((circuit-pos)/70,0,1))
 return blend*(8*(1-cos(t/25))*sin(t/54)+5*(1-cos(t/43)))
}
const yaw=s=>-Math.atan((path(s+.25)-path(s-.25))*2)
const relative=(p,s,x=0,y=0)=>{let o=group(p,path(s)+x,y,-s);o.rotation.y=yaw(s);return o}
function palm(p,x,y,z,h){
 let u=group(p,x,y,z);u.scale.setScalar(h/5);u.rotation.y=rnd()*6
 for(let i=0;i<6;i++)cyl(u,i%2?0xb4693f:0xc97d43,i*i*.018,i*.7+.34,0,.23-i*.013,.8,.29-i*.015,8).rotation.z=-i*.04
 for(let i=0;i<9;i++){
  let v=group(u,.65,4.19,0);v.rotation.y=i*2.4;v.rotation.z=i%2?.04:.53
  let c=[0x1fb852,0x74d62d,0x079967][i%3]
  rock(v,c,.72,.17,0,.99,.18,.42).rotation.z=.24
  rock(v,c,1.89,.02,0,.9,.15,.37).rotation.z=-.44
  rock(v,c,2.45,-.45,0,.51,.09,.19).rotation.z=-.94
 }
 for(let i=-1;i<=1;i++)rock(u,0x9b4c26,.6+i*.32,3.96,.18,.24)
}
function home(p,x,z,y=0){
 let u=group(p,x,y,z);u.rotation.y=-1.05+rnd()*.32
 const color=[0xffc55b,0xfff1dc,0x81e8d6,0xff956c,0xffefad][Math.floor(rnd()*5)],roof=[0xec4830,0x156caa,0xf06537][Math.floor(rnd()*3)]
 const h=rnd()>.42?5.4:3.1
 box(u,color,0,h/2,0,5,h,4.6)
 for(let k of [-1,1]){
  box(u,roof,k*1.39,h+.69,0,3.35,.35,5.32).rotation.z=-k*.53
  for(let j=0;j<6;j++)box(u,color,0,h+j*.25,0,4.8-.8*j,.28,4.57)
  box(u,W,k*2.4,h*.5,2.31,.25,h,.16)
 }
 box(u,0xd07a58,1.56,h+1.25,-.6,.59,1.81,.7);box(u,W,1.56,h+2.16,-.6,.77,.21,.83)
 for(let i=-1;i<2;i++)for(let j=0;j<(h>5?2:1);j++){
  const X=i*1.54,H=1.33+2.5*j
  box(u,W,X,H,2.32,1.17,1.69,.18);box(u,0x216891,X,H,2.42,.95,1.49,.08)
  box(u,W,X,H,2.49,.08,1.51,.07);box(u,W,X,H+.2,2.49,.99,.08,.07)
  box(u,W,X,H-.85,2.55,1.3,.12,.43)
  if(j){box(u,0x27983d,X,H-.65,2.56,1.13,.28,.36);for(let l=-1;l<=1;l++)rock(u,P,X+l*.39,H-.46,2.55,.17)}
 }
 for(let i=-4;i<=4;i++){box(u,i%2?W:roof,i*.5,2.51,2.94,.5,.13,1.2).rotation.x=.32;box(u,i%2?W:roof,i*.5,2.19,3.5,.5,.32,.12)}
}
function lighthouse(p,x,z){
 let u=group(p,x,0,z)
 rock(u,0x937d72,0,-1,0,6,2,5);rock(u,0x84cd49,0,0,0,5.6,1.2,4.8)
 for(let i=0;i<5;i++){cyl(u,i%2?R:W,0,1.8+i*1.95,0,1.87-i*.17,2,2.04-i*.17,18)
 if(!(i%2))box(u,N,0,1.85+i*1.95,1.96-.17*i,.56,.86,.13)}
 cyl(u,N,0,10.72,0,1.91,.38);cyl(u,0xffd645,0,11.81,0,1.09,1.98)
 for(let i=0;i<10;i++){let a=i*.628;cyl(u,N,cos(a)*1.15,11.83,sin(a)*1.15,.081,1.94);cyl(u,N,cos(a)*1.79,11.23,sin(a)*1.79,.05,.98)}
 cyl(u,N,0,12.74,0,1.54,.26);cyl(u,R,0,13.43,0,.18,1.29,1.57);cyl(u,N,0,14.4,0,.064,.96)
 let ring=mesh(u,shape('ring',()=>new T.TorusGeometry(1.8,.067,6,18)),N,0,11.65,0);ring.rotation.x=PI/2
}
function boat(p,x,z){
 let u=group(p,x,-1.23,z);u.rotation.y=rnd()*.86
 rock(u,W,0,.35,0,3,.86,1.2);box(u,N,0,3,0,.1,5.58,.1)
 for(let k of [-1,1]){
  let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute([k*.12,1.3,0,k*2.28,1.3,0,k*.12,k===1?4.44:5.66,0],3));g.computeVertexNormals()
  let o=mesh(u,g,k===1?W:[Y,R,A][Math.floor(rnd()*3)],0,0,0);o.material.side=T.DoubleSide
 }
}
function arch(p,finish){
 let logo=tex(1024,144,(g,w,h)=>{
 g.fillStyle='#122b50';g.fillRect(0,0,w,h)
 g.fillStyle='white';for(let i=0;i<6;i++)for(let j=0;j<4;j++)if((i+j)%2)for(let x of [0,808])g.fillRect(x+36*i,j*36,36,36)
 g.fillStyle='#ffdb3a';g.textAlign='center';g.font='italic 900 89px Arial';g.fillText(finish?'FINISH':'SUNNY BAY',510,105)})
 for(let k of [-1,1]){
  box(p,N,6.88*k,3,0,.55,6,.55);box(p,Y,6.88*k,1.4,0,.8,2.8,.79)
  for(let j=0;j<3;j++)box(p,W,6.88*k,1+j*.6,0,.83,.24,.82)
 }
 box(p,Y,0,6,0,14.5,2.26,.64);sign(p,logo,0,6,.34,14.22,2)
 for(let i=-7;i<=7;i++)for(let j=0;j<2;j++)box(p,(i+j)%2?N:W,i*.83,.02,j*.8,.831,.016,.8)
}
const ocean=box(scene,0x02cee0,0,-1.52,-500,360,.5,1450)
const chunks=[]
for(let s=-40;s<circuit+160;s+=40){
 let p=group(scene);chunks.push({p,s})
 for(let j=s;j<s+40;j+=2){
  let u=relative(p,j+1),len=2.07/Math.cos(yaw(j+1))
  box(u,0x657598,0,-.22,0,13.9,.44,len+.32)
  box(u,0xe0b57a,0,-1.1,0,14,.96,len+.34)
  for(let k of [-1,1]){
   box(u,W,k*6,.012,0,.14,.016,len)
   box(u,j%4?W:R,k*6.53,j%4?.049:.054,0,.86,.12,len+.23)
   if(j%6===0)box(u,0xfff5cf,k*2,.013,0,.13,.013,len*1.24)
   if(j%4===0){box(u,W,7.23*k,.45,0,.25,1.15,.25);box(u,Y,7.23*k,1.04,0,.27,.2,.27)}
   box(u,W,7.22*k,.75,0,.18,.24,len+.12)
  }
  if(j%10===0){
   const x=path(j)
   rock(p,0xffdb92,x-8,-1.61,-j,4.5,1,7)
   rock(p,0x89d547,x+17,-1.19,-j,14,1.48,10)
   if(j%30!==0&&j!==10)palm(p,x-8.78,-.93,-j,4+rnd()*2)
   if(j%20===0)palm(p,x+8.85,0,-j,5+rnd()*2)
   home(p,x+13,-j)
   for(let i=0;i<5;i++){
    let a=x+8+rnd()*2,b=-j+rnd()*7
    rock(p,[0x31af57,0x78c93c,0x23995b][i%3],a,.33,b,.95,.67,1.28)
    for(let k=0;k<3;k++)rock(p,[W,Y,P][i%3],a-.6,.75,b+.38*k,.145)
   }
   rock(p,0x50bb75,x+32,0,-j,12,6+rnd()*11,18)
   rock(p,0x91d63e,x+28,1,-j,10,4+rnd()*5,10)
   if(j%40===0)boat(p,x-23-rnd()*13,-j)
  }
 }
 for(let i=0;i<65;i++)box(p,i%3?0x7ef6f4:W,path(s)-10-rnd()*55,-1.26,-s-rnd()*40,rnd()*3+.4,.012,.08+rnd()*.17)
 if(s%160===0){lighthouse(p,path(s+34)-(s===0?22:17),-s-34);rock(p,0x73cfa7,-63,0,-s-50,18,12,15)}
 batch(p)
}
const distant=group(scene)
for(let j=0;j<27;j++){
 let x=rnd()*300-150,y=7+rnd()*43,z=-68-rnd()*74;for(let k=-2;k<=2;k++)rock(distant,0xffffff,x+k*4,y,z,7,7-Math.abs(k)*2,5)
}
for(let j=0;j<3;j++){
 let u=group(distant,[-32,19,-64][j],[17,23,21][j],[-48,-77,-93][j])
 for(let i=0;i<10;i++)rock(u,i%2?W:[0xff455c,Y,B][j],cos(i*.628)*2.15,0,sin(i*.628)*2.15,1.62,4.23,1.62)
 cyl(u,0xdd8855,0,-5.48,0,.89,1.12,.75);for(let k of [-1,1])rod(u,N,[.59*k,-5,0],[1.56*k,-3,0],.05)
}
batch(distant)
const startLine=relative(scene,17),endLine=group(scene);arch(startLine,false);arch(endLine,true)
function scenery(s,time){
 for(const c of chunks)c.p.visible=c.s>s-63&&c.s<s+148
 sky.position.copy(cam.position);distant.position.set(path(s)*.55+sin(time*.12)*2,0,-s)
}
