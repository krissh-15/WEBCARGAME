import * as T from 'three'
import {bodyReflection} from './body-reflections.js'
import {fleet,TURBO,loadTurbo} from './alderwick-fleet.js'
import {stepRotorHeat,tintRotor} from './alderwick-rotor.js'
const clamp=T.MathUtils.clamp

function byFinish(g,filter=null,origin=null){
 const out=new T.BufferGeometry()
 for(const k of ['position','normal','uv'])out.setAttribute(k,k==='position'&&origin?g.getAttribute(k).clone():g.getAttribute(k))
 if(origin){const a=out.attributes.position;for(let i=0;i<a.count;i++)a.setXYZ(i,a.getX(i)-origin.x,a.getY(i)-origin.y,a.getZ(i)-origin.z)}
 const roles=g.attributes.panel.array,src=g.index.array,groups=new Map()
 for(let i=0;i<src.length;i+=3){
  if(filter&&!filter(src[i],src[i+1],src[i+2]))continue
  const role=roles[src[i]]
  if(!groups.has(role))groups.set(role,[])
  groups.get(role).push(src[i],src[i+1],src[i+2])
 }
 const idx=new src.constructor([...groups.values()].reduce((sum,list)=>sum+list.length,0))
 let start=0
 for(const [role,list] of groups){out.addGroup(start,list.length,role);idx.set(list,start);start+=list.length}
 out.setIndex(new T.BufferAttribute(idx,1))
 return out
}

