import * as T from 'three'
const reduced=new WeakSet()
export function limitMobileTexture(t,max=1024){
 if(!t||reduced.has(t)||!t.image||t.isCompressedTexture||t.isCubeTexture||t.isDataTexture)return
 const image=t.image,w=image.width,h=image.height
 if(!w||!h)return
 reduced.add(t)
 if(Math.max(w,h)>max){
  const scale=max/Math.max(w,h),c=document.createElement('canvas')
  c.width=Math.max(1,Math.round(w*scale));c.height=Math.max(1,Math.round(h*scale))
  c.getContext('2d').drawImage(image,0,0,c.width,c.height);t.image=c
 }
 t.anisotropy=1;t.needsUpdate=true
}

// Keep source maps and paint colours while removing costly clearcoat and
// dynamic reflection shaders on phones. Merge repeated material groups.
export function prepareMobileVehicle(root){
 const materials=new WeakMap()
 function light(m){
  if(!m||!m.isMeshStandardMaterial)return m
  if(materials.has(m))return materials.get(m)
  for(const t of [m.map,m.normalMap,m.alphaMap])limitMobileTexture(t)
  const shiny=m.metalness>.3
  const n=new T.MeshPhongMaterial({
   color:m.color.clone(),map:m.map,normalMap:m.normalMap,
   normalScale:m.normalScale?.clone(),alphaMap:m.alphaMap,alphaTest:m.alphaTest,
   transparent:m.transparent,opacity:m.opacity,depthWrite:m.depthWrite,
   side:m.side,emissive:m.emissive.clone(),emissiveIntensity:m.emissiveIntensity,
   shininess:shiny?38:12,specular:shiny?0x68727b:0x252a30
  })
  materials.set(m,n);return n
 }
 root.traverse(o=>{
  if(!o.isMesh)return
  if(!Array.isArray(o.material)){o.material=light(o.material);return}
  const unique=[],remap=o.material.map(m=>{
   const n=light(m);let i=unique.indexOf(n)
   if(i<0){i=unique.length;unique.push(n)}return i
  })
  const g=o.geometry
  if(!g.index&&g.groups.length&&unique.length<o.material.length){
   const copy=g.clone();for(const group of copy.groups)group.materialIndex=remap[group.materialIndex]
   o.geometry=copy
  }
  if(g.index&&g.groups.length&&unique.length<o.material.length){
   const buckets=unique.map(()=>[])
   for(const group of g.groups){
    const bucket=buckets[remap[group.materialIndex]]
    if(!bucket)continue
    for(let i=group.start;i<group.start+group.count;i++)bucket.push(g.index.getX(i))
   }
   const copy=g.clone(),indices=[];copy.clearGroups()
   buckets.forEach((b,i)=>{if(b.length){copy.addGroup(indices.length,b.length,i);for(const v of b)indices.push(v)}})
   copy.setIndex(indices);o.geometry=copy
  }
  o.material=unique
 })
}
