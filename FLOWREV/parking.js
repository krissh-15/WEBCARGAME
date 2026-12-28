import * as T from 'three'
import {clamp,smooth} from './world.js'

// Local coordinates: +x is the turnout side, +z points back down the road.
export function makeParking(world,scene,count){
 const p=world.at(0,46),c=Math.cos(p.yaw),s=Math.sin(p.yaw),half=Math.max(10.7,count*2.5+2.0)
 const oldHeight=world.height,oldSample=world.sample,oldInfo=world.info
 function local(x,z){const a=x-p.x,b=z-p.z;return {u:a*c-b*s,v:a*s+b*c}}
 function place(u,v){return {x:p.x+u*c+v*s,z:p.z-u*s+v*c}}
 const grade=(u,v)=>p.y+.028+.010*u+.032*v
 const rects=[{a:5.1,b:23.4,d:-half,e:half},{a:3.35,b:5.1,d:-4.6,e:4.6}]
 function get(x,z){
  const {u,v}=local(x,z)
  const inside=u>=5.1&&u<=23.4&&Math.abs(v)<=half || u>=3.35&&u<5.1&&Math.abs(v)<=4.6
  const a=Math.max(0,5.1-u,u-23.4),b=Math.max(0,Math.abs(v)-half)
  const w=(1-smooth(.0,2.6,Math.hypot(a,b)))*smooth(3.35,6.0,u)
  const entry=(1-smooth(4.6,7,Math.abs(v)))*smooth(3.25,5.6,u)*(1-smooth(23.4,25.5,u))
  const weight=Math.max(w,entry)
  return {u,v,inside,weight}
 }
 world.height=(x,z)=>{
  const t=get(x,z),y=oldHeight(x,z);return y+(grade(t.u,t.v)-y)*t.weight
 }
 world.sample=(x,z)=>{
  const t=get(x,z),a=oldSample(x,z)
  if(t.weight)a.height+=(grade(t.u,t.v)-a.height)*t.weight
  if(t.inside){a.dirt=false;a.distance=0;a.width=7}
  return a
 }
 world.info=(x,z,force=false)=>{
  const t=get(x,z),a=oldInfo(x,z,force)
  if(t.weight)a.height+=(grade(t.u,t.v)-a.height)*t.weight
  if(t.inside){a.dirt=false;a.distance=0;a.width=7}
  return a
 }
 world.parkingEntrance=(x,z)=>{const t=local(x,z);return t.u>1.5&&t.u<8.6&&Math.abs(t.v)<6.7}
 function flat(u,v){const a=place(u,v);return {...a,y:world.height(a.x,a.z)}}
 for(let v=-half+2;v<=half;v+=4.4){const q=place(14.3,v);world.reserve(q.x,q.z,10.2)}
 const group=new T.Group();group.name='FLOWREV trailhead parking';scene.add(group)
 const paint=new T.MeshStandardMaterial({color:0xd0c9b1,roughness:.87})
 const dark=new T.MeshStandardMaterial({color:0x2b3430,roughness:.69})
 const warm=new T.MeshStandardMaterial({color:0x665043,roughness:.88})
 const concrete=new T.MeshStandardMaterial({color:0x7e7a70,roughness:.93})
 function slab(u,v,w,l,mat,lift=.04){
  const a=flat(u,v),m=new T.Mesh(new T.BoxGeometry(w,.018,l),mat)
  m.position.set(a.x,a.y+lift,a.z);m.rotation.y=p.yaw;m.receiveShadow=true;group.add(m);return m
 }
 function block(u,v,w,h,l,mat){
  const a=flat(u,v),m=new T.Mesh(new T.BoxGeometry(w,h,l),mat)
  m.position.set(a.x,a.y+h/2,a.z);m.rotation.y=p.yaw;m.castShadow=m.receiveShadow=true;group.add(m);return m
 }
 const slots=[]
 for(let i=0;i<count;i++){
  const v=(i-(count-1)/2)*4.55
  slots.push({...flat(17.2,v),yaw:p.yaw+Math.PI/2})
  slab(17.0,v-1.82,6.5,.082,paint);slab(17.0,v+1.82,6.5,.082,paint)
  slab(20.26,v,.082,3.68,paint)
  block(21.3,v,.24,.11,2.15,concrete)
 }
 for(let v=-half+1;v<=half;v+=3.4){
  const post=block(22.8,v,.17,.85,.17,warm)
  const q=place(22.8,v);world.addCollider(q.x,q.z,.16)
  block(22.8,v,.20,.055,.20,paint).position.y=post.position.y+.25
 }
 for(const v of [-half+1.1,half-1.1]){
  block(21.9,v,.14,3.2,.14,dark)
  const lamp=block(21.65,v,.66,.15,.36,dark);lamp.position.y+=3.02
  const lampGlass=new T.MeshStandardMaterial({color:0xd6c59c,emissive:0xffdda1,emissiveIntensity:.55,roughness:.55})
  block(21.64,v,.51,.055,.27,lampGlass).position.y=lamp.position.y-.084
 }
 const sign=document.createElement('canvas');sign.width=512;sign.height=192
 const ctx=sign.getContext('2d')
 ctx.fillStyle='#172235';ctx.fillRect(0,0,512,192);ctx.lineWidth=8;ctx.strokeStyle='#d9b77b';ctx.strokeRect(9,9,494,174)
 ctx.textAlign='center';ctx.fillStyle='#ecf2df';ctx.font='bold 58px Segoe UI';ctx.fillText('FLOWREV',256,80)
 ctx.font='bold 28px Segoe UI';ctx.fillText('FOREST PARKING',256,139)
 const texture=new T.CanvasTexture(sign);texture.colorSpace=T.SRGBColorSpace
 const q=flat(9.3,-half+.8),board=new T.Mesh(new T.PlaneGeometry(2.8,1.05),new T.MeshStandardMaterial({map:texture,side:T.DoubleSide,roughness:.79}))
 board.position.set(q.x,q.y+1.48,q.z);board.rotation.y=p.yaw;group.add(board)
 for(const u of [8.24,10.36])block(u,-half+.8,.14,1.43,.14,warm)
 slots.sort((a,b)=>Math.abs(local(a.x,a.z).v)-Math.abs(local(b.x,b.z).v))
 return {slots,start:{...flat(8.8,0),yaw:p.yaw-Math.PI/2,pitch:-.075},rects,flat,p}
}

