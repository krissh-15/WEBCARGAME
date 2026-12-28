
import * as T from 'three'
const vertex='varying vec3 flowrevSignalPos;\n'
const fragment='uniform float flowrevSignalSide;\nvarying vec3 flowrevSignalPos;\n'
export function wireIndicators(car){
 const bus={value:0,materials:0},seen=new Set()
 car.body.traverse(mesh=>{
  if(!mesh.isMesh)return
  for(const mat of Array.isArray(mesh.material)?mesh.material:[mesh.material]){
   if(!mat?.isMeshStandardMaterial||seen.has(mat))continue
   const role=mesh.userData.role,name=mat.name
   const region=role==='signal'?'full':role==='daylights'?'nissanFront':(role==='ring'||role==='crystal')?'nissanRear':name==='daylight'?'cadillacFront':name==='amber'?'full':name==='flowrev.porsche.front.optics'?'porscheFront':name==='flowrev.porsche.rear.optics'?'porscheRear':null
   if(!region)continue
   const limits={
    full:'step(.12,abs(p.x))',
    nissanFront:'smoothstep(.44,.58,abs(p.x))*smoothstep(.56,.67,p.y)*step(p.z,-1.65)',
    nissanRear:'smoothstep(.59,.655,abs(p.x))*(1.-smoothstep(.832,.872,p.y))*step(2.03,p.z)',
    cadillacFront:'smoothstep(.46,.58,abs(p.x))*smoothstep(.62,.75,p.y)*step(p.z,-2.05)',
    porscheFront:'smoothstep(.52,.61,abs(p.x))*(1.-smoothstep(.738,.759,p.y))*step(p.z,-1.64)',
    porscheRear:'smoothstep(.51,.63,abs(p.x))*step(1.83,p.z)'
   }
   seen.add(mat);bus.materials++
   const prev=mat.onBeforeCompile,key=mat.customProgramCacheKey()
   mat.customProgramCacheKey=()=>key+'|flowrev-signal-v1:'+region
   mat.onBeforeCompile=function(shader,renderer){
    prev.call(this,shader,renderer);shader.uniforms.flowrevSignalSide=bus
    shader.vertexShader=vertex+shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nflowrevSignalPos=transformed;')
    shader.fragmentShader=fragment+shader.fragmentShader.replace('#include <opaque_fragment>',[
     'if(abs(flowrevSignalSide)>.5){',
     ' vec3 p=flowrevSignalPos;',
     ' float activeSide=step(.02,p.x*flowrevSignalSide);',
     ' float lensMask=activeSide*'+limits[region]+';',
     ' outgoingLight=mix(outgoingLight,vec3(3.4,.92,.035),.94*lensMask);',
     ' diffuseColor.a=max(diffuseColor.a,lensMask*.87);',
     '}',
     '#include <opaque_fragment>'
    ].join('\n'))
   }
   mat.needsUpdate=true
  }
 })
 return bus
}
export function indicatorPulse(direction,elapsed){
 return direction&&T.MathUtils.euclideanModulo(elapsed,.72)<.40?direction:0
}
