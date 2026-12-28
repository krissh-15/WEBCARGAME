import * as T from 'three'

// Build a shared, spatially clustered exterior from the actual garage mesh.
// The original model, paint and textures remain available for the close view.
export function makeVehicleLOD(root,cell=.15){
 root.updateMatrixWorld(true)
 const inverse=root.matrixWorld.clone().invert(),sources=[],maps=new Map()
 root.traverseVisible(o=>{
  if(!o.isMesh||o.isSkinnedMesh||/cabin|steering wheel|exhaust channel/i.test(o.name))return
  const g=o.geometry
  if(!g.attributes.position||!g.attributes.normal)return
  const transform=inverse.clone().multiply(o.matrixWorld)
  const normals=new T.Matrix3().getNormalMatrix(transform)
  const mats=Array.isArray(o.material)?o.material:[o.material]
  const groups=Array.isArray(o.material)&&g.groups.length?g.groups:[{start:0,count:g.index?.count??g.attributes.position.count,materialIndex:0}]
  for(const group of groups){
   const m=mats[group.materialIndex]
   if(!m)continue
   sources.push({g,transform,normals,m,start:group.start,count:group.count})
   if(m.map)maps.set(m.map,(maps.get(m.map)||0)+group.count)
  }
 })
 const retained=new Set([...maps].sort((a,b)=>b[1]-a[1]).slice(0,3).map(([map])=>map))
 const buckets=new Map(),p=new T.Vector3(),n=new T.Vector3(),v=new T.Vector3()
 function bucket(m){
  const kind=m.transparent?'glass':m.emissive&&m.emissive.getHex()>0?'lamp':
   (m.metalness??0)>.65?'metal':(m.roughness??1)<.45?'paint':'trim'
  const map=retained.has(m.map)?m.map:null
  const key=kind+':'+(map?.uuid||'')
  if(!buckets.has(key))buckets.set(key,{kind,map,vertices:new Map(),pos:[],norm:[],uv:[],colors:[],idx:[]})
  return buckets.get(key)
 }
 for(const {g,transform,normals,m,start,count} of sources){
  const b=bucket(m),pos=g.attributes.position,norm=g.attributes.normal,uv=g.attributes.uv,index=g.index
  const cache=new Map(),color=m.color||new T.Color(0xffffff)
  function vertex(i){
   if(cache.has(i))return cache.get(i)
   p.fromBufferAttribute(pos,i).applyMatrix4(transform)
   n.fromBufferAttribute(norm,i).applyNormalMatrix(normals)
   const u=uv?uv.getX(i):0,w=uv?uv.getY(i):0
   const key=[Math.round(p.x/cell),Math.round(p.y/cell),Math.round(p.z/cell),
    Math.round(n.x*1.5),Math.round(n.y*1.5),Math.round(n.z*1.5),
    b.map?Math.round(u*32):0,b.map?Math.round(w*32):0].join(',')
   let j=b.vertices.get(key)
   if(j===undefined){
    j=b.pos.length/3;b.vertices.set(key,j)
    b.pos.push(p.x,p.y,p.z);b.norm.push(n.x,n.y,n.z);b.uv.push(u,w)
    b.colors.push(color.r,color.g,color.b)
   }
   cache.set(i,j);return j
  }
  for(let k=start;k+2<start+count;k+=3){
   const a=vertex(index?index.getX(k):k),c=vertex(index?index.getX(k+1):k+1),d=vertex(index?index.getX(k+2):k+2)
   if(a!==c&&c!==d&&a!==d)b.idx.push(a,c,d)
  }
 }
 const parts=[]
 for(const b of buckets.values()){
  if(!b.idx.length)continue
  const geometry=new T.BufferGeometry()
  for(const [name,values,size] of [['position',b.pos,3],['normal',b.norm,3],['uv',b.uv,2],['color',b.colors,3]])
   geometry.setAttribute(name,new T.Float32BufferAttribute(values,size))
  geometry.setIndex(b.idx);geometry.computeBoundingSphere()
  const material=new T.MeshPhongMaterial({vertexColors:true,map:b.map,side:T.DoubleSide,
   shininess:b.kind==='paint'?38:b.kind==='glass'?45:12,
   specular:b.kind==='paint'?0x68717b:0x252b30,
   emissive:b.kind==='lamp'?0x100c08:0x000000})
  parts.push({geometry,material})
 }
 return parts
}

export function vehicleLODGroup(parts){
 const group=new T.Group()
 for(const {geometry,material} of parts)group.add(new T.Mesh(geometry,material))
 return group
}
