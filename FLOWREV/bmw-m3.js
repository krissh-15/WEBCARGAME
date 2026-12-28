import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'

// The supplied model combines several wheels into one mesh. Separate its
// triangles by axle and side while retaining the original UVs and normals.
function splitWheelMesh(mesh){
 const g=mesh.geometry,p=g.attributes.position,index=g.index
 const count=index?index.count:p.count, bins=[[],[],[],[]]
 const v=new T.Vector3(),c=new T.Vector3()
 for(let i=0;i<count;i+=3){
  const tri=[0,1,2].map(k=>index?index.getX(i+k):i+k)
  c.set(0,0,0)
  for(const n of tri)c.add(v.fromBufferAttribute(p,n).applyMatrix4(mesh.matrixWorld))
  c.multiplyScalar(1/3)
  const axle=c.z<-.1318?0:2,side=c.x<0?0:1
  bins[axle+side].push(...tri)
 }
 const result=[]
 for(let b=0;b<4;b++){
  if(!bins[b].length)continue
  const remap=new Map(),indices=[],vertices=[]
  for(const n of bins[b]){
   if(!remap.has(n)){remap.set(n,vertices.length);vertices.push(n)}
   indices.push(remap.get(n))
  }
  const part=new T.BufferGeometry()
  for(const [key,a] of Object.entries(g.attributes)){
   const values=new Float32Array(vertices.length*a.itemSize)
   for(let i=0;i<vertices.length;i++)for(let k=0;k<a.itemSize;k++)values[i*a.itemSize+k]=a.getComponent(vertices[i],k)
   part.setAttribute(key,new T.BufferAttribute(values,a.itemSize))
  }
  part.setIndex(indices);part.computeBoundingBox();part.computeBoundingSphere()
  const copy=mesh.clone(false);copy.geometry=part
  mesh.parent.add(copy);copy.updateWorldMatrix(true,false)
  result.push({mesh:copy,slot:b})
 }
 mesh.removeFromParent()
 return result
}

export async function loadBMW(scene){
 const url=new URL('./assets/car/bmw-m3-e46-gtr.glb',import.meta.url).href
 const {scene:model}=await new GLTFLoader().loadAsync(url)
 const root=new T.Group(),cabin=new T.Group()
 root.name='BMW M3 E46 GTR'
 // Convert the source's small units and +Z nose into FLOWREV metres and -Z.
 model.scale.setScalar(100);model.rotation.y=Math.PI
 model.position.set(0,.1175,.0677)
 root.add(model,cabin);root.updateMatrixWorld(true)
 const centers=[
  new T.Vector3(-.79,.3304,-1.5123),new T.Vector3(.79,.3304,-1.5123),
  new T.Vector3(-.79,.3304,1.2487),new T.Vector3(.79,.3304,1.2487)
 ]
 const wheels=centers.map((center,i)=>{
  const pivot=new T.Group(),roll=new T.Group()
  root.add(pivot);pivot.position.copy(center);pivot.add(roll)
  return {pivot,roll,spin:roll,center,radius:.3305,front:i<2,angle:0}
 })
 root.updateMatrixWorld(true)
 const meshes=[]
 model.traverse(o=>{if(o.isMesh)meshes.push(o)})
 const lamps=[]
 for(const mesh of meshes){
  const name=mesh.name
  if(/Tire_High|SM_Hub_|SM_Disk_|SM_Brake_/i.test(name)){
   for(const part of splitWheelMesh(mesh)){
    const w=wheels[part.slot]
    ;(/SM_Brake_/i.test(name)?w.pivot:w.roll).attach(part.mesh)
    part.mesh.castShadow=part.mesh.receiveShadow=true
   }
   continue
  }
  // Keep all embedded maps, including the blue and silver livery.
  const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material]
  const copies=materials.map(m=>{
   let copy=m.clone()
   if(/Carpaint_Blue/i.test(m.name)&&copy.isMeshStandardMaterial){
    if(!copy.isMeshPhysicalMaterial){
     const physical=new T.MeshPhysicalMaterial()
     T.MeshStandardMaterial.prototype.copy.call(physical,copy)
     copy=physical
    }
    copy.clearcoat=.85
    copy.clearcoatRoughness=.14
    copy.roughness=Math.min(copy.roughness,.29)
   }
   for(const key of ['map','normalMap','roughnessMap','metalnessMap','aoMap']){
    if(copy[key])copy[key].anisotropy=8
   }
   if(/red_glass/i.test(m.name)&&copy.isMeshStandardMaterial)lamps.push(copy)
   return copy
  })
  mesh.material=Array.isArray(mesh.material)?copies:copies[0]
  mesh.castShadow=!copies.some(m=>m.transparent);mesh.receiveShadow=true
 }
 const dimensions={name:'bmw-m3-e46-gtr',drivetrain:'sport',h:1.35,l:4.67,w:1.94,
  z:[-1.5123,1.2487],track:[.79,.79],radius:[.3305,.3305],gas:1,
  handling:{steeringRate:1.10,grip:1.03,braking:1.08,power:.97}}
 const cockpit=new T.Vector3(-.39,1.03,-.15)
 function reset(){
  for(const w of wheels){w.angle=0;w.roll.rotation.x=0;w.pivot.rotation.y=0;w.pivot.position.copy(w.center)}
 }
 function update(dt,s={}){
  dt=Math.max(0,Math.min(dt||0,.15))
  for(const [i,w] of wheels.entries()){
   w.pivot.rotation.y=w.front?(s.wheelSteer?.[i]??s.steer??0):0
   w.pivot.position.y=w.center.y+(s.wheelY?.[i]||0)
   if(!(s.handbrake&&!w.front))w.angle-=dt*(s.speed||0)/w.radius
   w.roll.rotation.x=w.angle
  }
  for(const m of lamps){m.emissive.setHex(0xff1609);m.emissiveIntensity=(s.brakeLoad||s.brake||s.handbrake)?2.2:s.lights?.8:.12}
  cabin.visible=!!s.inside
 }
 scene.add(root);update(0)
 return {root,body:model,cabin,cockpit,wheels,dimensions,update,reset}
}
