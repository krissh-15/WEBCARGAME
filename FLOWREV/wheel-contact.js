import * as T from "three"
const V=T.Vector3,clamp=T.MathUtils.clamp
export function makeWheelContact(surface,cars){
 const profiles=new WeakMap(), m=new T.Matrix4(),v=new V(),basis=new V(),q=new V(),axle=new V(),up=new V(),liftAxis=new V(0,1,0)
 const ray=new T.Raycaster(),origin=new V(),demand=new Float64Array(4)
 for(const car of cars){
  car.root.updateMatrixWorld(true)
  const pivots=new Set(car.wheels.map(w=>w.upright??w.pivot)),shell=[]
  car.body.traverse(mesh=>{
   if(!mesh.isMesh||!mesh.geometry?.attributes.position)return
   for(let p=mesh;p&&p!==car.root;p=p.parent)if(pivots.has(p))return
   shell.push(mesh)
  })
  profiles.set(car,car.wheels.map(w=>{
   const pivot=w.upright??w.pivot,parts=w.tyre??w.spin,inv=pivot.matrixWorld.clone().invert()
   let radial=0,halfWidth=0
   parts.traverse(mesh=>{const p=mesh.geometry?.attributes.position;if(!p)return;m.multiplyMatrices(inv,mesh.matrixWorld)
    for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i).applyMatrix4(m);radial=Math.max(radial,Math.hypot(v.y,v.z));halfWidth=Math.max(halfWidth,Math.abs(v.x))}
   })
   const x=pivot.position.x,z=pivot.position.z,nominal=w.radius,r=clamp(radial,w.radius*.84,w.radius*1.18)
   const side=Math.sign(x)||1,suv=car.dimensions.h>1.65,nissan=/GT-R/i.test(car.root.name)
   const fallback=suv?.059:nissan?(z<0?.029:.038):.034
   let crownLimit=fallback
   // Probe the actual arch over the outer shoulder at rest, not a fictitious uniform wheel travel.
   for(const dz of [-.118,0,.106])for(const band of [.51,.82]){
    const crown=nominal+Math.sqrt(Math.max(.009,r*r-dz*dz)),xx=x+side*clamp(halfWidth*band,.033,.133)
    origin.set(xx,crown-.032,z+dz).applyMatrix4(car.root.matrixWorld)
    ray.set(origin,liftAxis);ray.near=.001;ray.far=.23
    const hit=ray.intersectObjects(shell,false)[0]
    if(hit)crownLimit=Math.min(crownLimit,hit.distance-.032-.013)
   }
   return {pivot,x,z,nominal,r,maxTravel:clamp(crownLimit,-.026,fallback),maxDroop:suv?.206:.185}
  }))
 }
 function wheelGap(root,w,offset){
  q.set(w.x,w.nominal+offset,w.z).applyQuaternion(root.quaternion).add(root.position)
  axle.set(1,0,0).applyQuaternion(w.pivot.quaternion).applyQuaternion(root.quaternion)
  const drop=Math.sqrt(Math.max(.01,1-axle.y*axle.y)),along=-axle.y*w.r/drop
  return q.y-w.r*drop-surface(q.x-axle.x*along,q.z-axle.z*along)
 }
 function correct(car,offset,grounded=true){
  const {root}=car,ws=profiles.get(car);up.set(0,1,0).applyQuaternion(root.quaternion)
  if(!grounded){for(let i=0;i<4;i++)offset[i]=clamp(offset[i],-ws[i].maxDroop,ws[i].maxTravel);return offset}
  const projected=Math.max(.72,up.y);let lift=0
  for(let i=0;i<4;i++){
   const w=ws[i],gap=wheelGap(root,w,offset[i]);
   demand[i]=offset[i]+(.006-gap)/projected
   if(w.pivot.visible)lift=Math.max(lift,demand[i]-w.maxTravel)
  }
  // Transfer excess compression to the sprung body instead of letting the tyre enter the fender.
  root.position.y+=lift*projected
  for(let i=0;i<4;i++){const w=ws[i];offset[i]=clamp(demand[i]-lift,-w.maxDroop,w.maxTravel)}
  return offset
 }
 const parked=new Float64Array(4),hs=new Float64Array(4)
 function park(car,p){
  const ws=profiles.get(car),{root}=car,c=Math.cos(p.yaw),s=Math.sin(p.yaw)
  for(let j=0;j<4;j++){const w=ws[j];hs[j]=surface(p.x+w.x*c+w.z*s,p.z-w.x*s+w.z*c);parked[j]=0}
  const pitch=clamp(Math.atan2((hs[0]+hs[1]-hs[2]-hs[3])*.5,ws[2].z-ws[0].z),-.64,.64)
  const roll=clamp(Math.atan2((hs[1]+hs[3]-hs[0]-hs[2])*.5,(ws[1].x-ws[0].x+ws[3].x-ws[2].x)*.5),-.55,.55)
  let y=0;for(let j=0;j<4;j++)y+=.25*(hs[j]+ws[j].r-ws[j].nominal)
  root.position.set(p.x,y+.006,p.z);root.rotation.set(pitch,p.yaw,roll,"YXZ")
  const clearance=car.dimensions.h>1.65?.22:.135
  let lift=0
  for(const x of [-.37,0,.37])for(const z of [-.44,-.25,0,.25,.44]){
   basis.set(x*car.dimensions.w,clearance,z*car.dimensions.l).applyQuaternion(root.quaternion).add(root.position)
   lift=Math.max(lift,surface(basis.x,basis.z)+.012-basis.y)
  }
  root.position.y+=Math.min(.18,lift)
  return correct(car,parked,true)
 }
 return {park,correct,profile:car=>profiles.get(car),gaps(car){return profiles.get(car).map(w=>wheelGap(car.root,w,w.pivot.position.y-w.nominal))}}
}
