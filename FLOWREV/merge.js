import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
// Merge a static model's meshes that share a material: same pixels, far fewer draw calls.
export function mergeStatic(root){
 root.updateMatrixWorld(true)
 const inv=root.matrixWorld.clone().invert(),sets=new Map()
 root.traverse(o=>{
  if(!o.isMesh||o.isSkinnedMesh||Array.isArray(o.material)||o.material.transparent||o.matrixWorld.determinant()<0)return
  const g=o.geometry,key=o.material.uuid+Object.keys(g.attributes).sort().map(k=>k+g.attributes[k].itemSize+g.attributes[k].array.constructor.name+g.attributes[k].normalized).join()+!!g.index
  if(Object.values(g.attributes).some(a=>a.isInterleavedBufferAttribute))return
  if(!sets.has(key))sets.set(key,[]);sets.get(key).push(o)
 })
 for(const list of sets.values()){
  if(list.length<2)continue
  // quantised (integer) attributes cannot take a baked transform
  if(!(list[0].geometry.attributes.position.array instanceof Float32Array)||list.some(o=>['normal','tangent'].some(k=>o.geometry.attributes[k]&&!(o.geometry.attributes[k].array instanceof Float32Array))))continue
  const merged=mergeGeometries(list.map(o=>o.geometry.clone().applyMatrix4(inv.clone().multiply(o.matrixWorld))))
  if(!merged)continue
  const mesh=list[0].clone(false);mesh.geometry=merged;mesh.position.set(0,0,0);mesh.quaternion.identity();mesh.scale.set(1,1,1)
  root.add(mesh);for(const o of list)o.removeFromParent()
 }
 return root
}
