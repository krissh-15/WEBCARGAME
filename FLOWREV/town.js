import * as T from 'three'
import {rng} from './world.js'

export function makeTown(scene,world,tex){
 const random=rng(483),box=new T.BoxGeometry(),pole=new T.CylinderGeometry(.08,.1,1,6)
 const solid=new T.MeshLambertMaterial(),windows=new T.MeshLambertMaterial({color:0x75929d,emissive:0xffc078,emissiveIntensity:0})
 const plaster=new T.MeshLambertMaterial({map:tex.stucco}),tile=new T.MeshLambertMaterial({map:tex.siding})
 const glow=new T.MeshBasicMaterial({color:0xffdd99})
 const batches=new Map(),obj=new T.Object3D(),color=new T.Color()
 function part(geo,mat,x,y,z,w,h,l,tint,yaw=0,roll=0){
  const key=geo.id+':'+mat.id
  if(!batches.has(key))batches.set(key,{geo,mat,matrices:[],colors:[]})
  const b=batches.get(key)
  obj.position.set(x,y,z);obj.rotation.set(0,yaw,roll,'YXZ');obj.scale.set(w,h,l);obj.updateMatrix()
  b.matrices.push(obj.matrix.clone());b.colors.push(color.set(tint).clone())
 }
 const path=world.paths[4]
 for(let s=85;s<path.length-24;s+=29)for(const side of [-1,1]){
  const p=world.at(4,s),off=side*(19+random()*5)
  if(p.x> -780||p.z<65||p.z>420)continue
  const x=p.x+p.dz*off,z=p.z-p.dx*off,y=world.height(x,z)
  if(world.info(x,z).distance<12)continue
  world.reserve(x,z,10)
  const yaw=Math.atan2(-p.dz*side,p.dx*side),c=Math.cos(yaw),sn=Math.sin(yaw)
  const w=7+random()*2,l=6+random()*2,h=3.2+random()*1.3
  const tint=[0xc5b69a,0xbba99a,0xd0c8ae,0xaab9b3][Math.floor(random()*4)]
  function local(geo,mat,dx,dy,dz,a,b,d,col,roll=0){
   part(geo,mat,x+c*dx+sn*dz,y+dy,z-sn*dx+c*dz,a,b,d,col,yaw,roll)
  }
  local(box,solid,0,-.55,0,w+.3,1.3,l+.3,0x77736c)
  local(box,plaster,0,h/2,0,w,h,l,tint)
  const slope=.32,half=w/2
  for(const sign of [-1,1]){
   local(box,tile,sign*half/2,h+half*.17,0,half/Math.cos(slope)+.3,.18,l+.7,0x9c8170,-sign*slope)
   for(const dx of [-w*.29,w*.29]){
    local(box,solid,dx,1.85,sign*(l/2+.045),1.35,1.3,.12,0x645b50)
    local(box,windows,dx,1.85,sign*(l/2+.12),1.12,1.05,.06,0xffffff)
   }
  }
  local(box,solid,0,1.08,-l/2-.06,1.04,2.16,.14,0x584638)
  local(box,solid,0,.03,-l/2-.48,1.65,.18,.85,0x888078)
  local(box,plaster,w*.26,h+.65,l*.21,.54,1.25,.58,tint)
  local(box,solid,w*.26,h+1.29,l*.21,.68,.13,.72,0x655b54)
  world.addCollider(x,z,Math.max(w,l)*.44)
 }
 for(let s=25;s<path.length-10;s+=38){
  const p=world.at(4,s)
  if(p.x> -780||p.z<65||p.z>420)continue
  const x=p.x-p.dz*(p.width+2),z=p.z+p.dx*(p.width+2),y=world.height(x,z)
  part(pole,solid,x,y+2.3,z,1,4.6,1,0x606360)
  part(box,glow,x,y+4.55,z,.55,.16,.55,0xffffff)
 }
 for(const b of batches.values()){
  const mesh=new T.InstancedMesh(b.geo,b.mat,b.matrices.length)
  b.matrices.forEach((m,i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,b.colors[i])})
  scene.add(mesh)
 }
 return {setNight(night){windows.emissiveIntensity=night?1.1:0;glow.color.setHex(night?0xffdc93:0x8f8980)}}
}
