import * as T from 'three'

// Lightweight, instanced traffic on the satellite roads. Open routes turn
// around on a semicircle at each end, keeping cars on their own lane.
export function ambientTraffic(scene,world,lods){
 const routes=world.paths.filter(p=>p.id!==0&&p.length>100)
 const cars=[]
 for(const path of routes){
  const count=Math.max(2,Math.min(7,Math.round(path.length/350)))
  for(let i=0;i<count;i++)cars.push({path,phase:(i+.23+path.id*.071)/count,speed:(path.dirt?8:12)+(i%4)*1.2,x:0,z:0,y:0,yaw:0})
 }
 const n=cars.length,group=new T.Group()
 group.matrixAutoUpdate=false
 scene.add(group)
 const models=lods.map(parts=>parts.map(({geometry,material})=>{
  const mesh=new T.InstancedMesh(geometry,material,n)
  mesh.frustumCulled=false;mesh.matrixAutoUpdate=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.count=0;group.add(mesh)
  return mesh
 }))
 const dummy=new T.Object3D()
 function sample(path,s){
  const pts=path.points
  let lo=0,hi=pts.length-1
  while(lo+1<hi){const mid=(lo+hi)>>1;if(pts[mid].s<=s)lo=mid;else hi=mid}
  const a=pts[lo],b=pts[hi],t=(s-a.s)/(b.s-a.s||1)
  return {x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,dx:a.dx,dz:a.dz}
 }
 let pending=0,started=false
 const mobile=matchMedia('(pointer:coarse)').matches||(globalThis.navigator?.maxTouchPoints>0&&globalThis.innerWidth<1000)
 function update(dt,player=world.spawn){
  pending+=dt
  if(started&&pending<1/30)return
  dt=pending;pending=0;started=true
  const counts=models.map(()=>0)
  for(let i=0;i<n;i++){
   const car=cars[i],path=car.path,L=path.length,lane=path.width*.46,arc=Math.PI*lane,total=2*L+2*arc
   car.phase=(car.phase+dt*car.speed/total)%1
   const s=car.phase*total
   let x,z,dx,dz
   if(s<L||s>=L+arc&&s<2*L+arc){
    const forward=s<L,p=sample(path,forward?s:2*L+arc-s),dir=forward?1:-1
    dx=p.dx*dir;dz=p.dz*dir
    x=p.x+dz*lane;z=p.z-dx*lane
   }else{
    const end=s<L+arc,p=sample(path,end?L:0),dir=end?1:-1
    const theta=(end?s-L:s-2*L-arc)/lane
    const tx=p.dx*dir,tz=p.dz*dir,nx=tz,nz=-tx
    x=p.x+lane*(nx*Math.cos(theta)+tx*Math.sin(theta))
    z=p.z+lane*(nz*Math.cos(theta)+tz*Math.sin(theta))
    dx=tx*Math.cos(theta)-nx*Math.sin(theta);dz=tz*Math.cos(theta)-nz*Math.sin(theta)
   }
   const yaw=Math.atan2(-dx,-dz)
   Object.assign(car,{x,z,yaw})
   if((x-player.x)**2+(z-player.z)**2>(mobile?150:250)**2)continue
   const y=world.height(x,z)+.045,model=i%models.length,index=counts[model]++
   dummy.position.set(x,y,z);dummy.rotation.set(0,yaw,0);dummy.updateMatrix()
   for(const mesh of models[model])mesh.setMatrixAt(index,dummy.matrix)
  }
  models.forEach((parts,i)=>{for(const mesh of parts){
   mesh.count=counts[i];mesh.visible=mesh.count>0;mesh.instanceMatrix.needsUpdate=true
  }})
 }
 function collision(x,z,r){
  let hit=null
  for(const c of cars){
   const dx=Math.sin(c.yaw),dz=Math.cos(c.yaw)
   const t=Math.max(-1.25,Math.min(1.25,(x-c.x)*dx+(z-c.z)*dz))
   const u=x-c.x-dx*t,v=z-c.z-dz*t,d=Math.hypot(u,v),depth=r+.88-d
   if(depth>0&&(!hit||depth>hit.depth))hit={depth,nx:d>1e-5?u/d:1,nz:d>1e-5?v/d:0,kind:'vehicle'}
  }
  return hit
 }
 update(0)
 return {update,collision}
}
