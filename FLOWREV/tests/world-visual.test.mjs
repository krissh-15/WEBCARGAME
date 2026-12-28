import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {readFile} from 'node:fs/promises'

// Resolve the same local Three.js build used by the browser import map.
registerHooks({resolve(specifier,context,next){
 if(specifier==='three')return {url:pathToFileURL(resolve('vendor/build/three.module.js')).href,shortCircuit:true}
 return next(specifier,context)
}})
globalThis.matchMedia=()=>({matches:false})
globalThis.document={createElement:()=>({
 width:0,height:0,getContext:()=>new Proxy({}, {get:(_,key)=>()=>{}}),
})}
const T=await import('three')
const {createWorld}=await import('../world.js')
const {foundation}=await import('../foundations.js')
const {ambientTraffic}=await import('../ambient-traffic.js')
const {makeVehicleLOD}=await import('../vehicle-lod.js')
const {loadCar}=await import('../porsche.js')
const fetchOriginal=globalThis.fetch
globalThis.fetch=async url=>String(url).startsWith('file:')?
 {ok:true,arrayBuffer:async()=>{const b=await readFile(new URL(url));return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)}}:
 fetchOriginal(url)
const actual=await loadCar(new T.Scene(),null)
const actualLOD=makeVehicleLOD(actual.root,.17)
globalThis.fetch=fetchOriginal
assert.ok(actualLOD.length&&actualLOD.every(p=>p.geometry.index.count>0))
let sourceTriangles=0
actual.root.traverseVisible(o=>{if(o.isMesh)sourceTriangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3})
const lodTriangles=actualLOD.reduce((sum,p)=>sum+p.geometry.index.count/3,0)
assert.ok(lodTriangles<sourceTriangles,'Traffic LOD should reduce the source triangle count')
const {dressValley}=await import('../valley.js')
const {dressBiomes}=await import('../biomes.js')
const world=createWorld()
world.reserve(3000,3000,20)
assert.equal(world.clear(3022,3000,3),false,'Reservation margin crosses cell boundaries')
assert.equal(world.clear(3040,3000,3),true,'Distant reservation must not block placement')
for(const [x,z,yaw] of [[-1600,120,.7],[-520,300,1.3],[400,180,2.1]]){
 const w=12,d=8,f=foundation(world,x,z,w,d,yaw)
 for(const u of [-.5,0,.5])for(const v of [-.5,0,.5]){
  const y=world.height(x+Math.cos(yaw)*u*w+Math.sin(yaw)*v*d,z-Math.sin(yaw)*u*w+Math.cos(yaw)*v*d)
  assert.ok(f.floor>y&&f.bottom<y,'Foundation must span the sampled terrain')
 }
}
const model=new T.Group(),box=new T.Mesh(new T.BoxGeometry(1.8,.6,4.2,4,2,6),new T.MeshStandardMaterial({color:0x65a8c3}))
box.position.y=.7;model.add(box)
const lod=makeVehicleLOD(model,.17)
assert.ok(lod.length&&lod.every(p=>p.geometry.index.count>0))
const scene=new T.Scene(),traffic=ambientTraffic(scene,world,[lod])
for(let i=0;i<60;i++)traffic.update(1/30,world.spawn)
scene.traverse(o=>{
 if(o.isInstancedMesh){
  assert.ok(o.count>=0&&o.count<=o.instanceMatrix.count)
  assert.ok(o.instanceMatrix.array.every(Number.isFinite),'Instance matrices must be finite')
 }
})
assert.equal(world.paths.length,14)
const scenery=new T.Scene(),tex={wood:new T.Texture(),siding:new T.Texture(),stucco:new T.Texture()}
dressValley(scenery,world,tex)
const biomes=dressBiomes(scenery,world,true)
biomes.setNight(true);biomes.update(new T.Vector3(-1600,20,120))
biomes.setNight(false);biomes.update(new T.Vector3(0,20,0))
let instances=0
scenery.traverse(o=>{
 if(o.isInstancedMesh){
  instances+=o.count
  assert.ok(o.instanceMatrix.array.every(Number.isFinite),'Scenery matrices must be finite')
 }
})
assert.ok(instances>0)
console.log('Foundation, scenery and ambient traffic checks passed')
