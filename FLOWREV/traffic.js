import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {mergeStatic} from './merge.js'
import {prepareMobileVehicle} from './mobile-vehicles.js'
import {vehicleLODGroup} from './vehicle-lod.js'

export function makeTraffic(scene,world,garage,lods){
 const path=world.paths[0],points=path.points,length=path.length,bots=[]
 const mobile=matchMedia('(pointer:coarse)').matches||(navigator.maxTouchPoints>0&&innerWidth<1000)
 const frustum=new T.Frustum(),matrix=new T.Matrix4(),sphere=new T.Sphere(new T.Vector3(),4)
 const loader=new GLTFLoader(),voices=[],rivalCars=[]
 let audioTimer=0
 const paints=[0xb8c8d0,0x587da5,0x819989,0xbcae93,0x9c7771,0x687584]
 function recolor(model,color){
  const copies=new Map()
  model.traverse(o=>{
   if(!o.isMesh)return
   function paint(m){
    if(!m||!(/paint_shader|paint_gloss|exterior_mm_ext/i.test(m.name)))return m
    if(!copies.has(m)){const c=m.clone();if(c.color)c.color.setHex(color);copies.set(m,c)}
    return copies.get(m)
   }
   o.material=Array.isArray(o.material)?o.material.map(paint):paint(o.material)
  })
 }
 function add(model,slot){
  const root=new T.Group();root.add(model);scene.add(root)
  const proxy=mobile?vehicleLODGroup(lods[slot%lods.length]):null
  if(proxy)root.add(proxy)
  // Keep the source materials and embedded maps intact.
  root.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=false}})
  recolor(model,paints[slot%paints.length])
  bots.push({root,model,proxy,s:(length*(slot+.12)/(garage.length+6))%length,dir:slot%2?1:-1,
   speed:10+slot%4*.7,cruise:11+slot%5*.9})
 }
 garage.forEach((g,i)=>{
  const model=g.car.root.clone(true)
  model.position.set(0,0,0);model.rotation.set(0,0,0);model.visible=true
  add(model,i)
 })
 if(mobile)for(let i=garage.length;i<6;i++){
  const model=garage[i%garage.length].car.root.clone(true)
  model.position.set(0,0,0);model.rotation.set(0,0,0);model.visible=true
  add(model,i)
 }
 const files=['traffic-audi.glb','traffic-mitsubishi.glb','traffic-bmw-i4.glb']
 files.forEach((file,i)=>{
  if(mobile)return
  loader.loadAsync(new URL('./assets/car/'+file,import.meta.url).href).then(({scene:model})=>{
   model.updateMatrixWorld(true)
   const box=new T.Box3().setFromObject(model,true),size=box.getSize(new T.Vector3()),c=box.getCenter(new T.Vector3())
   const scale=4.6/Math.max(size.x,size.z)
   const group=new T.Group();group.add(model);group.scale.setScalar(scale)
   group.position.set(-c.x*scale,-box.min.y*scale,-c.z*scale)
   const facing=new T.Group();facing.add(group);facing.rotation.y=Math.PI
   if(mobile)prepareMobileVehicle(facing)
   mergeStatic(facing)
   facing.name=['Audi RS3','Mitsubishi 3000GT','BMW i4'][i]
   const shell=new T.Group();shell.name=facing.name;shell.add(facing.clone(true))
   rivalCars.push({car:{root:shell},dims:{w:2,h:1.5,l:4.6}})
   const duplicate=facing.clone(true)
   add(facing,garage.length+i)
   add(duplicate,garage.length+3+i)
  }).catch(e=>console.warn('Traffic model could not load:',file,e))
 })
 function sample(s){
  s=(s%length+length)%length
  let lo=0,hi=points.length-1
  while(lo+1<hi){const m=(lo+hi)>>1;if(points[m].s<=s)lo=m;else hi=m}
  const a=points[lo],b=points[hi],t=(s-a.s)/(b.s-a.s||1)
  return {x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,dx:a.dx,dz:a.dz,width:a.width}
 }
 function update(dt,player,camera,audio){
  if(!player||!camera)return
  camera.updateMatrixWorld()
  matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
  frustum.setFromProjectionMatrix(matrix)
  let fullModels=0
  for(const b of bots){
   const p=sample(b.s),ahead=sample(b.s+b.dir*15)
   const dx=p.dx*b.dir,dz=p.dz*b.dir,lane=p.width*.49
   const x=p.x+dz*lane,z=p.z-dx*lane
   let target=b.cruise*Math.max(.48,1-Math.hypot(p.dx-ahead.dx,p.dz-ahead.dz)*.65)
   if(Math.hypot(player.x-x,player.z-z)<10)target=0
   for(const other of bots){
    if(other===b||other.dir!==b.dir)continue
    const gap=((other.s-b.s)*b.dir+length)%length
    if(gap<18)target=Math.min(target,Math.max(0,(gap-7)*.7))
   }
   b.speed+=Math.max(-5*dt,Math.min(2*dt,target-b.speed))
   b.s=(b.s+b.dir*b.speed*dt+length)%length
   b.root.position.set(x,world.base(x,z)+.045,z)
   b.root.rotation.y=Math.atan2(-dx,-dz)
   sphere.center.copy(b.root.position);sphere.center.y+=.8
   const range=mobile?85:150
   const distanceSquared=(x-player.x)**2+(z-player.z)**2
   b.root.visible=distanceSquared<range*range&&frustum.intersectsSphere(sphere)
   if(b.proxy){
    const distant=distanceSquared>(b.proxy.visible?15:20)**2||fullModels>=1||!b.root.visible
    if(!distant)fullModels++
    b.proxy.visible=distant;b.model.visible=!distant
   }
  }
  if(audio?.ctx?.state==='running'&&!audio.muted){
   const ctx=audio.ctx
   if(!voices.length)for(let i=0;i<2;i++){
    const osc=ctx.createOscillator(),gain=ctx.createGain()
    osc.type='triangle';gain.gain.value=0;osc.connect(gain);gain.connect(audio.output);osc.start();voices.push({osc,gain})
   }
   audioTimer-=dt
   if(audioTimer>0)return
   audioTimer=.15
   const distanceSquared=b=>(b.root.position.x-player.x)**2+(b.root.position.z-player.z)**2
   const nearby=[...bots].sort((a,b)=>distanceSquared(a)-distanceSquared(b))
   for(const [i,v] of voices.entries()){
    const b=nearby[i],d=b?Math.hypot(b.root.position.x-player.x,b.root.position.z-player.z):1000
    v.gain.gain.setTargetAtTime(.012*Math.max(0,1-d/45)**2,ctx.currentTime,.12)
    if(b)v.osc.frequency.setTargetAtTime(38+b.speed*2.6,ctx.currentTime,.15)
   }
  }
 }
 function collision(x,z,r){
  let hit=null
  for(const b of bots){
   const p=b.root.position,yaw=b.root.rotation.y,dx=Math.sin(yaw),dz=Math.cos(yaw)
   const along=Math.max(-1.25,Math.min(1.25,(x-p.x)*dx+(z-p.z)*dz))
   const u=x-p.x-dx*along,v=z-p.z-dz*along,d=Math.hypot(u,v),depth=r+.88-d
   if(depth>0&&(!hit||depth>hit.depth))hit={depth,nx:d>1e-5?u/d:1,nz:d>1e-5?v/d:0,kind:'vehicle'}
  }
  return hit
 }
 return {update,collision,rivalCars}
}
