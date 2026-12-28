import * as T from 'three'
import {rng} from './world.js'

// A single pool of wind-drifted smoke for all the paired mountain trail flares.
export function makeFlares(scene,world){
 const rand=rng(5564),count=22
 const positions=[],colors=[],scale=[]
 const casing=new T.InstancedMesh(new T.CylinderGeometry(.074,.095,.32,8),new T.MeshLambertMaterial({color:0x453c37}),8)
 const coal=new T.InstancedMesh(new T.SphereGeometry(.082,9,6),new T.MeshBasicMaterial({color:new T.Color(4,.23,.015)}),8)
 const matrix=new T.Matrix4()
 let k=0
 for(const s of [240,495,705,914]){
  const p=world.at(3,s)
  for(let side of [-1,1]){
   const x=p.x-side*p.dz*(p.width+.46),z=p.z+side*p.dx*(p.width+.46),y=world.height(x,z)
   casing.setMatrixAt(k,matrix.makeTranslation(x,y+.16,z))
   coal.setMatrixAt(k++,matrix.makeTranslation(x,y+.35,z))
   for(let i=0;i<count;i++){
    positions.push(x,y+.37,z)
    colors.push((i+rand())/count,rand(),rand());scale.push(.68+.32*rand())
   }
  }
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
 g.setAttribute('phase',new T.Float32BufferAttribute(colors,3))
 g.setAttribute('strength',new T.Float32BufferAttribute(scale,1))
 const mat=new T.ShaderMaterial({
  transparent:true,depthWrite:false,uniforms:{t:{value:0},scale:{value:380}},
  vertexShader:`uniform float t,scale;attribute vec3 phase;attribute float strength;
  varying float s,alpha,rot;
  void main(){
   s=fract(phase.x+t*.33);
   float f=t*.91+phase.z*6.28;
   vec3 pos=position+vec3((2.1+sin(f)*.64+phase.z-.5)*s*s,s*6.35,s*(phase.y-.5+cos(f)*.39));
   vec4 v=modelViewMatrix*vec4(pos,1.);
   gl_Position=projectionMatrix*v;
   gl_PointSize=min(402.,scale*(.24+4.1*s)*strength/max(.16,-v.z));
   alpha=(1.-smoothstep(147.,260.,-v.z))*(1.-smoothstep(.44,1.,s))*.74;
   rot=phase.z*6.28+t*(phase.y-.5);
  }`,
  fragmentShader:`varying float s,alpha,rot;
  float h(vec2 p){vec3 v=fract(vec3(p.xyx)*.1031);v+=dot(v,v.yzx+33.33);return fract((v.x+v.y)*v.z);}
  float n(vec2 p){vec2 c=floor(p),a=smoothstep(0.,1.,fract(p));return mix(mix(h(c),h(c+vec2(1.,0.)),a.x),mix(h(c+vec2(0.,1.)),h(c+1.),a.x),a.y);}
  void main(){
   vec2 p=gl_PointCoord-.5;
   if(dot(p,p)>.25||alpha<.001) discard;
   p=mat2(cos(rot),-sin(rot),sin(rot),cos(rot))*p;
   float a=.6*n(p*4.+3.7)+.25*n(p*11.)+.15*n(p*27.);
   float plume=1.-smoothstep(.05,.49,length(p)+.32*(a-.48));
   vec3 shade=mix(vec3(.87,.044,.021),vec3(.28,.009,.006),a)+.1*s;
   gl_FragColor=vec4(shade,plume*alpha);
  }`})
 const clouds=new T.Points(g,mat)
 clouds.renderOrder=2
 scene.add(casing,coal,clouds)
 return {update(t,camera,height,enabled){casing.visible=coal.visible=clouds.visible=enabled;mat.uniforms.t.value=t;mat.uniforms.scale.value=height/(2*Math.tan(camera.fov*Math.PI/360))}}
}