export async function loadCar(scene,envMap){
 const spec=fleet[TURBO], parts=await loadTurbo()
 const root=new T.Group(),cabin=new T.Group(),cockpit=new T.Vector3(-.36,1.114,.12)
 root.name=spec.label
 const paint=(color,roughness=.48,metalness=.15,extra={})=>new T.MeshStandardMaterial({color,roughness,metalness,side:T.DoubleSide,...extra})
 const coat=new T.MeshPhysicalMaterial({color:spec.paint,metalness:.58,roughness:.235,clearcoat:1,clearcoatRoughness:.058,ior:1.48,side:T.DoubleSide})
 const glass=paint(0x152129,.084,.08,{transparent:true,opacity:.41,depthWrite:false})
 const front=paint(0xa3adb1,.16,.51,{emissive:0xd9f1ff})
 const tail=paint(0x980315,.14,.26,{emissive:0xff0016})
 front.name="flowrev.porsche.front.optics";tail.name="flowrev.porsche.rear.optics"
 const trim=paint(0x121619,.171,.45)
 const dark=paint(0x191b1e,.583,.054)
 const alloy=paint(0xd7dbde,.12,.91)
 const rimAlloy=paint(0x70767e,.25,.79);rimAlloy.name="Porsche graphite wheel"
 const rubber=paint(0x171719,.658,.035)
 const caliperPaint=paint(0xa47b3f,.27,.31)
 for(const [material,kind] of [[coat,'paint'],[glass,'glass'],[alloy,'chrome'],[rimAlloy,'forged'],[front,'optical'],[tail,'optical'],[trim,'composite']])bodyReflection(material,kind,envMap)
 const mats=Array(21).fill(dark)
 Object.assign(mats,{1:coat,2:glass,4:alloy,5:front,6:tail,7:trim,8:trim,11:tail,13:trim,19:trim,20:glass})
 const mesh=(parent,g,m)=>{const o=new T.Mesh(g,m);o.castShadow=o.receiveShadow=true;parent.add(o);return o}
 const body=mesh(root,byFinish(parts.body),mats)
 body.name='Porsche body'
 const nozzleRim=new T.TorusGeometry(.043,.0055,8,24),nozzleWall=new T.CylinderGeometry(.043,.042,.069,24,1,true)
 nozzleWall.rotateX(Math.PI/2)
 const nozzleFinish=paint(0x3b3837,.29,.77),insidePipe=paint(0x1b191a,.49,.36)
 bodyReflection(nozzleFinish,'metal',envMap)
 for(const [x,z,y] of spec.pipes){
  const rim=mesh(root,nozzleRim,nozzleFinish);rim.name='Factory exhaust rim';rim.position.set(x,y,z)
  const wall=mesh(root,nozzleWall,insidePipe);wall.name='Exhaust channel';wall.position.set(x,y,z-.032)
 }
 const cabinMats=mats.map((m,i)=>i===4?paint(0x63676b,.36,.49):m)
 const cabinPosition=parts.cabin.attributes.position,cabinRole=parts.cabin.attributes.panel
 const hub=new T.Vector3(-.35765,.7377,-.3330),wheelAxis=new T.Vector3(0,.31,1).normalize()
 function inWheel(i){
   const x=cabinPosition.getX(i),y=cabinPosition.getY(i),z=cabinPosition.getZ(i),role=cabinRole.getX(i)
   const plane=z+.31*(y-hub.y);
   return (role===3||role===4||role===19)&&x>=-.548&&x<=-.168&&y>=.555&&y<=.92&&plane>=-.363&&plane<=-.288;
 }
 const originalWheel=(a,b,c)=>inWheel(a)&&inWheel(b)&&inWheel(c)
 const inside=mesh(root,byFinish(parts.cabin,(a,b,c)=>!originalWheel(a,b,c)),cabinMats)
 inside.name='Porsche cabin'
 root.add(cabin)
 const ring=new T.Group()
 ring.name='Porsche factory steering wheel'
 ring.position.copy(hub);cabin.add(ring)
 const wheel=mesh(ring,byFinish(parts.cabin,originalWheel,hub),cabinMats)
 wheel.name='Native Porsche wheel and controls'
 if(wheel.geometry.index.count<500)throw Error("Porsche steering wheel geometry missing")
 const wheels=[], rotors=[]
 for(let axle=0;axle<2;axle++){
  const disc=paint(0x535457,.35,.65)
  rotors.push(disc)
  const finishes=mats.slice(),geometry=byFinish(parts.wheels[axle])
  Object.assign(finishes,{3:rubber,4:rimAlloy,9:disc,19:rimAlloy})
  for(const side of [-1,1]){
   const upright=new T.Group();root.add(upright)
   const spin=mesh(upright,geometry,finishes)
   spin.scale.x=side
   const caliper=mesh(upright,new T.BoxGeometry(.049,.165,.062),caliperPaint)
   caliper.position.set(.074*side,0,axle?-.163:.167)
   const radius=spec.radius[axle],scale=radius/(axle?.355:.339)
   upright.scale.set(Math.min(scale,(spec.w*.5-spec.track[axle])/(axle?.144:.123)),scale,scale)
   upright.position.set(side*spec.track[axle],radius,spec.z[axle])
   wheels.push({upright,spin,caliper,axle,side,radius})
  }
 }
 let lastSpeed=0, wheelAngle=0,wheelRate=0,thermal={}
 function reset(){lastSpeed=wheelAngle=wheelRate=0;ring.quaternion.identity();thermal={};for(const w of wheels)w.spin.rotation.x=0;for(const r of rotors)tintRotor(r.emissive,0)}
 function update(dt,s={}){
  dt=clamp(dt||0,0,.12)
  const velocity=s.speed||0,steer=clamp(s.steer||0,-.64,.64),brake=clamp(s.brakeLoad??s.brake??0,0,1)
  Object.assign(thermal,{speed:velocity,braking:brake>.035,brakeLoad:brake,handbrake:s.handbrake,frontAxle:s.frontAxle,rearAxle:s.rearAxle,tune:s.tune||{mass:1640,brakeAssist:8}})
  stepRotorHeat(thermal,dt,lastSpeed,s.wet||0)
  lastSpeed=velocity
  tintRotor(rotors[0].emissive,thermal.rotors?.f||0)
  tintRotor(rotors[1].emissive,thermal.rotors?.r||0)
  const n=Math.max(1,Math.ceil(dt*120)),h=dt/n,target=clamp(steer*14.6,-8.75,8.75)
  for(let i=0;i<n;i++){wheelRate+=((target-wheelAngle)*570-wheelRate*36)*h;wheelAngle+=wheelRate*h}
  ring.quaternion.setFromAxisAngle(wheelAxis,wheelAngle)
  const bend=Math.tan(steer)/spec.wb
  for(const [i,w] of wheels.entries()){
   const factor=1+w.side*spec.track[w.axle]*bend,yaw=w.axle?0:Math.atan2(spec.wb*bend,factor)
   w.upright.rotation.y=yaw
   w.upright.position.y=w.radius+(s.wheelY?.[i]||0)
   if(!(w.axle&&s.handbrake))w.spin.rotation.x=(w.spin.rotation.x-dt*velocity*factor/(w.radius*Math.cos(yaw)))%(Math.PI*2)
  }
  front.emissiveIntensity=s.lights?5.25:.57
  tail.emissiveIntensity=(brake>.035||s.handbrake)?1.9:s.lights?.89:.52
  glass.opacity=s.inside?.09:.41
  cabin.visible=!!s.inside
 }
 scene.add(root);update(0)
 return {root,body,cabin,cockpit,steering:ring,wheels,rotors,update,reset,
  dimensions:spec, get temperatures(){return thermal.rotors}}
}


