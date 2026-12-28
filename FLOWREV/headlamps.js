import * as T from 'three'
import {clamp} from './world.js'

export function makeHeadlamps(scene){
 const lenses=[new T.Vector3(),new T.Vector3()],reflectors=[new T.Vector3(),new T.Vector3()],targets=[new T.Vector3(),new T.Vector3()]
 const origin=new T.Vector3(),direction=new T.Vector3(0,-.035,-1).normalize()
 const spots=lenses.map((v,i)=>{
  const light=new T.SpotLight(0xedf4ff,0,56,.39,.62,2)
  light.name='FLOWREV dipped beam '+i
  light.target.name=light.name+' target'
  scene.add(light,light.target)
  return light
 })
 const rig={spots,lenses,reflectors,origin,direction,right:new T.Vector3(1,0,0),power:0,nose:2.1,spacing:.68,halfWidth:1,spread:.092,reach:33,opticWidth:.24,opticHeight:.15}
 function update(car,weather,active,lighting){
  const root=car.root,isSUV=/Cadillac/i.test(root.name),isNissan=/GT-R/i.test(root.name)
  const dims=car.dimensions,[x,y,z]=dims.head||[isSUV?.86:isNissan?.68:.68,isSUV?.92:isNissan?.64:.697,-dims.l*.47]
  const [lx,ly,lz]=isNissan?[.69,.742,-1.997]:isSUV?[.85,1.01,-2.333]:[x,y,z+.026]
  const night=1-clamp((weather.ambient-.52)/1.2)
  rig.power=active?(.48+.52*night):0;rig.nose=Math.max(.9,dims.l*.5-.14);rig.spacing=x
  rig.halfWidth=dims.w*.5;rig.spread=isSUV?.106:isNissan?.095:.085;rig.reach=isSUV?36:isNissan?33:32
  rig.opticWidth=isSUV?.26:isNissan?.31:.22;rig.opticHeight=isSUV?.23:isNissan?.105:.16
  rig.right.set(1,0,0).applyQuaternion(root.quaternion)
  origin.set(0,y,z).applyQuaternion(root.quaternion).add(root.position)
  direction.set(0,-y/(rig.reach*.78),-1).applyQuaternion(root.quaternion).normalize()
  for(const [i,p] of lenses.entries()){
   const s=i?1:-1
   p.set(s*x,y,z).applyQuaternion(root.quaternion).add(root.position)
   reflectors[i].set(s*lx,ly,lz).applyQuaternion(root.quaternion).add(root.position)
   targets[i].set(s*(x+rig.halfWidth*.38),y*.14,z-rig.reach*.76).applyQuaternion(root.quaternion).add(root.position)
   spots[i].position.copy(p);spots[i].target.position.copy(targets[i])
   spots[i].distance=rig.reach*1.15;spots[i].angle=.27+rig.spread*.45;spots[i].penumbra=.82
   spots[i].intensity=active&&lighting?14+71*night+27*weather.rain:0
  }
 }
 return {rig,update}
}


