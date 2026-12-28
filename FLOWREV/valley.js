import * as T from 'three'
import {rng} from './world.js'
import {foundation} from './foundations.js'
const {cos,sin,PI,atan2,hypot}=Math
// Static surroundings share materials and instance buffers by district.
export function dressValley(scene,world,tex){
 const rand=rng(933),groups=new Map(),dummy=new T.Object3D(),color=new T.Color()
 const box=new T.BoxGeometry(),pole=new T.CylinderGeometry(.5,.5,1,10),flat=new T.PlaneGeometry()
 const plain=new T.MeshLambertMaterial()
 const wood=new T.MeshLambertMaterial({map:tex.wood}),roof=new T.MeshLambertMaterial({map:tex.siding}),stucco=new T.MeshLambertMaterial({map:tex.stucco})
 const v1=new T.Vector3(),v2=new T.Vector3(),axis=new T.Vector3(0,1,0)
 function add(geo,m,x,y,z,a,b,c,tint,yaw=0,pitch=0,roll=0){
  const id=[geo.id,m.id,Math.floor(x/410),Math.floor(z/410)].join(':')
  let batch=groups.get(id)
  if(!batch)groups.set(id,batch={geo,m,items:[]})
  dummy.position.set(x,y,z)
  if(yaw?.isQuaternion)dummy.quaternion.copy(yaw)
  else dummy.rotation.set(pitch,yaw,roll,'YXZ')
  dummy.scale.set(a,b,c);dummy.updateMatrix()
  batch.items.push(dummy.matrix.clone(),color.set(tint).clone())
 }
 const bar=(...args)=>add(box,plain,...args)
 const cyl=(...args)=>add(pole,plain,...args)
 function beam(x,y,z,u,v,w,r,h,tint){
  v1.set(x,y,z);v2.set(u,v,w).sub(v1)
  const length=v2.length(),q=new T.Quaternion().setFromUnitVectors(axis,v2.normalize())
  add(box,plain,(x+u)*.5,(y+v)*.5,(z+w)*.5,r,length+.017,h,tint,q)
 }
 function side(p,d){const x=p.x-p.dz*d,z=p.z+p.dx*d;return {x,y:world.height(x,z),z}}
 function roadSign(id,dist,dir,label,arrow){
  const p=world.at(id,dist),{x,y,z}=side(p,dir*(p.width+1.66))
  const a=p.yaw+(dir<0?PI:0),l=2.51
  if(world.info(x,z).distance<p.width+.9)return
  const c=document.createElement('canvas');c.width=512;c.height=190
  const g=c.getContext('2d')
  g.fillStyle='#104478';g.fillRect(0,0,512,190)
  g.strokeStyle='#d3dfec';g.lineWidth=5;g.strokeRect(7,7,498,176)
  g.fillStyle='#f4fbff';g.textAlign='center'
  g.font='bold 59px Arial';g.fillText(label,255,79)
  g.font='bold 54px Arial';g.fillText(arrow,255,149)
  const map=new T.CanvasTexture(c);map.anisotropy=4;map.colorSpace=T.SRGBColorSpace
  const m=new T.MeshLambertMaterial({map})
  add(flat,m,x+.055*sin(a),y+2.75,z+.055*cos(a),l,.93,1,0xffffff,a)
  bar(x,y+2.75,z,l,.93,.092,0x737b79,a)
  cyl(x,y+1.38,z,.103,2.9,.103,0x9ca59f);world.addCollider(x,z,.09)
 }
 function guard(p,b,d){
  const l=p.width+1.08,A=side(p,l*d),B=side(b,l*d)
  if(world.parkingEntrance?.(A.x,A.z)||world.parkingEntrance?.(B.x,B.z)||world.nearJunction(A.x,A.z,19)||world.info(A.x,A.z).distance<p.width+.6)return
  if(world.info(B.x,B.z).distance<p.width+.6)return
  const {x,y,z}=A,angle=atan2(B.x-x,B.z-z)
  const len=hypot(B.x-x,B.z-z),tilt=-atan2(B.y-y,len)
  const woodrail=p.id===2
  const metal=woodrail?0x5f5241:0xb5bdbe
  bar(x-.063*d*cos(angle),y+.29,z+.063*d*sin(angle),.135,1.01,.14,woodrail?0x61564b:0x878d8b,angle)
  function strip(h,w,r,color){
   bar((x+B.x)*.5,(y+B.y)*.5+h,(z+B.z)*.5,w,r,hypot(len,B.y-y)+.048,color,angle,tilt)
  }
  strip(.68,.11,woodrail?.093:.155,metal)
  strip(woodrail?.355:.55,.092,woodrail?.073:.11,woodrail?metal:0x8a9190)
  if(!woodrail)strip(.76,.12,.036,0xd6d5ca)
  if(p.index%4===0){
   bar(x,y+.77,z,.061,.25,.065,metal,angle)
   cyl(x,y+.89,z,.108,.064,.108,0xffc15b,angle,PI*.5)
  }
  const n=Math.ceil(len/.48)
  for(let j=0;j<n;j++)world.addCollider(x+(B.x-x)*j/n,z+(B.z-z)*j/n,.135)
 }
 function utility(p,last){
  const m=side(p,p.width+2.94)
  let {x,y,z}=m
  if(world.info(x,z).distance<p.width+2||world.nearJunction(x,z,19))return last
  const h=10.5+rand(),dx=Math.cos(p.yaw),dz=-Math.sin(p.yaw)
  cyl(x,y+h*.5-.3,z,.264,h+.64,.264,0x8b8981)
  for(const height of [h-1.15,h-.32])bar(x,y+height,z,2.47,.088,.094,0x494641,p.yaw)
  for(let j=0;j<5;j++)cyl(x,y+1+j*.14,z,.271,.139,.271,j%2===0?0xb5a155:0x393834)
  if(rand()<.32)cyl(x+dx*.34,y+h-2.14,z+dz*.34,.54,.89,.54,0x72776e)
  m.wires=[]
  for(let j=0;j<4;j++){
   const k=j===3?-.63:j-1,v=y+h-(j===3?1.02:.21)
   const end=[x+k*dx,v,z+k*dz]
   cyl(end[0],v,end[2],.114,.22,.114,0x615751)
   const start=last?.wires[j];m.wires.push(end)
   if(!start||hypot(end[0]-start[0],end[2]-start[2])>105)continue
   let prev=start
   for(let step=1;step<=6;step++){
    const t=step/6
    const curr=end.map((n,k)=>start[k]+t*(n-start[k])-(k===1?3.8*t*(1-t):0))
    beam(...prev,...curr,.026,.026,0x292929);prev=curr
   }
  }
  world.addCollider(x,z,.18);return m
 }
 for(const path of world.paths){
  let last=null
  for(let i=0;i<path.points.length-1;i++){
   let p=path.points[i],q=path.points[i+1]
   if(p.dirt)continue
   const pass=p.zone==='pass'
   if(path.id!==2&&i%16===4)last=utility(p,last)
   for(const d of [-1,1]){
    const rails=pass?(path.id===3?d===-1||Math.sin(.021*p.s)>0:d===1||Math.sin(.011*p.s)>.38):
      p.zone==='cedars'?(path.id===2?Math.cos(.018*p.s)>.03:(d===1?Math.sin(.017*p.s)>-.4:Math.cos(.023*p.s)<-.62)):d===-1&&Math.cos(.013*p.s)>.6
    if(rails)guard(p,q,d)
    else if(i%10===3&&!world.nearJunction(p.x,p.z,18)){
     const {x,y,z}=side(p,d*(p.width+.90))
     bar(x,y+.44,z,.087,1.03,.103,0xe1e0d8,p.yaw)
     bar(x,y+.83,z,.091,.166,.115,0x272820,p.yaw)
     bar(x,y+.849,z,.077,.072,.125,d<0?0xffae2d:0xfff7e2,p.yaw)
    }
   }
  }
 }
 for(const spec of [[0,155,1,'木材 • Offroad','↗   01'],[0,263,-1,'製材所','↖   01'],[1,432,1,'杉林 • Sarayu','←   02'],[0,858,1,'杉林 • Sarayu','↗   02'],[0,2326,1,'峠 • Mountain','↗   03'],[0,3337,1,'峠 • Mountain','↗   03'],[0,3710,1,'杉林 • Sarayu','↗   02']])roadSign(...spec)
 function building(id,s,d,type=0){
  const p=world.at(id,s),A=side(p,d),a=p.yaw+(d<0?PI*.5:-PI*.5)
  const X=cos(a),Z=-sin(a),C=sin(a),D=cos(a)
  const W=type===1?19:type===2?7.6:12,H=type===1?5.85:type===2?3.7:5.64,B=type===1?11:7.6
  const footing=foundation(world,A.x,A.z,W+.3,B+.3,a)
  A.y=footing.floor
  world.reserve(A.x,A.z,W*.75+3)
  const point=(x,z)=>[A.x+X*x+C*z,A.z+Z*x+D*z]
  function b(x,y,z,w,h,l,tint,mat=plain,r=0){
   const [u,v]=point(x,z)
   add(box,mat,u,A.y+y,v,w,h,l,tint,a,r)
  }
  b(0,(footing.bottom-A.y)/2,0,W+.17,A.y-footing.bottom,B+.17,0x686960)
  for(let j=0;j<W/3;j++){
   const w=W/Math.ceil(W/3)
   b(-W/2+(j+.5)*w,H*.5,0,w+.003,H,B,type===1?0xfff9ed:0xdcd6c9,type===1||type===2?wood:stucco)
  }
  for(let i=0;i<7;i++)b(0,H+.12+i*.25,0,W,.255,B*(1-i/7),0xc4baa8,wood)
  for(let j of [-1,1]){
   const slope=Math.atan2(1.79,B*.5)
   const r=type===2?0x737576:0x727c89
   b(0,H+.73,j*(B/4+.47),W+1.58,.186,(B/2+1.15)/cos(slope),r,plain,slope*j)
   for(let i=-W*.5-.7;i<W*.5+.7;i+=.4)b(i,H+.83,j*(B/4+.47),.045,.049,(B/2+1.15)/cos(slope),0x596170,plain,slope*j)
   b(0,H-.18,j*(B*.5+.97),W+1.59,.22,.1,0x403f3c)
   b(0,.54,j*(B*.5+.08),W,.15,.17,0x52524b)
   b(0,H-.63,j*(B*.5+.08),W,.26,.17,0x433d36)
   const walls=type===2?2:4
   for(let n=0;n<=walls;n++){
    const x=-W/2+n*W/walls,z=(B/2+.09)*j
    b(x,H/2,z,.165,H,.19,0x453a30)
    if(n===walls)break
    const span=W/walls,cx=x+span/2
    if(type===1&&n<3){
     b(cx,2.33,z,span-.19,4.41,.12,0xa8acb1,roof)
     for(let k=0;k<=11;k++)b(cx,.35+.36*k,z+.066*j,span-.15,.028,.04,0x574d42)
    }else{
     const h=H*.58
     b(cx,h,z,span-.48,1.64,.12,0x2f4149)
     for(let k=0;k<=4;k++)b(cx+(span-.45)*(k/4-.5),h,z+.072*j,.066,1.76,.08,0x7b766e)
     for(let k=-1;k<2;k++)b(cx,h+.85*k,z+.072*j,span-.4,.075,.08,0x635a4d)
     b(cx,h+1.12,z+.31*j,span-.21,.105,.92,0x494d50,plain,.16*j)
    }
   }
   for(let k=-1;k<=1;k++){
    b(j*(W/2+.12),H*.5,k*B*.5,.155,H,.16,0x433932)
    if(k===1)continue
    b(j*(W/2+.06),H*.61,(k+.5)*B*.5,.13,1.38,B/2-.62,0x475357)
    for(let m=0;m<=4;m++)b(j*(W/2+.14),H*.61,(k+.5)*B*.5+(m/4-.5)*(B/2-.62),.08,1.54,.065,0x675b4e)
   }
  }
  b(0,H+1.8,0,W+1.65,.16,.25,0x474c51)
  for(let u=-W*.5+.67;u<W*.5;u+=1.19)for(let v=-B*.5+.67;v<B*.5;v+=1.19)world.addCollider(...point(u,v),.9)
  if(type===1){
   for(const k of [-1,1]){
    for(let row=0;row<5;row++)for(let j=0;j<8-row;j++){
     const d=.41+rand()*.048,x=k*(W/2+3.74)+(j-(7-row)*.5)*.48,z=1.06+rand()*.39
     const [u,v]=point(x,z)
     const y=world.height(u,v)+.18+row*.407
     cyl(u,y,v,d,6.4,d,rand()>.45?0x554132:0x66503a,a,PI*.5)
     for(let side of [-1,1])cyl(u+side*3.208*C,y,v+side*3.208*D,d*.87,.025,d*.87,0xc7a476,a,PI*.5)
    }
    for(let i=-1;i<=1;i++)world.addCollider(...point(k*(W/2+3.74),1+i*2),1.68)
   }
  }
 }
 for(const args of [[1,332,-16,1],[1,398,19,2],[0,88,-23,2],[0,536,19,0],[0,805,17,2],[0,1078,28],[0,1120,25,2],[0,1211,-26],[0,1488,26],[0,1548,29,2],[0,1560,-32],[0,1690,-25,2],[2,892,24,2],[2,1102,-20]])building(...args)
 for(const {geo,m,items} of groups.values()){
  const inst=new T.InstancedMesh(geo,m,items.length/2)
  inst.matrixAutoUpdate=false
  for(let i=0;i<items.length;i+=2){inst.setMatrixAt(i/2,items[i]);inst.setColorAt(i/2,items[i+1])}
  inst.computeBoundingSphere();inst.castShadow=inst.receiveShadow=true;inst.layers.enable(1);scene.add(inst)
 }
}


