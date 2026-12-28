import * as T from 'three'
import {biome,rng} from './world.js'
import {foundation} from './foundations.js'
// City, industry, desert, coast and village scenery. Instanced in 420 m chunks and distance-culled.
export function dressBiomes(scene,world,low){
 const r=rng(71),chunks=new Map(),o=new T.Object3D(),col=new T.Color()
 // Shared facade maps keep the lit interiors aligned with the exterior frames.
 const c=document.createElement('canvas'),e=document.createElement('canvas')
 c.width=e.width=512;c.height=e.height=1024
 const g=c.getContext('2d'),eg=e.getContext('2d')
 g.scale(2,2);eg.scale(2,2)
 g.fillStyle='#48535d';g.fillRect(0,0,256,512)
 eg.fillStyle='#000';eg.fillRect(0,0,256,512)
 for(let y=0;y<512;y+=32){
  g.fillStyle='#303941';g.fillRect(0,y,256,3)
  g.fillStyle='#63717a';g.fillRect(0,y+3,256,1)
  const occupied=r()>.19
  for(let x=0;x<256;x+=32){
   g.fillStyle='#202b34';g.fillRect(x+3,y+6,26,23)
   g.fillStyle=r()>.5?'#354b59':'#30434d';g.fillRect(x+5,y+8,22,18)
   g.fillStyle='#52616c';g.fillRect(x+15,y+8,1,18)
   g.fillStyle='#74818a';g.fillRect(x+4,y+26,24,1)
   g.fillStyle='#26323b';g.fillRect(x+4,y+28,24,1)
   if(occupied&&r()>.35){
    eg.fillStyle=r()>.65?'#ffc687':r()>.5?'#72dce9':'#c4daed'
    eg.fillRect(x+5,y+9,10,15);eg.fillRect(x+17,y+9,10,15)
    if(r()>.5){eg.fillStyle='#273039';eg.fillRect(x+5,y+15,22,2)}
   }
  }
 }
 const facade=new T.CanvasTexture(c),windows=new T.CanvasTexture(e)
 facade.colorSpace=windows.colorSpace=T.SRGBColorSpace
 facade.anisotropy=windows.anisotropy=4
 const flat=new T.MeshLambertMaterial(),lit=new T.MeshLambertMaterial({map:facade,emissive:0xffffff,emissiveMap:windows,emissiveIntensity:.8})
 const neon=new T.MeshBasicMaterial(),signs=[],streetLights=[]
 for(const [name,hue] of [['夜市  /  MARKET','#ff437a'],['港湾  /  TRANSIT','#42e4ff'],['光電  /  LUMEN','#bc71ff'],['珊瑚  /  HOTEL','#ffb95c']]){
  const plate=document.createElement('canvas');plate.width=512;plate.height=128
  const q=plate.getContext('2d');q.fillStyle='#101b29';q.fillRect(0,0,512,128)
  q.fillStyle=hue;q.fillRect(0,0,512,5);q.fillRect(0,119,512,4)
  q.font='bold 48px sans-serif';q.textAlign='center';q.textBaseline='middle';q.fillText(name,256,64,480)
  const map=new T.CanvasTexture(plate);map.colorSpace=T.SRGBColorSpace
  signs.push(new T.MeshBasicMaterial({map}))
 }
 const box=new T.BoxGeometry(1,1,1),cyl=new T.CylinderGeometry(.5,.5,1,10),roof=new T.ConeGeometry(.72,1,4).rotateY(Math.PI/4),rock=new T.DodecahedronGeometry(.5,0),crown=new T.ConeGeometry(.5,1,7).rotateX(Math.PI)
 function add(geo,mat,x,y,z,w,h,d,color,yaw=0){
  const key=Math.floor(x/420)+','+Math.floor(z/420)+','+geo.id+','+mat.id
  if(!chunks.has(key))chunks.set(key,{geo,mat,items:[],x,z})
  o.position.set(x,y,z);o.scale.set(w,h,d);o.rotation.set(0,yaw,0);o.updateMatrix()
  chunks.get(key).items.push([o.matrix.clone(),col.set(color).clone()])
 }
 const pick=a=>a[r()*a.length|0]
 for(const path of world.paths){
  let next=0
  for(const p of path.points){
   if(p.s<next||path.dirt)continue
   const kind=biome(p.x,p.z)||(p.zone==='fields'?'village':null)
   if(!kind){next=p.s+40;continue}
   next=p.s+({city:24,industry:44,desert:30,coast:30,village:38})[kind]
   for(const side of [-1,1])for(let row=0;row<(kind==='city'&&!low?2:1);row++){
    if(r()<(kind==='village'?.4:.12))continue
    const off=p.width+(kind==='city'?15+row*30:kind==='desert'?9+r()*55:15+r()*16)
    const x=p.x-p.dz*off*side,z=p.z+p.dx*off*side,yaw=Math.atan2(p.dx,p.dz)
    const size=kind==='city'?9:kind==='industry'?11:kind==='desert'?3:6
    if(!world.clear(x,z,size+1))continue
    const y=world.height(x,z);if(y<-2)continue
    let solid=size*.8
    if(kind==='city'){
     const h=16+r()*r()*65,w=13+r()*7,f=foundation(world,x,z,w+1,w+1,yaw)
     const base=f.floor,cs=Math.cos(yaw),sn=Math.sin(yaw)
     function local(geo,mat,u,v,t,a,b,d,col){
      add(geo,mat,x+cs*u+sn*t,base+v,z-sn*u+cs*t,a,b,d,col,yaw)
     }
     const accent=pick([0x38dbef,0xff3980,0xb260ff,0xffb361])
     local(box,flat,0,(f.bottom-base)/2,0,w+1,base-f.bottom,w+1,0x505661)
     local(box,lit,0,h/2,0,w,h,w,pick([0x9ca8b4,0xb3abb9,0x8395a4]))
     local(box,flat,0,2.1,0,w+.45,4.2,w+.45,0x273541)
     // Ground-floor glazing, projecting canopies and a raised pavement.
     local(box,flat,0,.09,0,w+2.4,.18,w+2.4,0x6b7176)
     for(const t of [-1,1]){
      local(box,lit,0,2.0,t*(w*.5+.25),w*.86,2.8,.12,0xa9b7c4)
      local(box,flat,0,3.75,t*(w*.5+.68),w*.92,.18,1.45,0x46515a)
      local(box,neon,0,3.66,t*(w*.5+1.38),w*.86,.06,.08,accent)
     }
     local(box,flat,0,h,0,w+.8,.6,w+.8,0x46515c)
     local(box,flat,0,h+1.5,0,w*.62,3,w*.62,0x414956)
     local(box,flat,w*.17,h+3.35,0,w*.2,.7,w*.36,0x58616a)
     local(box,neon,0,h+.32,0,w+.85,.10,w+.85,accent)
     for(const u of [-1,1])for(const t of [-1,1]){
      local(box,flat,u*w*.495,h/2,t*w*.495,.34,h,.34,0x38444e)
      if(r()>.35)local(box,neon,u*w*.501,h*.53,t*w*.501,.12,h*.76,.12,accent)
     }
     for(let v=8;v<h-2;v+=8)local(box,flat,0,v,0,w+.19,.20,w+.19,0x394754)
     const sign=pick(signs)
     local(box,sign,0,4.5,w*.5+.21,w*.75,1.65,.20,0xffffff)
     local(box,sign,0,4.5,-w*.5-.21,w*.75,1.65,.20,0xffffff)
     // Street fixtures sit on the sampled surface beside the building.
     const lx=x+sn*(w*.5+2.1),lz=z+cs*(w*.5+2.1)
     if(world.roadClear(lx,lz,1)){
      const ly=world.height(lx,lz)
      add(cyl,flat,lx,ly+2.5,lz,.15,5.4,.15,0x46535d)
      add(box,flat,lx,ly+5.1,lz,.85,.16,.55,0x48525a,yaw)
      add(box,neon,lx,ly+5.0,lz,.72,.045,.43,0x86e4ff,yaw)
      streetLights.push(new T.Vector3(lx,ly+4.85,lz))
     }
     solid=w*.58
    }
    else if(kind==='industry'){const t=r()
     if(t<.4){add(box,flat,x,y+3.5,z,16,9,22,pick([0x8d959b,0x7a6a55,0x4f6d7a]),yaw);add(box,flat,x,y+8.4,z,17,.8,23,0x3d434a,yaw)}
     else if(t<.7){add(cyl,flat,x,y+5,z,13,12,13,0xb9bec2);add(cyl,flat,x,y+11.3,z,13.4,.7,13.4,0xd2691e)}
     else if(t<.82){add(cyl,flat,x,y+19,z,3.4,40,3.4,0x8a8580);add(cyl,flat,x,y+37,z,3.6,3,3.6,0xc8412c);solid=2.2}
     else for(let k=0;k<5;k++)add(box,flat,x+(k%2)*3,y+1.3+(k/2|0)*2.6,z,2.6,2.55,7,pick([0xb33a2e,0x2e6fb3,0xd09a2b,0x3b8a5a]),yaw)}
    else if(kind==='desert'){
     if(r()<.55){const s=2+r()*r()*11;add(rock,flat,x,y+s*.2,z,s,s*(.6+r()),s,pick([0xa8643a,0xc08552,0x8f5231]),r()*6);solid=s*.38}
     else{add(cyl,flat,x,y+2.2,z,.8,4.6,.8,0x4f7d46);add(cyl,flat,x+.9,y+2.8,z,.5,2,.5,0x4f7d46);add(box,flat,x+.5,y+1.9,z,1,.45,.45,0x4f7d46);solid=.7}}
    else if(kind==='coast'&&r()<.7){add(cyl,flat,x,y+3.4,z,.55,7,.55,0x8a6a48);add(crown,flat,x,y+7.2,z,6,1.7,6,0x2f9a5f,r()*6);solid=.5}
    else{
     const w=6+r()*4,f=foundation(world,x,z,w+.3,7.3,yaw),b=f.floor
     add(box,flat,x,(b+f.bottom)/2,z,w+.3,b-f.bottom,7.3,0x77746c,yaw)
     add(box,flat,x,b+1.9,z,w,3.8,7,pick([0xe8dcc0,0xd9b9a0,0xcfd8d2,0xb5563f]),yaw)
     add(roof,flat,x,b+5.1,z,w+1,2.8,8,pick([0x8a3b2a,0x4a4f58,0x7b5a3a]),yaw)
     const sx=Math.sin(yaw),cz=Math.cos(yaw)
     add(box,flat,x+sx*3.53,b+1.08,z+cz*3.53,1.12,2.16,.12,0x4a3426,yaw)
     for(const u of [-1,1])add(box,lit,x+Math.cos(yaw)*u*w*.29+sx*3.54,b+2.1,z-sx*u*w*.29+cz*3.54,1.15,1.25,.13,0xbac8cc,yaw)
    }
    world.reserve(x,z,size);world.addCollider(x,z,solid)
   }
  }
 }
 const sea=new T.Mesh(new T.PlaneGeometry(4600,900),new T.MeshPhongMaterial({color:0x0d6f8c,shininess:90,specular:0x99ccdd}))
 sea.rotation.x=-Math.PI/2;sea.position.set(0,-9,1880);scene.add(sea)
 const meshes=[...chunks.values()].map(c=>{
  const m=new T.InstancedMesh(c.geo,c.mat,c.items.length)
  c.items.forEach(([mx,color],i)=>{m.setMatrixAt(i,mx);m.setColorAt(i,color)})
  m.computeBoundingSphere();m.matrixAutoUpdate=false;m.receiveShadow=!low;scene.add(m);return m
 })
 const lamps=Array.from({length:low?2:4},()=>{
  const l=new T.PointLight(0x86dfff,0,15,2);l.visible=false;scene.add(l);return l
 })
 let night=false,lightTick=0
 return {setNight(value){night=!!value;lit.emissiveIntensity=night?1.15:.20;lightTick=0;for(const l of lamps)l.visible=false},update(eye){
  const far=low?480:1100
  for(const m of meshes){const b=m.boundingSphere;m.visible=(b.center.x-eye.x)**2+(b.center.z-eye.z)**2<(far+b.radius)**2}
  if(!night){for(const l of lamps){l.intensity=0;l.visible=false}return}
  if(lightTick++%15!==0)return
  const near=streetLights.map(p=>({p,d:p.distanceToSquared(eye)})).filter(v=>v.d<45**2).sort((a,b)=>a.d-b.d)
  lamps.forEach((l,i)=>{
   l.visible=!!near[i]
   if(near[i]){l.position.copy(near[i].p);l.intensity=38}else l.intensity=0
  })
 }}
}
