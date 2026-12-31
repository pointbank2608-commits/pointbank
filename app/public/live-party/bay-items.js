// Models are shared by the inventory portraits and the track.
const bay=(()=>{
 const kinds=['rocket','triple','water','bubble','magnet','guard','mirror','bolt','wind','ghost','shark','wave','pulse','frost','ink']
 const colors=[0xff4937,0xffc220,0x119dff,0xff58d6,0xff264b,0x13eeb1,0x9f7bff,0xffd20e,0x98f8ff,0xeedfff,0x3a8bff,0x0ae0ff,0xff651e,0x8ff8ff,0x9235f8]
 const white=0xffffff,blue=0x163266
 const hoop=(p,c,r,w,x=0,y=0,z=0)=>mesh(p,shape('bay'+r+','+w,()=>new T.TorusGeometry(r,w,9,28)),c,x,y,z)
 function model(kind){
  const g=new T.Group(),color=colors[kinds.indexOf(kind)]
  const eyes=()=>{for(const d of [-1,1]){oval(g,blue,d*.23,.1,.69,.085,.14,.07);oval(g,white,d*.22,.15,.75,.035)}}
  if(kind==='pulse'){
   oval(g,0xff4a22,0,0,0,.45);oval(g,0xffed82,-.11,.08,.34,.25)
   for(const d of [-1,1])for(const r of [.62,.9]){
    const arc=shape('pulseArc'+r,()=>new T.TorusGeometry(r,.085,8,14,1.52))
    mesh(g,arc,r>.8?color:0xffde2d,0,0,0).rotation.z=(d===1?0:PI)-.76
   }
  }else if(kind==='frost'){
   for(let i=0;i<6;i++){
    const u=group(g);u.rotation.z=i*PI/3
    box(u,color,0,.5,0,.16,.88,.16)
    for(const d of [-1,1])box(u,white,d*.135,.61,0,.12,.45,.16).rotation.z=-d*.78
   }
   rock(g,0x369bff,0,0,.06,.36);rock(g,white,0,0,.34,.16)
  }else if(kind==='ink'){
   for(let j=-2;j<=2;j++)oval(g,color,j*.32,.26+.16*Math.cos(j),0,.36,.4,.38)
   for(let j=-1;j<=1;j++){
    const x=j*.45,y=-.55-.17*Math.cos(j*3)
    oval(g,0x5224ba,x,y,0,.15,.21,.16)
    cyl(g,0x5224ba,x,y+.19,0,.01,.27,.145)
   }
   for(const d of [-1,1])oval(g,white,d*.22,.31,.36,.09,.15,.07)
  }else if(kind==='water'||kind==='bubble'){
   oval(g,color,0,0,0,.76,.77,.74);oval(g,white,-.31,.4,.54,.15,.11,.09)
   if(kind==='water'){cyl(g,0xff645e,0,.79,0,.19,.25,.05);eyes()}
   else{hoop(g,0xffe4ff,.74,.05);oval(g,0x51e9ff,.61,.5,0,.29);oval(g,white,.53,.6,.17,.07)}
  }else if(kind==='guard'||kind==='mirror'){
   for(const [r,z,c] of [[.82,0,0xffce33],[.71,.1,white],[.61,.2,color]]){
    const rim=cyl(g,c,0,.05,z,r,.14,r,6);rim.rotation.x=PI/2
   }
   if(kind==='guard'){
    box(g,white,-.14,.02,.33,.16,.39,.08).rotation.z=.8
    box(g,white,.11,.1,.33,.15,.63,.08).rotation.z=-.68
   }else{
    oval(g,0x75e7ff,0,0,.31,.43,.49,.12)
    box(g,white,0,.07,.45,.12,.69,.06).rotation.z=-.6
   }
  }else if(kind==='rocket'||kind==='triple'){
   for(let j=0;j<(kind==='rocket'?1:3);j++){
    const u=group(g,(j-1)*.53,0,0)
    if(kind==='rocket')u.position.x=0
    else u.scale.setScalar(.68)
    oval(u,white,0,.08,0,.39,.7,.39)
    cyl(u,color,0,.62,0,.035,.44,.34)
    for(const d of [-1,1])oval(u,color,d*.34,-.35,0,.15,.35,.2).rotation.z=d*.45
    oval(u,0x147aff,0,.12,.34,.21,.21,.12)
    oval(u,0xffb300,0,-.63,0,.18,.39,.21)
   }
   g.rotation.z=-.52
  }else if(kind==='magnet'){
   const u=mesh(g,shape('bayU',()=>new T.TorusGeometry(.51,.21,9,24,PI)),color,0,0,0)
   u.rotation.z=PI
   for(const d of [-1,1]){cyl(g,color,.51*d,.19,0,.21,.4);cyl(g,white,.51*d,.56,0,.21,.35)}
   g.rotation.z=-.39
  }else if(kind==='shark'){
   oval(g,color,0,0,0,.77,.57,.99)
   oval(g,white,0,-.22,.22,.7,.38,.84)
   oval(g,blue,0,-.23,1,.39,.15,.08)
   for(const d of [-1,1]){
    oval(g,blue,d*.42,.13,.78,.09,.12,.07)
    oval(g,color,d*.79,-.09,-.08,.31,.1,.21).rotation.z=-d*.32
    cyl(g,white,d*.21,-.2,1.08,.08,.15,.003,4)
   }
   cyl(g,color,0,.62,-.17,.01,.58,.3,5)
  }else if(kind==='ghost'){
   oval(g,color,0,.07,0,.7,.78,.7);eyes()
   for(const d of [-1,0,1])oval(g,white,d*.36,-.5,0,.26,.28,.39)
   for(const d of [-1,1])oval(g,color,d*.68,.01,0,.26,.12,.23).rotation.z=d*.62
  }else if(kind==='bolt'){
   const s=new T.Shape()
   ;[[.05,.92],[-.62,-.05],[-.09,-.05],[-.27,-.9],[.69,.25],[.12,.25],[.47,.92]].forEach(([x,y],i)=>i?s.lineTo(x,y):s.moveTo(x,y))
   mesh(g,shape('bayBolt',()=>new T.ExtrudeGeometry(s,{depth:.19,bevelSize:.04,bevelThickness:.04})),color,0,0,0)
  }else if(kind==='wind'){
   for(let j=0;j<5;j++){const u=hoop(g,j%2?0x3085eb:white,.18+.14*j,.12,.13*sin(j),j*.31-.64,0);u.rotation.x=1.16;u.rotation.y=.15}
  }else{
   for(let j=0;j<10;j++)oval(g,j>6?white:color,.54*sin(j*.53+2),-.62+j*.15,0,.45-j*.023,.22,.32)
  }
  return g
 }
 const models=kinds.map(model)
 function portraits(){
  const light=new T.HemisphereLight(0xffffff,0xb5c4ef,1.6),sun=new T.DirectionalLight(white,1.6)
  sun.position.set(-3,7,4)
  const room=new T.Scene(),lens=new T.OrthographicCamera(-1.2,1.2,1.2,-1.2,.01,12)
  lens.position.set(1.75,1.5,5);lens.lookAt(0,0,0);room.add(light,sun)
  const canvas=document.createElement('canvas');canvas.width=canvas.height=144
  const ctx=canvas.getContext('2d')
  renderer.setPixelRatio(1);renderer.setSize(144,144,false);renderer.setClearColor(0xff00ff)
  const art=models.map(m=>{
   room.add(m);renderer.render(room,lens);room.remove(m)
   ctx.drawImage(renderer.domElement,0,0)
   const data=ctx.getImageData(0,0,144,144)
   for(let i=0;i<data.data.length;i+=4)if(data.data[i]===255&&data.data[i+1]===0&&data.data[i+2]===255)data.data[i+3]=0
   ctx.putImageData(data,0,0)
   return canvas.toDataURL()
  })
  renderer.setClearColor(0x000000);resize()
  parent.postMessage({art},location.origin)
 }
 const aura=new T.MeshBasicMaterial({color:0x7efffd,transparent:true,opacity:.25,depthWrite:false})
 const sparkle=shape('baySparkle',()=>{
  const star=new T.Shape()
  for(let i=0;i<10;i++){
   const a=i*PI/5,d=i%2?.47:1
   if(!i)star.moveTo(0,1);else star.lineTo(sin(a)*d,cos(a)*d)
  }
  star.closePath()
  return new T.ExtrudeGeometry(star,{depth:.17,bevelEnabled:false})
 })
 const motion=window.matchMedia('(prefers-reduced-motion: reduce)')
 const tint=id=>colors[kinds.indexOf(id)]??white
 function update(k,r,t,delta){
  if(!k.bay){
   const u=group(scene),shell=oval(u,aura,0,1,0,1.8,1.8,2.1)
   const ring=hoop(u,0x7dffff,1.6,.07,0,.35,0);ring.rotation.x=PI/2
   const launch=hoop(u,white,1,.055),burst=hoop(u,white,1,.07)
   k.bay={u,shell,ring,launch,burst,bits:[],toys:{}}
  }
  const b=k.bay,reduced=motion.matches
  const cast=r.cast?.kind,hit=r.hit?.kind,result=r.hit?.result
  const ca=(r.cast?.age??5000)+delta,ha=(r.hit?.age??5000)+delta
  const crash=result==='crash',slow=r.slowLeft>delta
  const defense=cast==='guard'||cast==='mirror'||cast==='ghost'
  const dash=cast==='rocket'||cast==='triple'||cast==='shark'||cast==='magnet'
  b.u.position.copy(k.u.position);b.u.visible=k.u.visible
  b.shell.visible=b.ring.visible=r.immune||!!r.shield
  b.shell.scale.setScalar(1.85+(!reduced&&!crash&&ha<600?.44*sin(PI*ha/600):0))
  for(const id in b.toys)b.toys[id].visible=false
  function show(id,x,y,z,s,angle=0){
   if(!kinds.includes(id))return
   if(!b.toys[id]){b.toys[id]=models[kinds.indexOf(id)].clone();b.u.add(b.toys[id])}
   const obj=b.toys[id];obj.visible=true;obj.position.set(x,y,z);obj.scale.setScalar(s);obj.rotation.y=angle
  }
  // Launch: load the suspension, lean into the throw and kick back on release.
  const p=Math.min(1,ca/740),push=sin(PI*p)*(reduced?0:1)
  b.launch.visible=p<1&&!reduced
  if(b.launch.visible){
   b.launch.material=mat(tint(cast))
   b.launch.rotation.x=defense||dash?0:PI/2
   b.launch.position.set(0,defense||dash?1:.24,dash?2.7*p:0)
   b.launch.scale.setScalar(.35+(defense?1.8:dash?1.5:3.2)*Math.sqrt(p))
   k.head.rotation.x=(dash?.52:defense?.24:-.36)*push
   k.head.rotation.y=(cast==='bubble'?1.18:defense?0:-.45)*push
   k.body.rotation.x=(dash?-.16:defense?.07:.22)*sin(2*PI*p)*push
   k.body.rotation.z=(defense?0:dash?.08:-.22)*push
   k.u.position.y+=(defense?.35:.18)*push
  }
  if(r.trap)show('bubble',0,.51,2,.6)
  if(cast==='shark'&&ca<4000){
   show('shark',0,.38,-.18,1.72,PI)
   k.u.position.y+=1.12+(reduced?0:.14*sin(t*8))
  }else if(ca<1150){
   show(cast,0,2.4+.5*push,!dash&&!defense&&!reduced?-p*1.8:0,.72+.2*push,reduced?0:sin(6*p))
  }
  if(r.incoming&&r.eta>delta){
   const a=clamp((r.eta-delta)/950,0,1)
   show(r.incoming,reduced?0:1.7*sin(a*PI),reduced?2.5:1+2*sin(a*PI),reduced?0:a*5,.88,reduced?0:t*6)
  }
  const life=crash&&(hit==='ink'||hit==='frost')?1250:850
  const h=Math.min(1,ha/life),shock=sin(PI*h)
  const symbol=crash?hit:result==='deflect'?'mirror':result==='dodge'?'ghost':'guard'
  b.burst.visible=h<1
  if(b.burst.visible){
   const color=tint(symbol)
   b.burst.material=mat(color)
   b.burst.rotation.x=crash?PI/2:0
   b.burst.position.set(0,crash?.42:1,0)
   b.burst.scale.setScalar(reduced?1.65:.6+2.1*Math.sqrt(h))
   show(symbol,0,2.32+(reduced?0:.35*shock),0,.73,reduced?0:.5*sin(PI*h*2))
   if(!reduced){
    if(!crash){
     k.head.rotation.x+=.33*shock
     k.u.position.y+=.38*shock
     k.body.rotation.z+=(result==='deflect'?-.35:.16)*shock
    }else{
     const tremor=sin(ha*.052)*(1-h)
     k.head.rotation.x-=.6*shock
     k.head.rotation.z+=.34*sin(h*PI*4)*shock
     if(hit==='bolt'||hit==='frost'){
      k.u.position.x+=.22*tremor;k.body.rotation.z+=.24*tremor
      k.u.position.y+=hit==='bolt'?.45*shock:0
     }else if(hit==='pulse'){
      k.u.scale.y*=1-.38*shock;k.body.rotation.x-=.3*shock
     }else if(hit==='ink'){
      k.u.rotation.y+=.48*sin(h*PI*3)*shock
     }else{
      k.u.rotation.y+=2*PI*h*(hit==='wind'?2:1)
      k.u.position.y+=(hit==='wind'?1.42:hit==='wave'?1.1:.54)*shock
      k.body.rotation.z+=.35*shock
     }
    }
    for(let j=0;j<9;j++){
     const bit=b.bits[j]??=rock(b.u,white,0,0,0,.18)
     const star=crash&&j%3===0
     bit.geometry=star?sparkle:low
     bit.material=mat(star?0xffdc34:j%3?color:white)
     const a=j*2.4+(hit==='wind'?h*7:0),radius=.8+h*(1.3+j%3*.33)
     bit.position.set(radius*Math.cos(a),1+shock*(1.2+.46*(j%4))-.7*h,radius*sin(a))
     bit.scale.set(.18*(1-h),(.23+(hit==='frost'||hit==='bolt'?.45:0))*(1-h),.18*(1-h))
     if(star)bit.scale.setScalar(.34*(1-h*h))
     bit.rotation.z=a+h*4;bit.visible=true
    }
   }
  }else if(slow)show(hit,0,2.28,0,.58)
  if(h===1||reduced)for(const bit of b.bits)bit.visible=false
 }
 return {portraits,update}
})()
