import * as T from 'three'
// Holographic GPS: flowing chevrons on the road, a beacon at the waypoint and a turn readout.
export function makeNav(scene,world,map){
 const shape=new T.Shape([[0,1.3],[1.4,-.5],[1.4,-1.2],[0,.45],[-1.4,-1.2],[-1.4,-.5]].map(p=>new T.Vector2(...p)))
 const glow=(o)=>new T.MeshBasicMaterial({color:0x00f0c8,transparent:true,opacity:o,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide})
 const arrows=new T.InstancedMesh(new T.ShapeGeometry(shape).rotateX(Math.PI/2),glow(.75),24);arrows.frustumCulled=false;scene.add(arrows)
 const beacon=new T.Group(),ring=new T.Mesh(new T.TorusGeometry(5,.22,6,6),glow(.9)),beam=new T.Mesh(new T.CylinderGeometry(1.2,1.2,160,6,1,true),glow(.22))
 ring.rotation.x=Math.PI/2;ring.position.y=1.2;beam.position.y=80;beacon.add(ring,beam);scene.add(beacon)
 const pill=document.createElement('div');pill.className='navpill';pill.hidden=true;document.body.append(pill)
 const o=new T.Object3D();let t=0,tick=0
 return {update(dt,pos,event,hide){
  t+=dt;const {points,waypoint}=map.route(),path=event?event.points:points
  beacon.visible=!!waypoint&&!event;if(beacon.visible){beacon.position.set(waypoint.x,world.height(waypoint.x,waypoint.z),waypoint.z);ring.rotation.z=t}
  let n=0,start=0,best=Infinity
  if(path.length>1&&(event||waypoint)){
   for(let i=0;i<path.length;i++){const d=(path[i].x-pos.x)**2+(path[i].z-pos.z)**2;if(d<best){best=d;start=i}}
   let travelled=0,next=9+(t*9)%9
   for(let i=start;i<path.length-1&&n<24;i++){
    const a=path[i],b=path[i+1],len=Math.hypot(b.x-a.x,b.z-a.z)
    while(len&&next<=travelled+len&&n<24){const k=(next-travelled)/len,x=a.x+(b.x-a.x)*k,z=a.z+(b.z-a.z)*k
     o.position.set(x,world.sample(x,z).height+.16,z);o.rotation.y=Math.atan2(b.x-a.x,b.z-a.z);o.updateMatrix();arrows.setMatrixAt(n++,o.matrix);next+=9}
    travelled+=len
   }
  }
  arrows.count=n;arrows.instanceMatrix.needsUpdate=true
  pill.hidden=hide||!n
  if(!pill.hidden&&(tick+=dt)>.25){tick=0
   const head=i=>Math.atan2(path[i+1].x-path[i].x,path[i+1].z-path[i].z),first=head(Math.min(start,path.length-2))
   let dist=0,turn=0,at=0,total=0
   for(let i=start;i<path.length-1;i++){const len=Math.hypot(path[i+1].x-path[i].x,path[i+1].z-path[i].z);total+=len
    const d=Math.atan2(Math.sin(head(i)-first),Math.cos(head(i)-first));if(!turn&&total<700&&Math.abs(d)>.7){turn=d;at=total}}
   pill.innerHTML='<b>'+(turn>0?'↰':turn<0?'↱':'↑')+'</b><span>'+Math.round(turn?at:Math.min(total,700))+' m<small>'+(total/1000).toFixed(1)+' km to '+(event?'finish':'waypoint')+'</small></span>'
   if(!event&&total<22)map.clearWaypoint()
  }
 }}
}
