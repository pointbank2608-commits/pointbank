/* Miniature seaside board. All objects are built from local geometry. */
function makeWorld(canvas, castList, tiles, people) {
 const T=THREE, pi=Math.PI,tau=pi*2, sin=Math.sin,cos=Math.cos
 let seed=17;const random=()=> (seed=(seed*16807)%2147483647)/2147483647
 const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'high-performance'})
 const scene=new T.Scene(),cam=new T.OrthographicCamera(-10,10,8,-8,.1,110)
 cam.position.set(0,33,28);cam.lookAt(0,0,0)
 scene.add(new T.HemisphereLight(0xfffaff,0xc8b0e1,1.32))
 const sun=new T.DirectionalLight(0xfff2cf,2.02);sun.position.set(-8,16,7);scene.add(sun)
 const materials=new Map(),geo=new Map(),cache=(k,f)=>{if(!geo.has(k))geo.set(k,f());return geo.get(k)}
 const paint=c=>{if(c.isMaterial)return c;if(!materials.has(c))materials.set(c,new T.MeshLambertMaterial({color:c}));return materials.get(c)}
 const add=(p,o,x=0,y=0,z=0)=>{o.position.set(x,y,z);p.add(o);return o}
 const group=(p,...args)=>add(p,new T.Group(),...args)
 function mesh(p,g,c,x,y,z,a=1,b=1,d=1){let o=add(p,new T.Mesh(g,paint(c)),x,y,z);o.scale.set(a,b,d);return o}
 const ballGeo=new T.SphereGeometry(1,16,12),cube=new T.BoxGeometry()
 const ball=(p,c,x,y,z,r,h=r,w=r)=>mesh(p,ballGeo,c,x,y,z,r,h,w)
 function cyl(p,c,x,y,z,r,h,b=r,n=24){return mesh(p,cache('C'+[r,b,h,n],()=>new T.CylinderGeometry(r,b,h,n)),c,x,y,z)}
 function block(p,c,x,y,z,w,h,d,r=0){
  if(!r)return mesh(p,cube,c,x,y,z,w,h,d)
  let g=cache('R'+[w,h,d,r],()=>{
   let q=new T.Shape(),a=w/2,b=d/2,e=Math.min(r*.36,h*.42)
   q.moveTo(-a+r,-b);q.lineTo(a-r,-b);q.quadraticCurveTo(a,-b,a,-b+r);q.lineTo(a,b-r);q.quadraticCurveTo(a,b,a-r,b);q.lineTo(-a+r,b);q.quadraticCurveTo(-a,b,-a,b-r);q.lineTo(-a,-b+r);q.quadraticCurveTo(-a,-b,-a+r,-b)
   return new T.ExtrudeGeometry(q,{depth:h-2*e,bevelThickness:e,bevelSize:e*.65,bevelSegments:2,curveSegments:4}).center().rotateX(-pi/2)
  });return mesh(p,g,c,x,y,z)
 }
 function rod(p,c,start,end,r){const a=new T.Vector3(...start),b=new T.Vector3(...end),delta=b.clone().sub(a)
  let obj=cyl(p,c,...a.lerp(b,.5).toArray(),r,delta.length(),r,8);obj.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize());return obj}
 const ring=(p,c,x,y,z,r,t)=>mesh(p,cache('O'+[r,t],()=>new T.TorusGeometry(r,t,8,48)),c,x,y,z)
 // Combine stationary geometry in a local coordinate system for fewer draw calls.
 const batchMat=new T.MeshPhongMaterial({vertexColors:true,shininess:26,specular:0x222136})
 function batch(root){
  const vertices=[],colors=[],normals=[],v=new T.Vector3(),mat=new T.Matrix4(),nm=new T.Matrix3(),list=[]
  root.updateWorldMatrix(true,true)
  let inv=root.matrixWorld.clone().invert()
  root.traverse(o=>{
    if(!o.isMesh||o.material.transparent||o.material===batchMat||o.material.map)return
    list.push(o);const g=o.geometry,{position,normal}=g.attributes,c=o.material.color
    mat.multiplyMatrices(inv,o.matrixWorld);nm.getNormalMatrix(mat)
    for(let i=0;i<(g.index?.count??position.count);i++){
      let k=g.index?g.index.getX(i):i
      v.fromBufferAttribute(position,k).applyMatrix4(mat);vertices.push(v.x,v.y,v.z)
      v.fromBufferAttribute(normal,k).applyMatrix3(nm).normalize();normals.push(v.x,v.y,v.z)
      colors.push(c.r,c.g,c.b)
    }
  })
  for(const o of list)o.removeFromParent()
  const g=new T.BufferGeometry()
  for(const [n,a] of [['position',vertices],['normal',normals],['color',colors]])g.setAttribute(n,new T.Float32BufferAttribute(a,3))
  if(vertices.length)mesh(root,g,batchMat)
 }
 const white=0xfff9ea,red=0xff4945,blue=0x1373bc,navy=0x23335e,gold=0xffbd1e,wood=0xb96632,green=0x43b847,pink=0xff749a
 const lit=new T.MeshBasicMaterial({color:0xfff991})
 // A single animated surface for the archipelago, with shallow water and moving foam.
 // Expand the terrain and paths together. Markers, pawns and effects keep
 // their own size, so the extra distance becomes open space between stops.
 const spacing=1.38
 const seaSurface=new T.ShaderMaterial({
   uniforms:{time:{value:0},spacing:{value:spacing}},
   vertexShader:`varying vec2 point;
    void main(){vec4 world=modelMatrix*vec4(position,1.);point=world.xz;gl_Position=projectionMatrix*viewMatrix*world;}`,
   fragmentShader:`uniform float time,spacing; varying vec2 point;
    float coast(vec2 p,float z){return (length((p-vec2(.96,z))/vec2(6.23,4.61))-1.)*5.;}
    void main(){
      vec2 p=point/spacing; float t=time;
      vec2 a=pow(abs(p/vec2(11.35,7.3)),vec2(2.5));
      float d=7.*(pow(a.x+a.y,.4)-1.);
      d=min(d,min(coast(p,12.56),coast(-p,12.56)));
      d=min(d,min(coast(vec2(-p.y,p.x),16.28),coast(vec2(p.y,-p.x),16.28)));
      float w=sin(p.x*2.+sin(p.y*2.+t))*.53+sin(p.y*4.+t)*.34+cos(p.x*4.-1.2*t)*.21;
      float r=d+.14*w+.09*sin(1.7*t);
      vec3 c=mix(vec3(.012,.45,.83),vec3(.02,.78,.88),exp(-max(r,0.)*.25));
      c=mix(c,vec3(.33,.97,.88),1.-smoothstep(.0,1.7,r));
      c+=vec3(.045,.028,.024)*w;
      float band=abs(fract(r*.97+.34*t)-.5);
      float foam=(1.-smoothstep(.02,.11,band))*(1.-smoothstep(.12,1.46,r));
      c=mix(c,vec3(.94,1.,1.),max(.85*foam,1.-smoothstep(-.12,.07,r)));
      float glint=sin(14.*p.y+2.*w+t)*.53+sin(3.*p.x+2.*w-1.2*t)*.47;
      c+=smoothstep(.91,.99,glint)*vec3(.40,.24,.17);
      // The sea palette is specified in display colors. The focus pass uses linear RGB.
      c=max(c,vec3(0.));
      gl_FragColor=vec4(mix(pow((c+.055)/1.055,vec3(2.4)),c/12.92,vec3(lessThan(c,vec3(.04045)))),1.);
      #include <colorspace_fragment>
    }`
 })
 const seaBase=mesh(scene,new T.PlaneGeometry(240,240),seaSurface,0,-.775,0)
 seaBase.rotation.x=-pi/2
 renderer.shadowMap.enabled=true
 renderer.shadowMap.type=T.PCFSoftShadowMap
 renderer.shadowMap.autoUpdate=false
 renderer.shadowMap.needsUpdate=true
 sun.castShadow=true
 sun.position.set(-18,31,13)
 Object.assign(sun.shadow.camera,{left:-32,right:32,top:31,bottom:-31,near:1,far:84})
 sun.shadow.camera.updateProjectionMatrix()
 sun.shadow.mapSize.set(2048,2048)
 sun.shadow.bias=-.00024;sun.shadow.normalBias=.035
 const rimLight=new T.DirectionalLight(0xffe9bf,.68)
 rimLight.position.set(4,7,-8);scene.add(rimLight)
 const island=group(scene),terrain=group(island),ground=group(terrain),moving=[],pawns=[]
 terrain.scale.set(spacing,1,spacing)
 const shadeCanvas=document.createElement('canvas');shadeCanvas.width=shadeCanvas.height=64
 const sc=shadeCanvas.getContext('2d'),grad=sc.createRadialGradient(32,32,0,32,32,32)
 grad.addColorStop(0,'rgba(34,28,70,.39)');grad.addColorStop(.58,'rgba(32,27,55,.21)');grad.addColorStop(1,'rgba(32,28,50,0)');sc.fillStyle=grad;sc.fillRect(0,0,64,64)
 const shadeMat=new T.MeshBasicMaterial({map:new T.CanvasTexture(shadeCanvas),transparent:true,depthWrite:false})
 function shade(p,x,y,z,a,b=a){const sh=mesh(p,cache('plane',()=>new T.PlaneGeometry()),shadeMat,x,y+.01,z,a*2,b*2);sh.rotation.x=-pi/2;return sh}
 function palm(p,x,z,s){
   const tree=group(p,x,0,z);tree.scale.setScalar(s);tree.rotation.y=random()*tau
   shade(tree,0,0,0,1.05,.73)
   for(let i=0;i<6;i++)cyl(tree,i%2?wood:0xde8840,.16*sin(i*.45),.14+i*.24,0,.106,.27,.146,9)
   for(let j=0;j<8;j++){
     const leaf=group(tree,.12,1.42,0);leaf.rotation.y=j*pi/4
     for(let k=0;k<3;k++){let a=ball(leaf,[0x51b435,0x91d530,0x22a64c][j%3],.25+k*.26,.13+.15*(j%2)-.1*k*k,0,.38-.05*k,.108,.22-.024*k);a.rotation.z=.47-k*.65}
   }
   for(let k=-1;k<2;k++)ball(tree,k?0xbd6626:wood,.16+k*.18,1.28,.15,.13)
 }
 function bush(p,x,z,s){
   shade(p,x,.01,z,s*1.5,s)
   ball(p,0x35ad47,x,s*.56,z,s,s*.82,s*.83)
   ball(p,0x94d237,x-.31*s,s*.88,z-.18*s,s*.72,s*.6,s*.7)
   for(let n=0;n<3;n++)ball(p,[white,0xff6970,gold][n],x+(.5-n*.41)*s,s*1.2,z+.42*s,.064)
 }
 function pine(p,x,z,s){
   shade(p,x+.08,.01,z,s*.8)
   cyl(p,wood,x,s*.21,z,.105,s*.42)
   for(let i=0;i<3;i++)cyl(p,[0x138c57,0x25b561,0x76d735][i],x,s*(.55+.27*i),z,.05,s*.64,s*(.5-.09*i),9)
 }
 function star(p,x,y,z,s,c=gold){
   const path=new T.Shape()
   for(let j=0;j<10;j++){let a=j*pi/5,r=j%2?.53:1;path[j?'lineTo':'moveTo'](r*sin(a),r*cos(a))}path.closePath()
   return mesh(p,cache('star',()=>new T.ExtrudeGeometry(path,{depth:.25,bevelSize:.08,bevelThickness:.08,bevelSegments:2}).center()),c,x,y,z,s,s,s)
 }
 function house(p,level,n,owner){
   let hh=.47+level*.31,roof=[0xe85342,0x199fde,0xff9a18,0x9a61e5,0x21b896][n%5]
   if(owner>=0)roof=people[owner].tone
   const s=[.89,1,1.04,1.09][level];p.scale.setScalar(s);p.rotation.y=(n%3-1)*.125
   block(p,0xdd9353,0,.095,0,1.15,.19,.85,.067)
   block(p,level?white:0xffe1a7,0,hh/2+.08,0,1.12,hh,.84,.072)
   block(p,0x704134,0,.275,.45,.253,.405,.056,.05)
   for(let k=0;k<=level;k++)for(let x of [-.362,.362]){
     block(p,0x5c4d52,x,.33+k*.31,.45,.237,.249,.04)
     block(p,0x5fd7f0,x,.34+k*.31,.48,.181,.174,.03)
     block(p,white,x,.219+k*.31,.49,.26,.04,.05)
   }
   if(n%3===1||level===3){
     block(p,roof,0,hh+.19,0,1.28,.27,1.02,.095)
     for(let i=-3;i<=3;i++){let c=i%2?roof:white;block(p,c,i*.18,hh+.115,.48,.18,.14,.41,.025).rotation.x=.28;ball(p,c,i*.18,hh+.027,.66,.093,.065,.078)}
     if(level===3){cyl(p,0x315f82,0,hh+.56,0,.25,.51);cyl(p,roof,0,hh+.98,0,.045,.41,.48);ball(p,gold,0,hh+1.2,0,.082)}
   }else{
     const r=group(p,0,hh+.068,0)
     const sh=new T.Shape();sh.moveTo(-.62,0);sh.lineTo(0,.48);sh.lineTo(.62,0);sh.closePath()
     mesh(r,cache('gable',()=>new T.ExtrudeGeometry(sh,{depth:.86,bevelEnabled:false})),white,0,0,-.43)
     for(let sign of [-1,1])block(r,roof,.33*sign,.243,0,.87,.15,1.15,.049).rotation.z=-sign*.66
     ball(r,blue,0,.19,.44,.102,.102,.03)
     block(r,0xc46841,.33,.44,-.19,.19,.45,.22,.025)
   }
   if(level>=1){
    let a=group(p,-.48,hh+.62,.08)
    cyl(a,navy,0,0,0,.027,1.04)
    block(a,roof,.231,.405,0,.45,.307,.05,.033)
    star(a,.206,.411,.045,.119,white)
   }
 }
 // Curving coastal trail. The three extra stops are on the crossing.
 const coords=[[0,5.1],[2.24,5.2],[4.52,5.03],[6.59,4.49],[8.16,3.38],[8.94,1.74],[9.1,0],[8.92,-1.76],[8.08,-3.36],[6.53,-4.53],[4.47,-5.01],[2.24,-5.19],[0,-5.08],[-2.24,-5.19],[-4.47,-5.01],[-6.53,-4.53],[-8.08,-3.36],[-8.92,-1.76],[-9.1,0],[-8.94,1.74],[-8.16,3.38],[-6.59,4.49],[-4.52,5.03],[-2.24,5.2],[0,2.56],[0,0],[0,-2.56]].map(([x,z],i)=>({x,z,y:i<24?.21:.72+.25*cos(z*.56)}))
 const palette=[0xff5166,0x13aaf6,0x17c689,0xffae12]
 const features=[],track=group(terrain)
 const feature=(x,z)=>{const f=group(terrain,x,0,z);features.push(f);return f}
 function land(c,y,rx,rz,off=0){
   const shape=new T.Shape()
   const points=[]
   for(let i=0;i<80;i++){let a=i*tau/80,w=1+.014*cos(a*9)+.016*sin(a*5)
    points.push(new T.Vector2(rx*Math.sign(cos(a))*Math.abs(cos(a))**.81*w,rz*Math.sign(sin(a))*Math.abs(sin(a))**.79*w))}
   shape.setFromPoints(points);shape.closePath()
   mesh(ground,new T.ExtrudeGeometry(shape,{depth:.17,bevelThickness:.11,bevelSize:.11,bevelSegments:3}).rotateX(-pi/2),c,off,y-.28,0)
 }
 land(0x65ebe4,-.73,11.52,7.42);land(0xe2fcfa,-.68,11.16,7.20)
 land(0xe7934b,-.47,11,7);land(0xffdb87,-.26,10.95,6.96)
 land(0x75b639,-.10,10.31,6.41);land(0xa6e655,0,10.21,6.36)
 // Raised paths and a bent wooden bridge with rope rails.
 function pathSeg(a,b,c,w,y){
   let dx=a.x-b.x,dz=a.z-b.z
   let o=block(track,c,(a.x+b.x)/2,y,(a.z+b.z)/2,Math.hypot(dx,dz)+.5,.032,w,.15)
   o.rotation.y=-Math.atan2(dz,dx)
 }
 for(let i=0;i<24;i++){
   const a=coords[i],b=coords[(i+1)%24]
   pathSeg(a,b,0xefbd6f,1.49,.018);pathSeg(a,b,0xffeca9,1.39,.042)
 }
 for(let [r,c,yy] of [[1.04,0xffe4a1,.029],[.95,0x71f2ea,.064],[.88,0x1fc3d8,.095]]){
   ball(ground,c,.24,yy,0,4.18*r,.035,4.67*r)
 }
 for(let i=0;i<23;i++)ball(ground,0x93ffff,(i%2?1:-1)*(1+random()*1.8),.14,random()*5-2.5,.06+random()*.19,.012,.026)
 for(let i=-10;i<=10;i++){
   let z=.44*i,y=.25+.48*cos(z*.336)
   block(track,i%2?0xe49651:0xf2aa65,0,y,z,1.52,.165,.43,.035)
   if((i+10)%4===0)for(let x of [-.78,.78]){
     cyl(track,wood,x,y-.06,z,.064,.93);cyl(track,white,x,y+.33,z,.073,.095)
     if(i<10)rod(track,0xffdc97,[x,y+.33,z],[x,.58+.48*cos((z+1.76)*.336),z+1.76],.032)
   }
 }
 function token(p,k){
   if(k===0){for(let s of [-1,1])ball(p,white,s*.109,.01,0,.234,.292,.054)
    ball(p,white,.109,.367,0,.153,.063,.05).rotation.z=.48}
   if(k===1){
     block(p,white,0,0,0,.59,.56,.084,.04)
     block(p,palette[k],0,.064,.054,.43,.214,.038)
     for(let x of [-.16,.16]){ball(p,palette[k],x,-.17,.052,.05);block(p,white,x,-.294,0,.092,.24,.063).rotation.z=x>0?.73:-.73}
     block(p,white,0,.32,0,.25,.052,.06)
   }
   if(k===2){for(let a of [0,pi/2])block(p,white,0,0,0,.711,.261,.09,.04).rotation.z=a}
   if(k===3)star(p,0,0,0,.357,white)
 }
 // Four side trails, with their own elevation and two bridgeheads each.
 const paths=[[0,7.47],[0,9.79],[-2.08,10.46],[-3.21,12.17],[-2.83,14.09],[-1,15.38],[1.15,15.54],[3.21,14.66],[4.59,13.09],[5.19,11.18],[5.55,8.93],[6.04,6.7]]
 const shoreColors=[0x8dda51,0xffbcd3,0xd0f7ff,0xff9a49]
 // Both spans share the same cross-section and upright posts at every bend.
 function footbridge(parent,nodes){
   const spans=nodes.slice(1).map(([x,z],j)=>{
     const dx=x-nodes[j][0],dz=z-nodes[j][1],len=Math.hypot(dx,dz)
     return {nx:dz/len,nz:-dx/len,len}
   })
   const edges=nodes.map(([x,z,h],j)=>{
     const a=spans[j-1]||spans[0],b=spans[j]||a
     const w=.78/(1+a.nx*b.nx+a.nz*b.nz)
     return [-1,1].map(sign=>new T.Vector3(x+sign*w*(a.nx+b.nx),h-.12,z+sign*w*(a.nz+b.nz)))
   })
   const up=(p,y)=>[p.x,p.y+y,p.z]
   for(const pair of edges)for(const post of pair){
     cyl(parent,wood,...up(post,-.018),.097,1.04,.12,12)
     cyl(parent,white,...up(post,.49),.114,.099)
     cyl(parent,0xeeb553,...up(post,.369),.117,.073)
   }
   spans.forEach(({len},j)=>{
     const from=edges[j],to=edges[j+1]
     for(let side=0;side<2;side++){
       const a=from[side],b=to[side]
       rod(parent,0x95512b,up(a,-.148),up(b,-.148),.087)
       let prev=up(a,.37)
       for(let k=1;k<=6;k++){
         const t=k/6,pt=up(a.clone().lerp(b,t),.37-.11*sin(pi*t))
         rod(parent,0xffdb85,prev,pt,.046);prev=pt
       }
     }
     const count=Math.ceil(len/.405)
     for(let k=0;k<count;k++){
       const at=(i,t)=>from[i].clone().lerp(to[i],t/count)
       const lo=k+.014,hi=k+.986
       const quad=[at(0,lo),at(0,hi),at(1,hi),at(1,lo)]
       const v=quad.map(p=>up(p,0)).concat(quad.map(p=>up(p,-.174)))
       const triangles=[0,1,2,0,2,3,4,6,5,4,7,6]
       for(let u=0;u<4;u++){
         const n=(u+1)%4;triangles.push(u,u+4,n,n,u+4,n+4)
       }
       const geo=new T.BufferGeometry()
       geo.setAttribute('position',new T.Float32BufferAttribute(triangles.flatMap(n=>v[n]),3))
       geo.computeVertexNormals()
       mesh(parent,geo,(j+k)%2?0xe49651:0xf2aa65,0,0,0)
     }
   })
 }
 function summit(n){
   const a=n*pi/2,side=n%2?3.72:0,H=[.82,1.36,2.34,1.52][n]
   const land=group(ground);land.rotation.y=a
   const center=12.56+side
   let p=group(land,.96,H,center);p.rotation.y=-a
   p.scale.set(1/spacing,n===0?.82:1,1/spacing)
   function terrace(c,y,rx,rz,h,r=.96){
     let s=cyl(land,c,.96,y-h/2,center,r,h,1,32);s.scale.set(rx,1,rz)
   }
   terrace(0x8dfff5,-.75,6.29,4.69,.18)
   terrace(0xfffde5,-.67,6.08,4.52,.1)
   terrace(0xbd6c4a,H-.41,5.89,4.29,H+.23,.924)
   terrace(0xfcba6a,H-.26,5.67,4.11,.32)
   terrace(shoreColors[n],H,5.52,4.04,.31)
   let arc=[]
   paths.forEach(([x,z],i)=>{
     const h=H*(i===0?.63:i===11?.54:1)+.21
     z+=side*(i===11?.76:1)
     if(i===11&&side)x+=.04
     arc.push([x,z,h]);coords.push({x:x*cos(a)+z*sin(a),z:z*cos(a)-x*sin(a),y:h})
   })
   const loc=id=>{let o=coords[id];return [o.x*cos(a)-o.z*sin(a),o.x*sin(a)+o.z*cos(a),o.y]}
   arc.unshift(loc(n*6));arc.push(loc(n*6+3))
   // Level off at the sand instead of letting the uphill span enter the cliff.
   footbridge(land,[arc[0],arc[1],[0,center-4.07,H+.21],arc[2]])
   footbridge(land,arc.slice(9))
   for(let i=3;i<10;i++){
     const [x,z,h]=arc[i-1],[X,Z,H2]=arc[i],l=Math.hypot(X-x,Z-z)
     const road=group(land,x,h-.18,z)
     road.rotation.y=Math.atan2(X-x,Z-z);road.rotation.x=-Math.atan2(H2-h,l);road.rotation.order='YXZ'
     block(road,0xffeca9,0,-.015,l/2,1.39,.052,l+.2)
     cyl(land,0xffeca9,x,h-.195,z,.695,.052)
   }
   for(let j=0;j<19;j++){
     const r=j*tau/19,x=.96+5.61*cos(r),z=center+4.11*sin(r)
     let y=-.27+random()*.32
     cyl(land,[0xd8814e,0xa05543,0xf9a159][j%3],x,y,z,.35,.89,.53,7)
     if(j%3===1)ball(land,white,x,.18+y,z,.38,.17,.38)
   }
   const details=group(p)
   if(n===0){
    // Emerald castle
    for(let j=-1;j<=1;j++){
     let h=j?1.96:3.28,x=j*1.22,z=j?.26:-.28
     cyl(p,white,x,h*.5,z,.64,h,.77,14)
     for(let k=0;k<3;k++)cyl(p,0x71cfe2,x,h*(.12+.405*k),z,.753-k*.033,.137)
     cyl(p,j?0x2774e9:0xec3f60,x,h+.62,z,.03,1.46,.87,14)
     ball(p,gold,x,h+1.39,z,.143);cyl(p,wood,x,h+1.76,z,.031,.79)
     block(p,j?red:0x0e92e4,x+.34,h+1.95,z,.644,.39,.052)
     block(p,navy,x,h*.59,z+.65,.31,.53,.087)
    }
    block(p,wood,0,.59,.67,.86,1.16,.27,.125)
    star(p,0,1.72,.75,.29)
   }else if(n===1){
    // Strawberry dome with striped wafer trees.
    cyl(p,0xff6d90,0,.71,0,1.39,1.44,1.46)
    ball(p,white,0,1.56,0,1.54,.91,1.54)
    for(let j=0;j<12;j++){
     let a=j*tau/12
     ball(p,0xffefe8,1.3*cos(a),1.41,1.3*sin(a),.32,.42,.32)
     ball(p,red,cos(a),2.18,sin(a),.212,.26,.212)
    }
    ball(p,red,0,2.73,0,.492,.54,.492)
    for(let s of [-1,1]){
     cyl(p,white,s*1.68,1.16,0,.089,2.38)
     ball(p,0xff7ba9,s*1.68,2.47,0,.69,.85,.69)
     ring(p,white,s*1.68,2.47,.58,.34,.1)
    }
    block(p,0x995c58,0,.55,1.42,.72,1.13,.128,.1)
   }else if(n===2){
    for(let i=-1;i<=1;i++){
     let h=i?2.37:3.52
     cyl(p,0x5ba7ec,i*.99,h/2,-.38,.16,h,1.41,8)
     cyl(p,white,i*.99,h*.829,-.38,.1,h*.42,.76,8)
    }
    for(let i=0;i<3;i++)ball(p,white,.4,.47+i*.66,1.14,.541-i*.08)
    for(let x of [.24,.56])ball(p,navy,x,1.87,1.488,.052)
    ball(p,gold,.4,1.74,1.534,.093)
    cyl(p,red,.4,1.42,1.14,.39,.11)
    for(let i=0;i<19;i++){let v=ball(details,white,random()*3-1.5,0,random()*2-1,.057)
      moving.push(t=>v.position.y=4-(i+t*.66)%4)}
   }else{
    for(let j=0;j<4;j++)cyl(p,[0x8f544e,0x794256,0x592e41,0xff4b19][j],0,.413+j*.66,0,1.71-j*.37,.78,2.08-j*.37,10)
    for(let j=0;j<7;j++){let a=j*tau/7;rod(p,0xff6e20,[.54*cos(a),2.75,.54*sin(a)],[1.9*cos(a),.42,1.9*sin(a)],.103)}
    cyl(p,lit,0,2.806,0,.567,.08)
    for(let j=0;j<13;j++){
      let v=ball(details,j%3?gold:red,0,0,0,.104)
      moving.push(t=>{let k=(j/13+t*.513)%1;v.position.set(.87*k*sin(j*6),2.75+4.8*k*(1-k),1.1*k*cos(j*6))})
    }
   }
   for(let j of [-1,1]){
    if(n===0)palm(p,j*2.42,-1.26,1.14)
    if(n===2){pine(p,j*2.43,0,1.72);ball(land,white,.96+j*2.43,H+.21,center,.79,.23,.83)}
    for(let k=0;k<3;k++)bush(p,1.68*j,k*.51-.61,.35)
   }
   // These props are animated, keep them outside the static batch.
   terrain.attach(details)
 }
 for(let i=0;i<4;i++)summit(i)

 const treasures=[]
 for(let id of lootSpots){
    let {x,y,z}=coords[id],p=group(island,x,y+.75,z)
    // Raised gold rim, stamped star on both faces and a ridged edge.
    const coin=group(p)
    const disc=(color,r,d,z)=>{cyl(coin,color,0,0,z,r,d,r,32).rotation.x=pi/2}
    disc(0xd87808,.449,.136,0)
    for(const side of [1,-1]){
      disc(0xffc021,.43,.026,side*.068)
      ring(coin,0xffef89,0,0,side*.087,.377,.032)
      star(coin,0,0,side*.107,.245,0xfff2a6)
    }
    for(let j=0;j<12;j++)ball(coin,0xfda510,.444*sin(j*pi/6),.444*cos(j*pi/6),0,.017,.017,.05)
    p.position.x*=spacing;p.position.z*=spacing
    batch(p);treasures.push({id,p,y})
 }
 coords.forEach(({x,z,y},i)=>{
  let k=tiles[i],c=palette[k],r=i>=24?.707:.765
  const p=group(track,x,y,z)
  p.scale.set(1/spacing,1,1/spacing)
  shade(p,0,-.115,.04,r*1.39,r*1.32)
  cyl(p,0xa46036,0,-.056,0,r,.18,r*.95,32)
  cyl(p,white,0,.021,0,r,.135,r,32)
  cyl(p,c,0,.101,0,r-.078,.066,r-.059,32)
  let icon=group(p,0,.159,0);icon.rotation.x=-pi/2;token(icon,k)
 })
 batch(track)
 // Shore plants & pebble clusters.
 for(let j=0;j<58;j++){
   let a=j*tau/58,x=9.94*cos(a),z=6.2*sin(a)
   if(Math.abs(z)>4.4&&Math.abs(x)<5.8&&j%3)continue
   if(coords.some(c=>Math.hypot(c.x-x,c.z-z)<1.29))continue
   if(j%4===0)bush(ground,x,z,.32)
   else ball(ground,j%2?0xfff0c2:0xfffdde,1.04*x,-.19,z*1.07,.13,.108,.188)
 }
 for(let side of [1,-1]){
   for(let j=0;j<8;j++){
     let x=side*(1.34+random()*5.22),z=(j%2?1:-1)*(2.4+random()*1.2)
     if(Math.abs(x)>5.5)z*=.74
     if((Math.abs(x)<3&&Math.abs(z)<3.3)||(side>0&&z>2.15))continue
     if(j%5===0)pine(ground,x,z,.85+random()*.58);else bush(ground,x,z,.28+random()*.22)
   }
   for(let z of [-1.5,-.73,.12,1.16])bush(ground,side*(7.33+random()*.28),z,.35+random()*.15)
   palm(ground,side*6.98,-1.42,.94);palm(ground,side*6.68,1.72,.83)
   for(let j=0;j<7;j++){
     let x=side*(1.33+random()*5.34),z=3.77-.024*x*x+random()*.29
     ball(ground,j%2?0xfffeab:0xffc76f,x,.09,z,.08,.088,.075)
   }
 }
 // Backdrop islands.
 for(let [x,z,s] of [[-10,-5.99,.8],[10.15,-5.4,.68],[-10.24,5.47,.55],[10.6,5.9,.68]]){
   let p=group(ground,x,-.71,z);p.scale.setScalar(s)
   cyl(p,0x93f9f4,0,0,0,1.58,.12,1.75);cyl(p,0xffd584,0,.12,0,1.34,.23,1.56)
   ball(p,0x92da45,0,.21,0,1.08,.17,.97);palm(p,.16,-.22,1.46);bush(p,-.59,.36,.42)
 }
 // Landmarks change independently with correct answers.
 const lamp=feature(-4.42,-.24), ferry=feature(2.12,1.59), turn=feature(4.9,-.28), wind=feature(-6.48,-.47)
 const garden=feature(0,0), train=feature(0,0), balloons=feature(0,0), fountain=feature(0,0)
 const flags=feature(0,0), homes=feature(0,0), lanterns=feature(0,0), floats=feature(0,0)
 const goals=[[-4.42,-.24],[2.12,1.59],[4.9,-.28],[-6.48,-.47],[-3,3.5],[5,2.5],[6,-2.4],[-1.93,-.75],[0,-3.6],[-5,2.35],[0,2.6],[0,0]]
  function tower(x,z){
   const p=group(ground,x,.07,z)
   shade(p,0,.04,.03,1.3,.9)
   cyl(p,0xe48a48,0,.12,0,.95,.26,1.06,12);cyl(p,0xffedb4,0,.29,0,.9,.14,.95,12)
   for(let i=0;i<5;i++)cyl(p,i%2?red:white,0,.57+i*.432,0,.65-i*.052,.44,.706-i*.052)
   block(p,navy,0,.7,.68,.4,.6,.12,.07)
   for(let i=0;i<3;i++)ball(p,0x175c81,0,1.14+i*.52,.63-i*.064,.116,.147,.069)
   cyl(p,navy,0,2.56,0,.67,.16,.63)
   cyl(p,0x507395,0,2.92,0,.41,.65)
   for(let i=0;i<8;i++){let x=.55*cos(i*pi/4),z=.55*sin(i*pi/4);cyl(p,navy,x,2.78,z,.027,.39);if(i%2)cyl(p,navy,x*.72,2.98,z*.72,.044,.62)}
   ring(p,navy,0,2.96,0,.55,.032).rotation.x=pi/2
   cyl(p,red,0,3.48,0,.09,.57,.68,12);ball(p,gold,0,3.83,0,.13)
   p.rotation.y=.32
 }
 tower(-4.42,-.24)
 // Ferris wheel and hanging gondolas.
 const fair=group(terrain,4.9,.1,-.28);fair.rotation.y=-.35
 fair.scale.set(1/spacing,1,1/spacing)
 const base=group(fair);shade(base,0,.02,0,1.55,.8)
 block(base,0xffae40,0,.1,0,2.25,.22,1.1,.15)
 for(let z of [-.29,.29])for(let x of [-1,1])rod(base,0x2370bc,[x*.87,.18,z],[0,1.95,z],.096)
 const wheel=group(fair,0,1.92,0),cabins=[]
 for(let z of [-.15,.15])ring(wheel,red,0,0,z,1.55,.071)
 for(let i=0;i<10;i++){
   const x=1.55*cos(i*tau/10),y=1.55*sin(i*tau/10)
   rod(wheel,white,[0,0,0],[x,y,0],.04)
   const car=group(fair),c=[gold,0x1ac3d7,red,pink,0x9865ea][i%5]
   cabins.push(car);block(car,c,0,-.085,0,.48,.275,.43,.10);block(car,0xc9f8ff,0,.098,0,.36,.18,.34,.05);block(car,c,0,.21,0,.44,.09,.39,.06);batch(car)
 }
 for(let z of [-.24,.24])ball(wheel,gold,0,0,z,.38,.38,.15)
 ball(wheel,red,0,0,.36,.21,.21,.07);batch(wheel);batch(base)
 moving.push(now=>{let t=turn.userData.elapsed||0;wheel.rotation.z=t*.38;cabins.forEach((o,i)=>o.position.set(1.55*cos(i*tau/10+t*.38),1.92+1.55*sin(i*tau/10+t*.38),.04))})

 cyl(lamp,lit,0,2.99,0,.439,.66)
 const beam=group(lamp,0,3,0)
 for(let s of [1,-1]){let light=cyl(beam,new T.MeshBasicMaterial({color:0xfff189,transparent:true,opacity:.36,depthWrite:false}),s*1.9,0,0,.165,3.16,1.06);light.rotation.z=s*pi/2}
 moving.push(t=>beam.rotation.y=t*1.8)
 const bulbs=group(turn);bulbs.rotation.y=fair.rotation.y;bulbs.scale.copy(fair.scale)
 for(let j=0;j<18;j++)ball(bulbs,lit,1.55*cos(j*tau/18),2.02+1.55*sin(j*tau/18),.23,.092)
  function boat(parent,x,y,z,scale){
   let p=group(parent,x,y,z);p.scale.setScalar(scale);p.rotation.y=-.4
   ball(p,red,0,.09,0,.88,.26,.39);ball(p,white,0,.22,0,.86,.17,.4)
   cyl(p,wood,0,.87,0,.042,1.49)
   for(let side of [-1,1]){
    const path=new T.Shape();path.moveTo(side*.056,.46);path.lineTo(side*.056,side<0?1.61:1.38);path.lineTo(side*.686,.46);path.closePath()
    mesh(p,new T.ExtrudeGeometry(path,{depth:.06,bevelSize:.018,bevelThickness:.02}),side<0?white:gold,0,0,0)
   }
   block(p,red,.16,1.58,0,.31,.18,.055);batch(p)
   moving.push(t=>{p.rotation.z=.075*sin(t*1.7+x);p.position.y=y+sin(t*1.7+z)*.036})
 }

 boat(ferry,0,.18,0,.82);boat(terrain,8.45,-.68,5.99,.8);boat(terrain,-8.92,-.68,-5.2,.6)
 moving.push(t=>{ferry.position.x=2.04+.25*sin(t);ferry.position.z=1.54+.38*cos(t)})
 block(ground,white,-6.43,.7,-.47,1.23,1.48,1.12,.16)
 cyl(ground,0xf25f46,-6.43,1.83,-.47,.10,.91,1.1,8)
 block(ground,0x854531,-6.43,.35,.124,.4,.72,.085)
 const rotor=group(wind,0,1.58,.76)
 for(let j=0;j<4;j++){const f=group(rotor);f.rotation.z=j*pi/2
 block(f,wood,0,.61,0,.088,1.2,.089)
 block(f,0xffecb5,.103,.788,.016,.34,.78,.088,.04)
 block(f,red,.103,1.08,.052,.353,.187,.057,.028)}
 ball(rotor,gold,0,0,.136,.204);batch(rotor)
 moving.push(t=>rotor.rotation.z=-t*.93)
 // Little waterfront shops.
 for(let [j,x,z] of [[0,-5.49,1.96],[1,-4.06,2.25],[3,5.22,-2.46]]){
   let p=group(ground,x,.021,z);p.rotation.y=(x<0?.19:-.21)
   shade(p,0,0,0,1.07,.8);let h=group(p);house(h,0,j,-1)
   h.scale.setScalar(.95)
   for(let i of [-1,1])ball(homes,lit,x+i*.38,.416,z+.621,.117,.117,.076)
 }
 for(let j=0;j<20;j++){
  let x=(j%2?-1:1)*(1.49+random()*4.65),z=(j%4<2?-1:1)*(3.26+random()*.73-.018*x*x)
  if(coords.some(c=>Math.hypot(c.x-x,c.z-z)<1.18))continue
  let f=group(garden,x,.17,z);f.rotation.x=-.81
  let c=[0xff477a,0xffee42,white,0xa472ff][j%4]
  for(let k=0;k<5;k++)ball(f,c,.12*sin(k*tau/5),.12*cos(k*tau/5),0,.094,.099,.068)
  ball(f,gold,0,0,.056,.084)
 }
 batch(garden)
 // Mini rail line
 for(let j=0;j<21;j++)block(ground,wood,1.5+j*.241,.17,2.9,.104,.093,.669)
 for(let z of [2.68,3.12])block(ground,navy,3.91,.233,z,5.08,.062,.068)
 for(let j=0;j<3;j++){
   let p=group(train,-.93+j*.93,.47,2.9)
   block(p,[0x0799ce,gold,red][j],0,.16,0,.83,.45,.568,.09)
   for(let x of [-.23,.23])cyl(p,navy,x,-.067,.264,.162,.16).rotation.x=pi/2
   block(p,0xbaffff,-.12,.48,0,.447,.287,.49,.044)
   block(p,navy,-.12,.65,0,.61,.09,.637,.04)
   if(j===2)cyl(p,navy,.28,.51,0,.087,.32)
 }
 batch(train);moving.push(t=>train.position.x=3.92+1.23*sin(t*1.4))
 function bunch(p,x,z,y,s){
   const a=group(p,x,y,z);a.scale.setScalar(s)
   for(let i=0;i<3;i++){
    let h=1.4+(i%2)*.51;rod(a,white,[0,0,0],[(i-1)*.49,h,0],.019)
    ball(a,[red,gold,0x5e75ef][i],(i-1)*.49,h,0,.376,.482,.376)
    ball(a,white,(i-1)*.49-.104,h+.21,.286,.067,.099,.04)
   }
   batch(a);moving.push(t=>{a.rotation.z=.13*sin(t*1.69+x);a.position.y=y+.124*cos(2*t+x)})
 }
 bunch(balloons,6.43,-2.18,.89,.7)
 for(let i=0;i<12;i++){
    const o=ball(fountain,0xb1fcff,0,0,0,.097,.19,.102)
    moving.push(t=>{let k=(i/12+t*.71)%1;o.position.set(-2.03+.82*sin(i)*k,.26+7*k*(1-k),-.55+.96*cos(i)*k)})
 }
 for(let side of [1,-1]){
    const x=side*.92
    for(let z of [-3.6,3.6])cyl(ground,wood,x,.94,z,.053,1.94)
    for(let j=0;j<5;j++)ball(lanterns,lit,x,1.18,-3.6+j*1.8,.088)
    for(let j=0;j<2;j++){let f=star(floats,side*(2.1+1.25*j),2.32+.27*j,-2.5,.22,0xffd629);moving.push(t=>{f.rotation.y=t+j;f.position.y=2.56+.22*cos(j+t*2)})}
 }
 for(let z of [-3.6,3.6])for(let side of [-1,1]){
   block(flags,side>0?blue:red,side*1.14,1.76,z,.44,.29,.033)
 }
 batch(ground)
 // From here on every gameplay coordinate is in world units.
 for(const c of coords){c.x*=spacing;c.z*=spacing}
 for(const goal of goals){goal[0]*=spacing;goal[1]*=spacing}
 ground.traverse(o=>{if(o.isMesh&&o.material===batchMat)o.castShadow=o.receiveShadow=true})
 // Soft edge light for the mascots only. All articulated pieces still batch
 // independently, including the eyelids, ears and interchangeable expressions.
 const plush=batchMat.clone()
 plush.shininess=14;plush.specular.setHex(0x20151c)
 plush.onBeforeCompile=shader=>{
   shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
     float fuzz=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
     outgoingLight+=fuzz*(.055+.20*diffuseColor.rgb)*vec3(1.,.89,.79);
     #include <opaque_fragment>`)
 }
 function stitch(parent,color,points,r){
   const curve=new T.CatmullRomCurve3(points.map(v=>new T.Vector3(...v)))
   mesh(parent,new T.TubeGeometry(curve,12,r,7,false),color,0,0,0)
   for(const tip of [points[0],points.at(-1)])ball(parent,color,...tip,r)
 }
 function character(id){
   const p=group(island),b=group(p),color=castList[id].tone,face=[0xfff6ec,0xf5a44a,0xff9942,0xfff9eb,0xffdea3,0x60e2bd,0xffdb44,0xffeeff][id]
   const ink=0x291d32,cream=0xffebc7,coal=0x342c43
   const trim=[0xc51a51,0x2048ad,0xcf5729,0x027973,0x443288,0x005578,0xcb3921,0x942692][id]
   const fur=id===3?coal:face
   shade(p,0,0,0,.71,.51)
   ball(b,color,0,.43,0,.387,.41,.334)
   // Small travel pack, flap and brass clasp seen when walking away.
   block(b,trim,0,.49,-.303,.55,.50,.26,.105)
   block(b,color,0,.595,-.375,.56,.233,.155,.072)
   ball(b,gold,0,.535,-.456,.06,.06,.032)
   const limbs=[],eyes=[],ears=[]
   const tail=group(b,0,.36,-.25)
   if(id===2){
     stitch(tail,face,[[0,-.07,-.1],[.13,-.08,-.36],[.32,.04,-.48],[.34,.26,-.5]],.092)
     ball(tail,cream,.335,.3,-.5,.096,.129,.096)
   }else if(id===5){
     stitch(tail,face,[[0,0,0],[.19,-.1,-.34],[.45,.02,-.48],[.52,.15,-.48]],.108)
     ball(tail,gold,.52,.175,-.48,.089,.123,.087)
   }else if(id===7){
     for(const j of [-1,0,1])stitch(tail,[0xf37be0,0x9558ed,0x5dcfff][j+1],[[0,0,-.11],[.27,.1+j*.064,-.36],[.52,.03+j*.062,-.42],[.6,-.14+j*.067,-.34]],.058)
   }else ball(tail,fur,0,-.06,-.20,id===0?.165:.109)
   batch(tail)
   for(const sign of [-1,1]){
     const foot=group(b,.21*sign,.31,0),arm=group(b,.334*sign,.59,0)
     ball(foot,trim,0,-.234,.079,.178,.078,.245)
     ball(foot,white,0,-.207,.079,.18,.077,.248)
     ball(foot,color,0,-.147,.066,.173,.134,.234)
     ball(foot,white,0,-.169,.221,.145,.088,.102)
     ball(foot,cream,0,-.055,.173,.089,.022,.028)
     ball(arm,color,0,-.047,.028,.151,.158,.14)
     ball(arm,trim,0,-.136,.034,.143,.061,.144)
     ball(arm,fur,0,-.237,.046,.132,.146,.133)
     ball(arm,fur,-sign*.091,-.205,.124,.062,.073,.069)
     batch(arm);batch(foot);limbs.push({sign,arm,foot})
   }
   const head=group(b,0,1.06,.02);head.rotation.x=-.69
   const skull=cache('cheeky',()=>{
     const g=new T.SphereGeometry(1,40,28),v=g.attributes.position
     for(let j=0;j<v.count;j++){
       const y=v.getY(j)
       v.setX(j,v.getX(j)*(1-.10*y+.045*Math.exp(-10*(y+.32)**2)))
     }
     g.computeVertexNormals();return g
   })
   mesh(head,skull,face,0,0,0,.588,.502,.514)
   if(id===2){
     // Rounded tabby markings follow the forehead.
     for(let j=-1;j<=1;j++){
       const stripe=group(head);stripe.rotation.y=j*.26
       stitch(stripe,0xc95128,[[0,.466,.18],[0,.41,.291],[0,.34,.375],[0,j?.31:.25,j?.399:.443]],.032)
     }
   }
   if(id===3){
     stitch(head,0x18935a,[[0,.45,0],[-.014,.545,0],[0,.595,0]],.031)
     for(const s of [-1,1]){
       const leaf=group(head,s*.133,s>0?.663:.632,.025);leaf.rotation.z=s>0?.57:-.33
       ball(leaf,s>0?0x63cf4e:0xa5e848,0,0,0,.184,.092,.075)
       ball(leaf,0xe1ff8b,-s*.022,0,.069,.113,.009,.014)
     }
   }
   if(id===4){
     const cap=group(head,-.112,.444,.07)
     cap.rotation.z=.24
     ball(cap,0x572c9e,0,-.034,.012,.35,.087,.329)
     ball(cap,0x9164ef,0,.026,0,.419,.132,.379)
     ball(cap,0x6437bb,0,.165,0,.057,.041,.056)
     star(cap,-.079,.032,.375,.094,gold)
   }else if(id===5){
     for(let j=0;j<4;j++)ball(head,0x00b6a3,0,.457-j*j*.038,.056-j*.17,.105,.154,.122)
     ball(head,0xb1ffe3,0,.352,.358,.071,.082,.052)
   }else if(id===6){
     for(let j=-1;j<=1;j++)ball(head,j?0xffae14:0xffc118,j*.097,.507-j*j*.042,.034,.069,.148,.071).rotation.z=-.49*j+.24
   }else if(id===7){
     for(let j=0;j<5;j++){
       const lock=group(head)
       lock.rotation.x=-j*.56
       ball(lock,j%2?0x9772ff:0xf481e1,0,.462,0,.207,.112,.217)
     }
     for(let j=0;j<4;j++)cyl(head,j%2?0xffe784:gold,0,.51+j*.089,.146,.092-j*.029,.095,.132-j*.029)
     ball(head,0x95daff,-.217,.348,.304,.117,.22,.092).rotation.z=-.83
     ball(head,0xa375ff,.154,.381,.289,.119,.216,.107).rotation.z=.96
     ball(head,0xff8ed3,-.022,.366,.369,.113,.207,.082).rotation.z=-1.08
   }
   for(let sign of [-1,1]){
     const ear=group(head,sign*.22,.46,-.116)
     if(id===0){
       ball(ear,face,0,.143,0,.172,.384,.146)
       ball(ear,0xf58093,0,.177,.097,.101,.292,.064)
       ball(ear,0xffb8b5,0,.117,.134,.078,.197,.039)
       if(sign>0){
         const flower=group(ear,.057,.012,.269)
         for(let j=0;j<5;j++)ball(flower,0xff4270,.095*sin(j*tau/5),.095*cos(j*tau/5),0,.079,.081,.049)
         ball(flower,0xffd23e,0,0,.043,.077,.077,.055)
         ball(flower,white,-.02,.03,.09,.015)
       }
     }else if(id===1||id===3){
       ball(ear,fur,sign*.176,-.115,.101,.221,.221,.159)
       ball(ear,id===1?0xad542b:0x594558,sign*.18,-.11,.214,.139,.14,.058)
       if(id===1)ball(ear,0xffaa7b,sign*.18,-.143,.242,.099,.089,.038)
     }else if(id===4){
       ball(ear,0x9e4b30,sign*.41,-.414,.13,.177,.355,.16).rotation.z=sign*.24
       ball(ear,0xbc6237,sign*.44,-.54,.22,.129,.186,.091)
     }else if(id===5){
       const fin=group(ear,sign*.276,-.163,.081)
       fin.rotation.z=-sign*.64
       ball(fin,0x00aa99,0,0,0,.154,.255,.086)
       ball(fin,0xb9ff72,.015*sign,.014,.065,.105,.192,.037)
       cyl(ear,gold,.04*sign,.059,.125,.03,.325,.112)
       ball(ear,0xffef97,.04*sign,.216,.125,.037)
       ball(head,0xb1ffe3,sign*.15,.282,.405,.041)
       const wing=group(b,sign*.265,.52,-.268)
       wing.rotation.z=-sign*.64
       for(let j=0;j<3;j++)ball(wing,j===1?0x00bcab:0x049699,sign*j*.101,.113-j*.089,0,.115,.248-j*.035,.062)
     }else if(id===6){
       for(let j=0;j<2;j++)ball(ear,face,sign*(.35+j*.054),-.294-j*.074,.189,.106,.057,.071).rotation.z=sign*.36
     }else if(id===7){
       ball(ear,face,sign*.136,.022,.085,.137,.221,.102).rotation.z=-sign*.22
       ball(ear,0xf89bbf,sign*.136,.042,.158,.083,.143,.045).rotation.z=-sign*.22
       star(head,.405*sign,-.05,.399,.046,gold)
     }else{
       const triangle=new T.Shape()
       triangle.moveTo(-.192,-.13);triangle.quadraticCurveTo(-.145,.034,-.038,.226)
       triangle.quadraticCurveTo(0,.293,.038,.226);triangle.lineTo(.192,-.13);triangle.closePath()
       const g=cache('kitten-ear',()=>new T.ExtrudeGeometry(triangle,{depth:.114,bevelSize:.046,bevelThickness:.068,bevelSegments:4}))
       const outer=group(ear,sign*.155,-.067,.066)
       outer.rotation.z=-sign*.06
       mesh(outer,g,face,0,0,0);mesh(outer,g,0xef8071,0,.011,.148,.57,.64,.32)
       for(let n=0;n<2;n++)stitch(head,0x8b4331,[[sign*.423,-.122-.058*n,.365],[sign*.53,-.105-.08*n,.337],[sign*.642,-.08-.128*n,.251]],.011)
     }
     batch(ear);ears.push({ear,sign})
     if(id===1){
       const lens=group(head,sign*.17,.353,.33);lens.rotation.order='YXZ'
       lens.rotation.set(-.65,sign*.31,0)
       ball(lens,0x482737,0,0,0,.181,.169,.093)
       ring(lens,0xffbd3a,0,0,.074,.134,.027)
       ball(lens,0x18539b,0,0,.082,.122,.122,.052)
       ball(lens,0x62d4fb,0,-.054,.113,.087,.048,.019)
       ball(lens,white,-.041,.05,.127,.041,.023,.012).rotation.z=.57
       stitch(head,0x553440,[[.28*sign,.34,.283],[.45*sign,.27,.21],[.544*sign,.2,.02],[.489*sign,.209,-.24]],.045)
     }
     if(id===3){
       const patch=group(head,.251*sign,.01,.447);patch.rotation.y=.39*sign
       ball(patch,coal,0,0,0,.153,.184,.047).rotation.z=-.51*sign
     }
     const eye=group(head,.224*sign,.026,id===3?.491:.477)
     eye.rotation.y=.285*sign
     const iris=[0x9a4555,0x84502c,0x129189,0x615297,0x975733,0x018394,0x994b28,0x8341c7][id]
     ball(eye,ink,0,0,0,.079,.102,.045)
     ball(eye,iris,0,-.027,.026,.064,.066,.024)
     ball(eye,0x21182b,0,.013,.037,.058,.066,.02)
     ball(eye,0xffffff,-.024,.046,.055,.025)
     ball(eye,0xfff5db,.029,-.033,.051,.012)
     batch(eye);eyes.push(eye)
     const cheek=group(head,.362*sign,-.114,.401);cheek.rotation.y=sign*.51
     ball(cheek,0xff8581,0,0,0,.093,.053,.026)
     ball(cheek,0xffc3ac,-.022,.012,.024,.027,.012,.006)
     if(id!==6)ball(head,id===1||id===2||id===5?cream:0xfffbf2,sign*.076,-.116,.468,.149,.135,.076)
   }
   if(id===1)ball(head,0x704331,0,.35,.38,.067,.029,.03)
   if(id===6){
     ball(head,0xff8320,0,-.048,.518,.12,.061,.093)
     ball(head,0xffc04f,-.025,-.027,.597,.048,.013,.012)
   }else if(id===5||id===7){
     for(const side of [-1,1])ball(head,id===5?0x118177:0xcb6ebd,side*.051,-.054,.535,.022,.029,.02)
   }else{
     ball(head,id===0?0xe85973:id===2?0xa4433b:ink,0,-.038,.535,id===1?.084:.061,.044,.038)
     ball(head,0xffdccf,-.018,-.023,.569,.016,.008,.007)
   }
   const mouth=group(head)
   if(id===6)ball(mouth,0xfc5726,0,-.102,.519,.086,.042,.066)
   else for(const s of [-1,1])stitch(mouth,0x662f3e,[[0,-.079,.55],[s*.035,-.111,.551],[s*.078,-.11,.551],[s*.098,-.088,.548]],.013)
   batch(mouth)
   const faces={}
   for(const mood of ['happy','sad','angry','ouch']){
     const g=group(head)
     faces[mood]=g
     for(const sign of [-1,1]){
       const x=.222*sign,ink=id===3?0xffeed8:0x361c39
       if(mood==='happy'||mood==='ouch'){
         const a=mood==='happy'?-.075:sign*.08
         if(mood==='happy'){
           stitch(g,ink,[[x-sign*.081,.018,.522],[x,.093,.514],[x+sign*.081,.018,.484]],.023)
         }else{
           stitch(g,ink,[[x+a,.131,.49],[x-a,.045,.526],[x+a,-.038,.49]],.024)
         }
       }else{
         const tilt=mood==='angry'?.061:-.049
         stitch(g,ink,[[x-sign*.091,.166-tilt,.515],[x+sign*.074,.166+tilt,.46]],.022)
       }
       if(mood==='sad')stitch(g,0x642f3f,[[0,-.121,.55],[sign*.048,-.135,.55],[sign*.075,-.158,.544]],.016)
     }
     if(mood==='happy'||mood==='ouch'){
       ball(g,0x702239,0,-.165,.533,mood==='happy'?.133:.077,.093,.049)
       ball(g,0xff7580,0,-.214,.565,mood==='happy'?.082:.044,.034,.018)
     }
     g.visible=false;batch(g)
   }
   const dizzy=group(p,0,2.17,0)
   for(let j=0;j<3;j++)star(dizzy,.7*cos(j*tau/3),.07*j,.7*sin(j*tau/3),.164,gold).rotation.x=-.63
   batch(dizzy)
   const tear=group(head,.416,.075,.36)
   ball(tear,0x37bfff,0,0,0,.072,.099,.074)
   cyl(tear,0x37bfff,0,.103,0,.001,.171,.066)
   ball(tear,white,.025,.018,.062,.018)
   batch(tear)
   // Embroidered team badge and a knotted scarf.
   ball(b,white,0,.415,.289,.226,.203,.06)
   if(id===2){
     ball(b,gold,0,.441,.366,.13)
     ring(b,0xffe881,0,.445,.37,.127,.015).rotation.x=pi/2
     ball(b,0x743741,0,.405,.489,.023)
   }else star(b,0,.407,.358,.124,color)
   ball(b,trim,-.317,.646,.193,.114)
   ball(b,color,-.416,.52,.205,.084,.18,.049).rotation.z=-.67
   ring(b,trim,0,.632,0,.337,.085).rotation.x=pi/2
   ring(b,color,0,.704,0,.35,.087).rotation.x=pi/2
   batch(head);batch(b)
   p.traverse(o=>{if(o.material===batchMat)o.material=plush})
   const storm=cloud(p)
   return {id,p,b,limbs,ears,eyes,head,tail,storm,mouth,faces,dizzy,tear}
 }
 const models=castList.map((_,i)=>character(i))
 // Photograph each rig once before play. The scoreboard and lineup share
 // the actual models, without extra WebGL contexts or per-frame captures.
 function makePortraits(){
   const studio=new T.Scene(),lens=new T.OrthographicCamera(-1,1,1.25,-1.25,.1,12)
   for(const light of scene.children)if(light.isLight)studio.add(light.clone())
   renderer.setSize(400,500,false)
   const crop=document.createElement('canvas')
   crop.width=crop.height=112
   const ctx=crop.getContext('2d')
   ctx.imageSmoothingQuality='high'
   return models.map(({p,b,head,ears,limbs,dizzy,tear,storm},id)=>{
     studio.add(p)
     dizzy.visible=tear.visible=storm.visible=false
     b.rotation.y=id%2?-.29:.29
     head.rotation.set(-.16,-b.rotation.y*.65,(id%2?1:-1)*.069)
     for(const {sign,ear} of ears)ear.rotation.z=-sign*.17
     for(const {sign,arm} of limbs)arm.rotation.z=sign*(sign===(id%2?1:-1)?[1.97,1.24,1.68,2.04][id%4]:.37)
     const y=id===0||id===7?1.104:1.02
     lens.position.set(0,y+.86,5);lens.lookAt(0,y,0)
     renderer.render(studio,lens)
     const full=canvas.toDataURL()
     ctx.clearRect(0,0,112,112)
     ctx.drawImage(canvas,50,id===0||id===7?72:88,300,300,0,0,112,112)
     studio.remove(p)
     return {full,icon:crop.toDataURL()}
   })
 }
 const portraits=makePortraits()
 // One shared stage for all cards. The paused board lends its renderer and
 // articulated characters to the picker, including their expressions.
 const gallery=new T.Scene(),galleryCam=new T.OrthographicCamera(0,1,0,-1,1,4000)
 galleryCam.position.z=2000
 for(const light of scene.children)if(light.isLight)gallery.add(light.clone())
 const stages=models.map(()=>{
   const base=group(gallery)
   base.rotation.x=.17
   const stars=Array.from({length:3},()=>star(base,0,0,0,.1))
   return {base,stars,since:-Infinity,selected:false}
 })
 let lineup=null,lastPose=-Infinity
 function sizeGallery(){
   const {width,height,left,top}=lineup.getBoundingClientRect()
   if(!width||!height)return
   galleryCam.right=width;galleryCam.bottom=-height;galleryCam.updateProjectionMatrix()
   renderer.setPixelRatio(Math.min(devicePixelRatio,2,1800/width))
   renderer.setSize(width,height,false)
   lineup.querySelectorAll('img').forEach((img,id)=>{
     const box=img.getBoundingClientRect(),{base}=stages[id]
     base.position.set(box.left-left+box.width/2,top-box.bottom+.092*box.height,0)
     base.scale.setScalar(Math.min(box.width/2.05,box.height/2.52))
   })
   lastPose=-Infinity
 }
 function openGallery(grid){
   if(reduced.matches)return
   const still=document.createElement('canvas')
   still.className='stillBoard'
   still.width=canvas.width;still.height=canvas.height
   renderer.render(scene,cam)
   still.getContext('2d').drawImage(canvas,0,0)
   canvas.replaceWith(still)
   lineup=grid;grid.append(canvas)
   canvas.setAttribute('aria-hidden','true')
   models.forEach(({p,storm,dizzy,tear,faces,limbs},id)=>{
     const stage=stages[id]
     stage.since=-Infinity;stage.base.add(p)
     p.position.set(0,0,0);p.scale.setScalar(1)
     storm.visible=dizzy.visible=tear.visible=false
     for(const face of Object.values(faces))face.visible=false
     for(const {foot} of limbs)foot.position.y=.31
   })
   sizeGallery();drawCast(performance.now())
   const observer=new ResizeObserver(sizeGallery)
   observer.observe(grid)
   grid.closest('dialog').addEventListener('close',()=>{
     observer.disconnect()
     for(const {b} of models)b.rotation.order='XYZ'
     lineup=null;still.replaceWith(canvas);canvas.removeAttribute('aria-hidden')
     syncParty();resize()
   },{once:true})
 }
 function greet(id,selected=true){
   if(!lineup||reduced.matches)return
   const stage=stages[id],time=performance.now()
   if(!selected&&time-stage.since<1500)return
   stage.since=time;stage.selected=selected;lastPose=-Infinity
 }
 function drawCast(time){
   if(!lineup||!lineup.isConnected||document.hidden||(reduced.matches&&lastPose!==-Infinity))return
   const active=stages.some(stage=>time-stage.since<1500)
   if(time-lastPose<(active?23:48))return
   lastPose=time
   for(const model of models)pose(model,time)
   renderer.render(gallery,galleryCam)
 }
 function pose({id,b,head,limbs,ears,eyes,tail,faces,mouth},time){
   const {since,selected,stars}=stages[id]
   const t=reduced.matches?0:time*.001,beat=t*(2.6+id*.08)+id*2.3
   const u=reduced.matches?1:Math.max(0,Math.min(1,(time-since)/(selected?1460:1040)))
   const ease=x=>x*x*(3-2*x)
   const power=(selected?1:.63)*ease(Math.min(1,u*6,(1-u)*5))
   const wave=sin(tau*u*3),rock=sin(tau*u*2),breath=sin(beat)
   const flip=id%2?1:-1
   let yaw=-flip*.23+.055*sin(beat*.63),tilt=.055*breath,nod=.036*cos(beat)
   let lean=0,bow=0,up=0,squash=.014*breath,kick=0,flop=0
   let left=.31+.07*breath,right=.31-.07*breath
   // Compress before each hop, follow a parabola in flight and settle on contact.
   function hop(start,end,height){
     const f=(u-start)/(end-start)
     if(f<0||f>1)return
     if(f<.18||f>.84){
       squash-=.10*sin(pi*(f<.18?f/.18:(f-.84)/.16))*power
     }else{
       const a=(f-.18)/.66
       up+=height*4*a*(1-a)*power
     }
   }
   switch(id){
     case 0: // Rabbit: two bounces, both paws up, ears follow the landing.
       hop(0,.46,.16);hop(.46,.96,.20)
       left+=power*(1.52+.27*rock);right+=power*(1.52-.27*rock)
       flop=power*(.21+.19*rock);tilt+=.16*power*rock
       break
     case 1: // Bear: scout salute, then a broad wave.
       right+=power*(1.95+.43*wave);left+=power*.31
       lean=-.14*power;nod+=.24*power*sin(pi*Math.min(1,3*u))
       break
     case 2: // Cat: beckon, alternating paws and a playful head tilt.
       left+=power*(1.23+.84*rock);right+=power*(1.23-.84*rock)
       tilt+=.29*rock*power;yaw+=.18*rock*power
       break
     case 3: // Panda: deep bow and a shy look to the side.
       bow=.67*power*sin(pi*Math.min(1,u*1.53))
       nod+=bow*.28;tilt+=.21*power*(1-bow)
       left+=.55*power;right+=.55*power
       break
     case 4: // Puppy: excited shake, wagging ears and paw shake.
       yaw+=.45*wave*power;flop=.29*wave*power
       left+=(1.42+.45*rock)*power;tilt+=.16*power*rock
       hop(.1,.86,.21)
       break
     case 5: // Dragon: glide in a small banking arc.
       up=.35*power*(.83+.17*wave);lean=.25*power*sin(tau*u)
       left+=power*(1.23+.24*wave);right+=power*(1.23+.24*wave)
       yaw+=.58*power*sin(tau*u);kick=.72*power
       break
     case 6: // Chick: rapid wing beats and three quick hops.
       for(let j=0;j<3;j++)hop(j*.31,j*.31+.31,j===1?.33:.21)
       left+=power*(1.08+.68*sin(tau*u*6));right=left
       nod+=.16*wave*power
       break
     case 7: // Unicorn: a pirouette, then a one-footed pose.
       yaw+=tau*ease(Math.min(1,u*1.42))
       left+=power*1.15;right+=power*1.62
       kick=power*.86;lean=-power*.11
       hop(.03,.71,.23)
       break
   }
   b.position.y=up
   b.scale.set(1-squash*.45,1+squash,1-squash*.45)
   b.rotation.set(bow,yaw,lean,'YXZ')
   head.rotation.set(-.16+nod,flip*.15+.05*sin(beat*.76),tilt)
   tail.rotation.set(.29+.26*sin(beat*2),0,.41*sin(beat*1.7)+power*wave)
   for(const {sign,arm,foot} of limbs){
     arm.rotation.set(-.18*power,0,sign*(sign<0?left:right))
     foot.rotation.x=sign*kick-up
   }
   for(const {ear,sign} of ears){
     ear.rotation.z=-sign*(.17+.046*breath+flop)
     ear.rotation.x=.08*cos(beat)+up*.9
   }
   const happy=power>.48&&u<.82
   faces.happy.visible=happy;mouth.visible=!happy
   const blink=Math.abs((t+id*.74)%3.07-1.53)
   for(const eye of eyes){
     eye.visible=!happy;eye.scale.y=Math.min(1,.07+blink*12)
   }
   stars.forEach((spark,j)=>{
     const f=(u-.12-j*.116)/.44
     spark.visible=selected&&f>0&&f<1
     if(!spark.visible)return
     spark.position.set((j===1?-1:1)*(.67+.2*f),.94+.7*f+.21*j,.45)
     spark.rotation.z=pi*f
     spark.scale.setScalar(.144*sin(f*pi))
   })
 }
 function syncParty(){
   for(const pawn of pawns)island.remove(pawn.p)
   pawns.length=0
   for(const player of people){
     const model=models[player.hero]
     pawns.push(model)
     island.add(model.p)
   }
 }
 syncParty()
 function cloud(parent){
   const g=group(parent)
   for(let j=-1;j<=1;j++)ball(g,j?0x68579f:0x8876ca,.4*j,j?0:.15,0,.397,.342,.351)
   rod(g,gold,[.15,0,0],[-.07,-.35,0],.083)
   rod(g,gold,[-.07,-.35,0],[.14,-.35,0],.083)
   rod(g,gold,[.14,-.35,0],[-.09,-.68,0],.076)
   batch(g);return g
 }
 function jelly(){
   const g=group(island)
   cyl(g,0xc71f64,0,.11,0,.47,.2,.63)
   ball(g,0xff4588,0,.2,0,.544,.36,.551)
   for(const d of [-1,1])ball(g,navy,d*.162,.49,.261,.048,.074,.046)
   ball(g,white,-.24,.49,.056,.097,.038,.065)
   ring(g,white,0,.044,0,.63,.052).rotation.x=pi/2
   batch(g);return g
 }
 const gums=[],stuck=jelly()
 // Reuse the little models as the layout changes. Their coordinates come
 // from the same board cells as movement, including the sloped bridges.
 function encounter(kind){
   const g=group(island)
   if(kind==='shop'){
     block(g,0xffbe45,0,.26,0,.84,.52,.6,.06)
     block(g,navy,0,.27,.31,.7,.31,.05,.025)
     for(let i=-2;i<=2;i++){
       const color=i%2?white:0xff4758
       block(g,color,i*.21,.68,0,.214,.16,.86,.04).rotation.x=.26
       block(g,color,i*.21,.49,.395,.214,.2,.11,.05)
     }
     block(g,white,0,.14,.36,1,.085,.22,.02)
   }else if(kind==='gift'){
     block(g,0x7647f6,0,.275,0,.76,.52,.69,.07)
     block(g,0xab71ff,0,.51,0,.85,.19,.76,.05)
     block(g,gold,0,.31,0,.135,.62,.78,.025)
     for(const d of [-1,1])ring(g,gold,d*.12,.7,0,.12,.05).rotation.y=.33*d
   }else{
     cyl(g,0x028868,0,.07,0,.59,.12,.59,32)
     star(g,0,.47,0,.5,0xffcf17).rotation.x=-.46
     for(const d of [-1,1])ball(g,navy,d*.095,.53,.135,.032,.066,.04)
     star(g,.38,.86,0,.12,white)
   }
   batch(g);g.visible=false
   return g
 }
 const markers={shop:[],gift:[],lucky:[]}
 let currentLayout
 function locateMarkers(layout){
   const counts={shop:0,gift:0,lucky:0}
   for(const [id,kind] of layout){
     const i=counts[kind]++,pool=markers[kind]
     const model=pool[i]??(pool[i]=encounter(kind))
     const c=coords[id]
     model.position.set(c.x,c.y+.185,c.z)
     model.userData.cell=id
   }
   for(const kind in markers)markers[kind].slice(counts[kind]).forEach(m=>{m.userData.cell=null})
   currentLayout=layout
 }
 // One physical model per item. Reuse its mesh for the board, the hand
 // and the still-life photos in the inventory (one render per model).
 function makeToy(type){
   if(type==='trap')return jelly()
   if(type==='fog'){
     const g=cloud(island)
     for(const d of [-1,1]){
       ball(g,white,d*.19,.087,.323,.096)
       ball(g,navy,d*.17,.08,.387,.045)
       block(g,navy,d*.2,.18,.4,.23,.052,.085).rotation.z=d*.4
     }
     return g
   }
   const g=group(island)
   const shine=(x,y,z)=>ball(g,white,x,y,z,.06,.114,.032).rotation.z=-.56
   const aqua=0x26d5ff,ink=0x241f54
   if(type==='splash'){
     ball(g,0x148cef,0,0,0,.51,.56,.51)
     ring(g,aqua,0,-.13,0,.485,.045).rotation.x=pi/2
     cyl(g,blue,0,.58,0,.15,.19,.05)
     ring(g,gold,0,.5,0,.094,.047).rotation.x=pi/2
     shine(-.26,.27,.377);ball(g,white,-.12,.39,.349,.039)
   }else if(type==='magnet'){
     mesh(g,new T.TorusGeometry(.415,.158,12,36,pi),0xe91b42,0,-.06,0).rotation.z=pi
     for(const d of [-1,1]){
       block(g,0xe91b42,d*.415,.14,0,.31,.45,.32,.055)
       block(g,0xbbecff,d*.415,.44,0,.31,.21,.32,.055)
       block(g,white,d*.415,.4,.157,.29,.055,.02)
     }
     cyl(g,gold,0,.3,0,.2,.094).rotation.x=pi/2
     star(g,0,.31,.065,.135,white)
   }else if(type==='warp'){
     // Brass travel compass with a violet glass portal.
     ring(g,wood,0,.65,0,.14,.047)
     ring(g,gold,0,0,0,.51,.1)
     ball(g,0x371996,0,0,0,.5,.5,.17)
     for(let i=0;i<28;i++){
       const a=i*.42,r=.043+.013*i
       ball(g,i<14?aqua:0xbb73ff,sin(a)*r,cos(a)*r,.177,.057)
     }
     for(let i=0;i<4;i++)star(g,.523*sin(i*pi/2),.523*cos(i*pi/2),.1,.088,white)
   }else if(type==='swap'){
     // Paired walkie-talkies.
     for(const d of [-1,1]){
       const r=group(g,d*.31,0,0)
       r.rotation.z=-d*.22
       cyl(r,ink,d*.12,.51,0,.05,.45)
       block(r,d>0?0xff7228:0x04ced0,0,-.062,0,.51,.91,.35,.1)
       block(r,ink,0,.13,.186,.38,.28,.04,.016)
       block(r,0x83ffd6,0,.143,.214,.29,.17,.02)
       for(let i=0;i<3;i++)block(r,ink,0,-.12-i*.103,.176,.28,.046,.04,.018)
     }
   }else if(type==='thief'){
     ring(g,ink,0,.393,0,.202,.068)
     block(g,0x512888,0,-.05,0,1.06,.88,.64,.15)
     block(g,0x9457d4,0,.17,.1,1.08,.31,.63,.12)
     block(g,ink,0,-.116,.361,.89,.3,.095,.046)
     for(const d of [-1,1])ball(g,white,d*.19,-.094,.412,.112,.058,.028).rotation.z=d*.42
     block(g,gold,0,.195,.442,.176,.2,.066,.02)
   }else if(type==='dash'){
     const r=group(g)
     r.rotation.z=-.55
     ball(r,white,0,.02,0,.306,.61,.306)
     cyl(r,red,0,.48,0,.02,.39,.265)
     ring(r,gold,0,.085,.285,.122,.032)
     ball(r,blue,0,.085,.288,.116,.116,.033)
     for(const d of [-1,1])ball(r,red,.278*d,-.273,0,.108,.272,.072).rotation.z=d*.42
     cyl(r,navy,0,-.46,0,.145,.164,.198)
     cyl(r,0xff7d16,0,-.68,0,.153,.3,.01)
   }else if(type==='double'){
     for(const d of [-1,1]){
       const r=group(g,.272*d,-.19*d,.12*d)
       r.rotation.set(.2,.22*d,-.23*d)
       block(r,d>0?red:0x7541f5,0,0,0,.626,.632,.626,.095)
       for(const s of [-1,1]){
         ball(r,white,.14*s,.14*s,.316,.058)
         ball(r,white,.14*s,-.14*s,.316,.058)
       }
       if(d>0)ball(r,white,0,0,.316,.058)
       ball(r,white,0,.32,0,.067)
       for(const s of [-1,1])ball(r,white,.32*d,.146*s,s*.14,.054)
     }
   }else if(type==='gold'){
     ball(g,0xff991b,0,-.118,0,.53,.484,.42)
     cyl(g,gold,0,.438,0,.375,.286,.155,9)
     ring(g,wood,0,.284,0,.226,.07).rotation.x=pi/2
     ring(g,0xffea75,0,-.085,.41,.204,.044)
     star(g,0,-.085,.44,.15,white)
     for(let i=-1;i<2;i++)cyl(g,gold,.19*i,.61,0,.153,.06).rotation.z=-i*.58
   }else if(type==='guard'||type==='mirror'){
     const mirror=type==='mirror'
     const rim=mirror?0x9661e4:0xb45d22
     for(const [rad,z,col] of [[.61,0,rim],[.554,.09,mirror?white:gold],[.456,.148,mirror?aqua:0x008a88]]){
       cyl(g,col,0,0,z,rad,.104,rad,mirror?32:6).rotation.x=pi/2
     }
     if(mirror){
       ball(g,0x6edfff,0,0,.19,.45,.45,.112)
       for(let i=0;i<2;i++)block(g,white,.18*i,.1,.31,.062,.53-.18*i,.021).rotation.z=-.57
     }else star(g,0,0,.25,.31,gold)
     for(let i=0;i<6;i++)ball(g,white,.506*sin(i*pi/3),.506*cos(i*pi/3),.164,.039)
   }
   batch(g)
   return g
 }
 const toys={},props={}
 function photograph(){
   const studio=new T.Scene(),lens=new T.OrthographicCamera(-1,1,1,-1,.1,12)
   for(const light of scene.children)if(light.isLight)studio.add(light.clone())
   const frame=new T.Group()
   studio.add(frame)
   lens.position.set(1.7,1.7,6);lens.lookAt(0,0,0)
   renderer.setSize(192,192,false)
   for(const type of ['splash','trap','fog','dash','magnet','warp','swap','double','gold','mirror','thief','guard']){
     const g=toys[type]=makeToy(type)
     frame.add(g);g.visible=true
     const box=new T.Box3().setFromObject(g),size=box.getSize(new T.Vector3())
     g.position.copy(box.getCenter(new T.Vector3())).negate()
     frame.scale.setScalar(1.64/Math.max(size.x,size.y,size.z))
     renderer.render(studio,lens)
     props[type]=canvas.toDataURL()
     frame.remove(g)
     frame.scale.setScalar(1)
     island.add(g);g.visible=false
   }
 }
 photograph()
 const motion=makeItemMotion({group,ring,ball,cyl,island,toys})
 const missiles=Object.fromEntries(['splash','trap','fog','magnet','warp','swap','thief'].map(id=>[id,toys[id]]))
 const bubble=group(island)
 ball(bubble,new T.MeshBasicMaterial({color:0x56f6ee,transparent:true,opacity:.32,depthWrite:false}),0,0,0,1.56)
 for(let j=0;j<2;j++)ring(bubble,new T.MeshBasicMaterial({color:j?0xfff79e:0x82fffe}),0,0,0,1.51,.047).rotation.x=j?1.35:-.62
 const sparks=Array.from({length:14},(_,i)=>i%2?star(island,0,0,0,.16):ball(island,0x40defe,0,0,0,.13))
 const plume=Array.from({length:10},(_,j)=>ball(island,j%2?white:gold,0,0,0,.1))
 function diceModel(){
  // The board's rounded tiles have wider bevels on X/Z. Use a cube with
  // identical face planes so no pip can be buried under a beveled side.
  const p=group(scene),half=.81,corner=.184,flat=half-corner
  const body=new T.BoxGeometry(half*2,half*2,half*2,18,18,18)
  const point=new T.Vector3(),core=new T.Vector3()
  const {position,normal}=body.attributes
  for(let i=0;i<position.count;i++){
    point.fromBufferAttribute(position,i)
    core.copy(point).clampScalar(-flat,flat)
    point.sub(core).normalize()
    normal.setXYZ(i,point.x,point.y,point.z)
    core.addScaledVector(point,corner)
    position.setXYZ(i,core.x,core.y,core.z)
  }
  mesh(p,body,0xfffdf6,0,0,0)
  const pip=new T.CircleGeometry(1,48)
  const angles=[[0,0],[0,pi/2],[-pi/2,0],[pi/2,0],[0,-pi/2],[0,pi]]
  angles.forEach(([a,b],j)=>{
   const f=group(p);f.rotation.set(a,b,0)
   const dots=[[[0,0]],[[-1,-1],[1,1]],[[-1,-1],[0,0],[1,1]],[[-1,-1],[-1,1],[1,-1],[1,1]],[[-1,-1],[-1,1],[1,-1],[1,1],[0,0]],[[-1,-1],[-1,0],[-1,1],[1,-1],[1,0],[1,1]]]
   const radius=j===0?.236:.171
   for(const [x,y] of dots[j])mesh(f,pip,j?0x10234d:0xf0283b,x*.423,y*.423,half+.005,radius,radius,1)
  })
  batch(p);p.visible=false
  // Only the die fades. Other batched objects share the board material.
  const surface=p.children.find(child=>child.isMesh)
  surface.material=batchMat.clone()
  return {p,angles,material:surface.material}
 }
 const die=diceModel(),secondDie=diceModel();let rollN=0,secondN=-1
 // Keep the moving pawn and die sharp, even when a tall prop passes in front.
 const glints=Array.from({length:10},(_,i)=>star(scene,0,0,0,.1,i%2?gold:0xfff6b8))
 const foreground=o=>o.layers.set(1),background=o=>o.layers.set(0)
 scene.children.forEach(o=>{if(o.isLight)o.layers.enable(1)})
 die.p.traverse(foreground);secondDie.p.traverse(foreground)
 glints.forEach(foreground)
 const backdrop=new T.WebGLRenderTarget(1,1)
 const screen=new T.Scene(),screenCam=new T.OrthographicCamera(-1,1,1,-1,0,2)
 const focus=new T.ShaderMaterial({
   uniforms:{board:{value:backdrop.texture},radius:{value:new T.Vector2()},weight:{value:0}},
   depthTest:false,depthWrite:false,
   vertexShader:`varying vec2 v; void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
   fragmentShader:`
     varying vec2 v;
     uniform sampler2D board;
     uniform vec2 radius;
     uniform float weight;
     void main(){
       vec2 d=radius*(.26+.74*smoothstep(.14,.76,v.y));
       vec3 color=texture2D(board,v).rgb*.2;
       for(int i=0;i<8;i++){
         float a=float(i)*.785398;
         color+=texture2D(board,v+d*vec2(cos(a),sin(a))).rgb*.1;
       }
       color*=1.-weight*(.08+.50*dot(v-.5,v-.5));
       gl_FragColor=vec4(color,1.);
       #include <colorspace_fragment>
     }`
 })
 screen.add(new T.Mesh(new T.PlaneGeometry(2,2),focus))
 function renderFocused(subjects,weight){
   const resolution=Math.min(.8,1440/w)
   backdrop.setSize(Math.max(1,Math.round(w*resolution)),Math.max(1,Math.round(h*resolution)))
   focus.uniforms.radius.value.set(.003*h/w,.003).multiplyScalar(weight)
   focus.uniforms.weight.value=weight
   for(const o of subjects)o.traverse(foreground)
   renderer.setRenderTarget(backdrop)
   renderer.render(scene,cam)
   renderer.setRenderTarget(null)
   renderer.render(screen,screenCam)
   renderer.autoClear=false
   renderer.clearDepth()
   cam.layers.set(1)
   renderer.render(scene,cam)
   cam.layers.set(0)
   renderer.autoClear=true
   for(const o of subjects)o.traverse(background)
 }
 function roll(n,second=0){rollN=n-1;secondN=second-1}
 function project(x,y,z){
  let v=new T.Vector3(x,y,z).project(cam)
  return [(v.x+1)*.5*canvas.clientWidth,(1-v.y)*.5*canvas.clientHeight]
 }
 let w=0,h=0
 function resize(){
   if(lineup)return
   w=canvas.clientWidth;h=canvas.clientHeight
   if(!w||!h)return
   renderer.setPixelRatio(Math.min(devicePixelRatio,1.75,2048/w));renderer.setSize(w,h,false)
   const units=1/h
   cam.left=-w/2*units;cam.right=-cam.left;cam.top=.5;cam.bottom=-.5;cam.updateProjectionMatrix();cam.updateMatrixWorld()
 }
 new ResizeObserver(resize).observe(canvas);resize()
 const accent=new T.MeshBasicMaterial({color:0xfeef33})
 const focusRing=ring(island,accent,0,0,0,.879,.068);focusRing.rotation.x=-pi/2
 const cursor=group(island)
 cyl(cursor,0xfff42b,0,0,0,.242,.356,.025,5)
 const pathLights=Array.from({length:12},()=>{let o=ring(island,accent,0,0,0,.79,.081);o.rotation.x=pi/2;return o})
 // Sample the road, not the jumping pawn. The camera can look ahead across a
 // bend without following each vertical hop or overshooting the last tile.
 function roadPoint(start,path,distance){
   const step=Math.min(path.length-1,Math.floor(distance))
   const a=coords[step?path[step-1]:start],b=coords[path[step]]
   const u=Math.min(1,distance-step)
   return {x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u+.16,z:a.z+(b.z-a.z)*u}
 }
 const reduced=window.matchMedia('(prefers-reduced-motion: reduce)')
 let zoom=18,tx=0,ty=1.21,tz=0,last=0,angle=.78,pan=0,rollFocus=0,lastPhase=''
 function frame(now,state){
  let t=now*.001,dt=Math.max(0,Math.min(.1,(now-last)/1000));last=now
  const {phase,opened,active,route,peek,won,goal,bonus,preview}=state
  // Hold the instant of contact without stopping the game clock or QR updates.
  const k=phase==='impact'&&!state.action.block&&!feedback.reduced?Math.max(0,(state.k-.064)/.936):state.k
  const {overview,loot,action,traps,boost}=state
  const dieOn=!overview&&(phase==='dice'||phase==='hold')
  treasures.forEach(({id,p,y})=>{
    p.visible=loot.has(id)&&!state.collected.has(id)&&!traps.has(id)&&!people.some(o=>o.pos===id)
    p.position.y=y+.78+.065*sin(t*2+id);p.rotation.y=t*1.64+id;p.rotation.x=-.38
  })
  const walking=phase==='walk',reveal=phase==='reward'&&goal>=0&&k>.42
  features.forEach((f,i)=>{
   const value=preview||opened.has(i)
   f.visible=value
   if(value)f.userData.elapsed=(f.userData.elapsed||0)+dt
   let grow=phase==='reward'&&(i===goal||bonus.includes(i))?Math.max(0,Math.min(1,(k-(i===goal?.42:.54))*4)):1
   f.scale.setScalar(grow===1?1:.01+.99*grow+sin(pi*grow)*.3)
  })
  for(const update of moving)update(t)
  pathLights.forEach((o,j)=>{
   o.visible=phase==='choose'&&j<peek.length
   if(o.visible){let a=coords[peek[j]];o.position.set(a.x,a.y+.23,a.z);o.scale.setScalar(1+.07*sin(j+t*7))}
  })
  if(currentLayout!==state.specials)locateMarkers(state.specials)
  for(const kind in markers)for(const m of markers[kind]){
    const id=m.userData.cell
    m.visible=id!=null&&!preview&&!people.some(p=>p.pos===id)
    if(m.visible&&kind!=='shop')m.position.y=coords[id].y+.27+.06*sin(t*3+id)
  }
  let pool=0,plantedGum=null
  for(const [id,owner] of traps){
    if(!gums[pool])gums.push(jelly())
    const gum=gums[pool++],c=coords[id]
    if(id===action?.cell)plantedGum=gum
    gum.visible=!preview;gum.position.set(c.x,c.y+.2,c.z)
    gum.scale.set(1,.94+.13*sin(t*4+id),1)
    gum.rotation.y=.15+.25*cos(t*2+id)
  }
  for(;pool<gums.length;pool++)gums[pool].visible=false
  const cast=phase==='cast',impact=phase==='impact',warning=phase==='defend'||phase==='danger'
  const parry=phase==='parry'
  const throwSide=action&&action.from>=0&&coords[action.cell].x<coords[people[action.from].pos].x?-1:1
  const bound=x=>Math.max(0,Math.min(1,x))
  const smooth=x=>x*x*(3-2*x)
  const spin=phase==='hold'?1:bound(k)
  rollFocus=overview||preview||state.cut&&!dieOn?0:dieOn?bound(spin/.76):Math.max(0,rollFocus-dt/.48)
  const close=smooth(rollFocus)
  const toss=dieOn?sin(pi*bound((spin-.19)/.42)):0
  const crouch=dieOn?sin(pi*bound(spin/.22)):0
  pawns.forEach(({id:hero,p,b,limbs,head,eyes,ears,tail,storm,mouth,faces,dizzy,tear},i)=>{
    const style=hero%4
    const player=people[i],at=player.pos,hit=impact&&i===action.id,protect=hit&&action.block
    const knock=hit&&action.push,move=walking&&i===active
    const trail=knock?action.push:move?route:[]
    const run=knock?bound(k*1.52)*2:move?k*route.length:0
    const step=Math.min(trail.length-1,Math.floor(run)),f=trail.length?run-step:0
    const a=coords[step>0?trail[step-1]:at],v=coords[trail[step]??at]
    const row=people.filter(per=>per.pos===at),seat=row.indexOf(player)-(row.length-1)/2
    const scale=trail.length||row.length===1?1.32:row.length===2?.94:.75
    const dx=trail.length?0:seat*(row.length>2?.66:.85)
    const jump=4*f*(1-f),stride=sin(pi*run),cycle=sin(tau*f)
    const flying=phase==='flight'&&state.duel.loser===i
    const celebrating=impact&&!action.block&&action.beneficiary===i||phase==='flight'&&state.duel.winner===i||phase==='reward'&&won[i]&&state.duel?.loser!==i||phase==='end'&&player.points===Math.max(...people.map(o=>o.points))
    const sad=phase==='reward'&&(!won[i]||state.duel?.loser===i)
    const firing=cast&&i===active
    const startled=warning&&action.id===i
    const hurt=flying||hit&&!protect
    const struggle=hit&&!protect&&action.type==='trap'?sin(k*pi)*sin(k*39):0
    const featured=i===active?close:0
    const smile=featured&&phase==='hold'&&k<.66
    const mood=celebrating||protect||smile?'happy':sad?'sad':firing?'angry':hurt?'ouch':'idle'
    const cheer=celebrating?Math.abs(sin([9,6,8,7][style]*t)):0
    for(const [name,g] of Object.entries(faces))g.visible=name===mood
    mouth.visible=mood==='idle'||firing
    for(const eye of eyes)eye.visible=mood!=='happy'&&!hurt
    dizzy.visible=hurt;dizzy.rotation.y=k*9
    tear.visible=sad;tear.position.y=.19-.33*((t*1.6)%1)
    const dip=sad?Math.sin(pi*bound(k*1.4))*.75+.25:0
    const pitch=firing?sin(pi*bound((k-.17)/.35)):0
    const wind=cast&&i===active?sin(pi*bound(k/.36)):0
    const recoil=hit&&!protect?sin(23*k)*(1-k):0
    const yawn=sin(3*t+i)
    const lift=jump*(knock?.99:[.64,.33,.47,.41][style])
    const u=f*.72+.28*smooth(f)
    p.scale.setScalar(scale+(1.32-scale)*featured)
    p.position.set(a.x+(v.x-a.x)*u+dx,a.y+.16+(v.y-a.y)*u+lift,a.z+(v.z-a.z)*u)
    if(impact&&action.moves?.[i]!=null){
      const dest=coords[action.moves[i]],f=smooth(bound((k-.10)/.76))
      p.position.set(a.x+(dest.x-a.x)*f,a.y+.16+(dest.y-a.y)*f+3.3*sin(pi*f),a.z+(dest.z-a.z)*f)
      if(action.type==='swap'){
        const lane=(i===action.from?1:-1)*sin(pi*f)
        p.position.y+=1.12*lane
        p.position.x+=.64*lane
      }
      p.scale.multiplyScalar(1-.34*sin(pi*f))
    }
    b.position.y=.041*yawn+cheer*[.66,.29,.49,.34][style]+.28*wind-.127*dip
    const squeeze=move?.08*jump-.08*Math.pow(1-jump,3):.019*yawn-.105*Math.abs(recoil)-.09*wind
    b.scale.set(1-squeeze*.46,1+squeeze,1-squeeze*.46)
    const gaze=move?Math.atan2(v.x-a.x,v.z-a.z):0
    b.rotation.y=knock?tau*bound(k*1.52):move?gaze*(1-.08*cos(tau*f)):.115*cos(t+i)-.85*wind+.71*pitch+(celebrating&&style===2?tau*smooth(bound(k*2)):0)
    if(firing)b.rotation.y*=throwSide
    if(startled)b.position.y+=.13*Math.abs(sin(9*t))
    if(hit&&!protect)b.position.y+=.26*Math.abs(struggle)-.19*sin(pi*k)
    b.rotation.x=move?.16+.075*cycle:-.45*recoil-.26*wind+.38*pitch+.19*dip
    b.rotation.z=.044*sin(2*t+i)+.12*stride+.46*recoil+.23*cheer*(style===3?-1:1)+(protect?.12*sin(k*pi):0)
    if(flying){
      const end=coords[state.duel.to],u=bound((k-.08)/.80)
      const arc=4*u*(1-u)
      p.position.lerp(new T.Vector3(end.x,end.y+.16,end.z),u)
      p.position.y+=arc*5.2
      p.scale.setScalar(scale+(1.32-scale)*u)
      b.rotation.y+=tau*2*smooth(u)
      b.rotation.z+=.64*arc
    }
    head.rotation.x=-.63+.046*yawn-.09*cycle+ .13*wind+.29*dip-.13*cheer
    head.rotation.z=.08*cos(2*t+i)-.07*stride+.18*recoil
    head.rotation.y=.125*sin(1.52*t+i)+.12*stride+.36*dip*sin(t*11)
    if(i===active){
      b.position.y+=.17*toss-.11*crouch
      b.rotation.y-=.18*featured
      head.rotation.x+=.23*featured-.21*toss
    }
    tail.rotation.x=.25+.4*sin(t*6+i)+.5*cycle
    tail.rotation.z=.35*sin(t*5+i)
    const blink=Math.abs((t+i*.63)%3.6-1.8)
    for(const eye of eyes)eye.scale.y=hit&&!protect&&k<.5?.09:.07+.93*bound((blink-.03)*19)
    for(const {ear,sign} of ears){
      ear.rotation.z=-sign*(.17+.07*yawn+.19*jump+.28*Math.abs(recoil))
      ear.rotation.x=.67*dip+.18*cycle+.09*sin(3*t+i)+.32*wind
    }
    for(const {sign,arm,foot} of limbs){
      arm.rotation.x=protect?-1.48:sign*.87*stride-.09*yawn+(sign===throwSide?wind*2.45-pitch*1.86:-pitch*.72)
      arm.rotation.z=sign*(.19+.11*yawn+.31*jump+cheer*(style===1&&sign<0?.25:2.2)+wind*1.07+Math.abs(recoil)*1.7+(protect?.26:0))
      if(startled)arm.rotation.z=sign*(1.9+.23*sin(12*t))
      if(hit&&!protect)arm.rotation.z+=sign*.62+struggle*.83
      foot.rotation.x=-sign*1.06*stride+.32*jump
      if(i===active)arm.rotation.z+=sign*(2.25*toss+(smile?1.45*sin(pi*k/.66):0))
      foot.position.y=.31+.16*Math.max(0,sign*stride)+.12*cheer
    }
    if(!overview&&!feedback.reduced)motion.pose(pawns[i],i,state,k,throwSide)
    storm.visible=(player.fog&&!featured)||(hit&&action.type==='fog'&&!protect)
    storm.position.set(0,2.64+.09*yawn,0)
  })
  const pos=pawns[phase==='reward'&&area===4?0:active].p.position
  const target=action?pawns[action.id].p.position:pos
  const cell=action?coords[action.cell]:null
  const dest=action?.type==='trap'&&!impact&&!warning?cell:target
  const release=bound((k-.31)/.65)
  const flight=cast?release-.085*sin(tau*release):0
  const mx=pos.x+(dest.x-pos.x)*flight,mz=pos.z+(dest.z-pos.z)*flight
  for(const [type,m] of Object.entries(missiles)){
    m.visible=(cast||warning)&&type===action.type
    if(!m.visible)continue
    const endY=action.type==='trap'? .28:1.33
    if(warning)m.position.set(target.x+1.52,target.y+1.3+.16*sin(6*t),target.z)
    else m.position.set(mx+throwSide*.93*(1-flight),pos.y+2.1+(dest.y+endY-pos.y-2.1)*flight+sin(pi*flight)*2.8,mz)
    m.rotation.set(0,0,.25*cos(7*t))
    m.scale.setScalar(cast?.15+.98*bound(k*6):1.13)
  }
  for(const [id,model] of Object.entries(toys)){
    if(missiles[id]&&(cast||warning))continue
    model.visible=(state.exhibit||state.held)===id&&!overview&&!(dieOn&&id==='double')
    if(!model.visible)continue
    if(state.exhibit){
      const spin=feedback.reduced?0:t
      model.position.set(pos.x-2.28,pos.y+1.4+.08*sin(3*spin),pos.z+.42)
      model.rotation.set(-.25,spin*1.35,.1)
      model.scale.setScalar(1.97)
      continue
    }
    const here=impact?target:pos
    model.position.set(here.x-1.24,here.y+1.4+.18*sin(5*t),here.z+.34)
    model.rotation.set(-.18,.56*sin(t*3),.08*sin(6*t))
    model.scale.setScalar(1.36+.16*sin(pi*k))
  }
  motion.fx.visible=!overview&&!feedback.reduced
  if(motion.fx.visible)motion.draw(state,k,throwSide,flight,pos,dest,target,pawns)
  stuck.visible=impact&&!action.block&&action.type==='trap'
  if(stuck.visible){
    stuck.position.copy(target)
    const squash=sin(29*k)*.18
    stuck.scale.set(1.43+squash,1.62-squash,1.43+squash)
  }
  bubble.visible=impact&&action.block
  if(bubble.visible){
    bubble.position.set(target.x,target.y+1.07,target.z)
    bubble.scale.setScalar(.98+.2*sin(pi*k)+.066*sin(29*k))
    bubble.rotation.y=k*tau
  }
  sparks.forEach((o,j)=>{
    o.visible=impact&&k<.9
    if(!o.visible)return
    const ang=j*2.4,r=.32+2.48*Math.sqrt(k)
    o.position.set(target.x+sin(ang)*r,target.y+1.36+sin(k*pi)*(.75+j%4*.52)-k*1.56,target.z+cos(ang)*r)
    o.rotation.set(-.68,k*5,j+t*4)
    o.scale.setScalar((j%2?.24:.155)*(1-k*k))
  })
  plume.forEach((o,j)=>{
    o.visible=walking&&(boost||j<4)
    if(!o.visible)return
    const lag=(j*.31+t*2.8)%1,run=Math.max(0,k*route.length-lag*(boost?1.15:.61))
    const index=Math.floor(run),a=coords[index?route[index-1]:people[active].pos],b=coords[route[index]??route.at(-1)]
    o.position.set(a.x+(b.x-a.x)*(run-index)+.27*cos(j*3),a.y+.3+.5*lag,a.z+(b.z-a.z)*(run-index)+.21*sin(j*5))
    o.scale.setScalar((boost?.27:.16)*(1-lag))
  })
  const pick=phase==='roll'||phase==='choose'||walking||dieOn
  focusRing.visible=pick
  cursor.visible=pick&&!walking&&!dieOn&&close<.35
  const feet=walking?roadPoint(people[active].pos,route,k*route.length):pos
  focusRing.position.set(pos.x,feet.y+.01,pos.z)
  cursor.position.set(pos.x,pos.y+2.79+.138*sin(t*5),pos.z)
  const aRatio=w/h,tall=aRatio<1.17
  const aim=reveal?[...goals[goal]]:[pos.x,pos.z]
  const viewing=overview||preview&&!state.exhibit||phase==='end'||phase==='team'
  const choice=phase==='choose'
  const wide=Math.max(39,47/aRatio)*spacing
  let size=overview?wide:preview?Math.max(23,(tall?31:41)/aRatio):viewing?Math.max(24,36/aRatio):
    reveal?Math.max(10,13/aRatio)+4*k:choice?Math.max(19,26/aRatio):Math.max(10.8,12/aRatio)
  if(!overview&&phase==='reward'&&!reveal)size=Math.max(6.75,7.8/aRatio)
  const landing=phase==='land',planted=phase==='planted'
  const cinematic=cast||parry||impact||planted||walking||landing
  const offsetX=cinematic||overview||dieOn||tall||phase==='team'?0:.164
  let offsetY=overview?.015:preview?(tall?.18:.0):cinematic||dieOn||!tall||phase==='team'?.01:.207
  let elevation=overview?1.13:preview?.84:choice?.87:.63
  let lean=overview?0:preview?.073*sin(.24*t):.129
  let level=viewing?(overview?1:1.21):reveal?1.43:pos.y+1.09
  let rate=4.6,sharpness=0,kick=0
  const subjects=[]
  if(!overview&&state.exhibit){
    aim[0]-=1.08
    size=Math.max(6.5,6.6/aRatio);elevation=.35;level=pos.y+1.21;lean=.04;rate=7
  }else if(!overview&&phase==='flight'){
    const pawn=pawns[state.duel.loser].p
    aim[0]=pawn.position.x;aim[1]=pawn.position.z
    level=pawn.position.y+1;rate=10;elevation=.81
    size=Math.max(12,15/aRatio)+sin(pi*k)*10
    subjects.push(pawn)
  }else if(!overview&&choice&&peek.length){
    // Include bends as well as the endpoint. Leave the right/bottom clear for controls.
    const stops=[pos,...peek.map(id=>coords[id])]
    const xs=stops.map(c=>c.x),zs=stops.map(c=>c.z)
    const left=Math.min(...xs),right=Math.max(...xs),near=Math.max(...zs),far=Math.min(...zs)
    aim[0]=(left+right)/2;aim[1]=(near+far)/2
    size=Math.max(15,(right-left+5)/((tall?.9:.61)*aRatio),(near-far+5)*(tall?1.96:1.24))
    elevation=1.02;lean=0;rate=7.5
  }else if(!overview&&walking){
    const ahead=roadPoint(people[active].pos,route,k*route.length+(boost?1.35:.94))
    const dx=ahead.x-feet.x,dz=ahead.z-feet.z
    aim[0]=feet.x+dx*.58;aim[1]=feet.z+dz*.58
    level=feet.y+1.23+(ahead.y-feet.y)*.45
    const stride=sin(pi*k)
    elevation=.56+.13*stride+.12*Math.abs(dz)/4
    lean=-.29*dx/Math.max(2.8,Math.hypot(dx,dz))+.13*(k-.5)
    size=Math.max(8.3+stride*(boost?3.4:1.85),7.5/aRatio)
    rate=11;sharpness=.19
    subjects.push(pawns[active].p,focusRing,...plume)
  }else if(!overview&&landing){
    // Ease past the finish, then settle on the arriving player.
    size=Math.max(7.1+1.7*smooth(k),5.7/aRatio)
    elevation=.46+.16*smooth(k);lean=.22-.36*smooth(k)
    rate=8;sharpness=.22+.41*sin(pi*k)
    subjects.push(pawns[active].p)
  }else if(!overview&&parry){
    const source=pawns[action.from].p.position
    const u=smooth(bound((k-.2)/.72)),arc=sin(pi*u)
    aim[0]=target.x+(source.x-target.x)*u
    aim[1]=target.z+(source.z-target.z)*u
    level=target.y+(source.y-target.y)*u+1.38+arc
    size=Math.max(6.9,5.8/aRatio)+arc*(2.6+.49*target.distanceTo(source))
    rate=17;lean=.19-.46*u;elevation=.43+.24*arc;sharpness=.57
    subjects.push(pawns[action.id].p,pawns[action.from].p)
  }else if(!overview&&cast){
    // Pull out with the throw. The framing widens for cross-island shots.
    const arc=sin(pi*flight),reach=Math.hypot(dest.x-pos.x,dest.z-pos.z)
    const look=bound(flight+.046*arc)
    aim[0]=pos.x+(dest.x-pos.x)*look
    aim[1]=pos.z+(dest.z-pos.z)*look
    level=pos.y+(dest.y-pos.y)*flight+1.46+arc*(missiles[action.type].position.y-pos.y-(dest.y-pos.y)*flight-1.46)
    size=Math.max(7.4+arc*(3.6+.38*reach), (5.7+arc*(3+.24*reach))/aRatio)
    lean=throwSide*(-.30+.53*flight)
    elevation=.44+.38*arc
    rate=flight>0?18:9;sharpness=.69-.45*arc
    subjects.push(missiles[action.type])
    if(flight<.52)subjects.push(pawns[active].p)
    if(flight>.48&&action.type!=='trap')subjects.push(pawns[action.id].p)
  }else if(!overview&&planted){
    aim[0]=dest.x;aim[1]=dest.z;level=dest.y+.52
    size=Math.max(6.2+1.3*k,5/aRatio);lean=.23-.34*k;elevation=.84
    rate=10;sharpness=.48
    if(plantedGum)subjects.push(plantedGum)
  }else if(!overview&&(impact||warning)){
    const pushed=impact&&action.push
    const groundPos=pushed?roadPoint(people[action.id].pos,action.push,2*bound(k*1.52)):target
    aim[0]=groundPos.x;aim[1]=groundPos.z
    level=groundPos.y+(action.type==='fog'?1.77:1.31)
    rate=warning?9:14
    size=Math.max(7.4,5.7/aRatio)
    elevation=.5;lean=.18;sharpness=.63
    subjects.push(pawns[action.id].p)
    if(warning){
      subjects.push(missiles[action.type])
      if(tall){offsetY=.18;size=Math.max(10.4,size)}
    }else{
      const beat=sin(pi*bound(k/.28)),arc=sin(pi*k)
      if(action.block){
        // Sweep across the shield without a hit shake.
        lean=.2-.53*smooth(k);elevation=.44+.13*arc
        size+=1.18*arc-.69*beat
      }else{
        kick=feedback.reduced?0:.147*sin(12*pi*k)*Math.pow(1-bound(k/.36),2)
        lean=.17-.39*arc;elevation=action.type==='trap'?.83:.42+.18*arc
        size+=(pushed?2.4:1.1)*arc-1.62*beat
        if(action.type==='swap'){
          const other=pawns[action.from].p.position
          const both=sin(pi*bound(k/.9))
          aim[0]+=(other.x-target.x)*.5*both
          aim[1]+=(other.z-target.z)*.5*both
          level+=(other.y-target.y)*.5*both
          size+=both*Math.min(15,other.distanceTo(target)/aRatio+1.3)
        }
        if(pushed){
          const next=roadPoint(people[action.id].pos,action.push,2*bound(k*1.52)+.45)
          aim[0]+=(next.x-groundPos.x)*.61;aim[1]+=(next.z-groundPos.z)*.61
          level+=.53*arc
        }
      }
      subjects.push(bubble,...sparks)
    }
  }
  if(!overview&&(parry||cast||impact||dieOn||walking&&boost)){
    subjects.push(motion.fx)
    for(const model of Object.values(toys))if(model.visible&&!subjects.includes(model))subjects.push(model)
    if(impact&&!action.block&&action.type==='swap')subjects.push(pawns[action.from].p)
  }
  if(reduced.matches&&!viewing){lean=.1;elevation=.65;kick=0}
  // Cut back across distant islands between actions rather than rushing through scenery.
  const cut=state.cut||overview||lastPhase==='overview'||!lastPhase||
    (phase!==lastPhase&&(dieOn||phase==='roll')&&Math.hypot(tx-pos.x,tz-pos.z)>zoom*.67)
  lastPhase=overview?'overview':phase
  const damp=speed=>cut?1:1-Math.exp(-dt*speed)
  const ease=damp(rate),lens=damp(Math.min(10,rate))
  zoom+=(size-zoom)*lens
  angle+=(elevation-angle)*lens
  pan+=(lean-pan)*damp(Math.min(6.5,rate))
  const rx=cos(pan),rz=-sin(pan),ux=sin(pan),uz=cos(pan)
  const shiftedZ=offsetY*zoom/sin(angle)
  const offX=offsetX*zoom*aRatio
  const px=viewing?0:aim[0],pz=viewing?(overview?0:preview?.83:0):aim[1]
  tx+=(px+offX*rx+shiftedZ*ux-tx)*ease
  tz+=(pz+offX*rz+shiftedZ*uz-tz)*ease
  ty+=(level-ty)*ease
  // The board rig keeps tracking underneath the close-up for a smooth path reveal.
  const blend=(from,to)=>from+(to-from)*close
  const pitch=blend(angle,.41),yaw=blend(pan,-.18)
  const height=blend(zoom,Math.max([0,7].includes(people[active].hero)?7.45:6.75,3.2/aRatio))
  const cx=blend(tx+kick,pos.x),cz=blend(tz,pos.z),focusY=blend(ty+kick*.58,pos.y+.318*height/cos(pitch))
  cam.zoom=1/height
  cam.position.set(cx+sin(yaw)*44*cos(pitch),focusY+44*sin(pitch),cz+cos(yaw)*44*cos(pitch))
  cam.lookAt(cx,focusY,cz);cam.updateProjectionMatrix();cam.updateMatrixWorld()
  feedback.locate(pawns,project)
  if(overview){
    // Label empty stretches of water instead of covering playable spaces.
    const labels=[[10.4,13.4],[16.2,-8.6],[-10.5,-13.9],[-16.2,8.65],[-10.45,-8.45]]
    for(const el of document.querySelectorAll('[data-isle]')){
      const [x,z]=labels[+el.dataset.isle],pt=project(x*spacing,0,z*spacing)
      pt[0]=Math.max(5+el.offsetWidth/2,Math.min(w-el.offsetWidth/2-5,pt[0]))
      el.style.left=pt[0]+'px';el.style.top=pt[1]+'px'
    }
  }
  secondDie.p.visible=dieOn&&secondN>=0
  die.p.visible=dieOn
  glints.forEach(o=>o.visible=false)
  if(dieOn){
    const prog=bound((spin-.15)/.85)
    const [x,y]=die.angles[rollN],a=Math.pow(1-prog,1.55)
    const root=pos.clone().project(cam)
    // Lift the die clear of the ears before it reaches full size. Keep its
    // projected size independent of camera height through the result hold.
    const dieY=.42+.15*sin(pi*Math.sqrt(prog))
    die.p.position.set(root.x,dieY,-.6).unproject(cam)
    die.p.quaternion.copy(cam.quaternion).multiply(new T.Quaternion().setFromEuler(new T.Euler(-x+tau*2*a,-y+tau*3*a,0,'XYZ')))
    const dieSize=.11+.04*smooth(bound((prog-.16)/.4))+.033*smooth(bound((prog-.64)/.36))
    die.p.scale.setScalar(Math.min(1,prog*5)*height*Math.min(1,aRatio*1.55)*dieSize)
    if(secondN>=0){
      const [sx,sy]=secondDie.angles[secondN]
      const offset=.39*Math.min(1,aRatio*1.35)/aRatio
      die.p.position.set(root.x-offset,dieY,-.6).unproject(cam)
      secondDie.p.position.set(root.x+offset,dieY,-.6).unproject(cam)
      secondDie.p.quaternion.copy(cam.quaternion).multiply(new T.Quaternion().setFromEuler(new T.Euler(-sx-tau*3*a,-sy+tau*2*a,0,'XYZ')))
      secondDie.p.scale.copy(die.p.scale)
    }
    if(phase==='hold'&&k<.52)glints.forEach((o,j)=>{
      const u=k/.52,theta=tau*(j+.5)/glints.length,r=.35+.18*Math.sqrt(u)
      o.visible=true
      o.position.set(root.x+cos(theta)*r/aRatio,dieY+sin(theta)*r,-.58).unproject(cam)
      o.quaternion.copy(cam.quaternion);o.rotateZ(j+u*2)
      o.scale.setScalar(height*(j%2?.026:.017)*sin(pi*Math.sqrt(u)))
    })
  }
  seaSurface.uniforms.time.value=t
  if(close>0&&!subjects.includes(pawns[active].p))subjects.push(pawns[active].p)
  if(subjects.length)renderFocused(subjects,Math.max(close,sharpness))
  else renderer.render(scene,cam)
 }
 return {props,frame,roll,project,coords,portraits,syncParty,openGallery,drawCast,greet}
}
