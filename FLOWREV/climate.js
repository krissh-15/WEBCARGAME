import * as T from 'three'
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js'
import {clamp,rng} from './world.js'
export const climates=[
 {name:'Haze',hint:'Soft light and wet ground',density:.00071,hue:0xa7ada6,ambient:1.33,sun:1.44,dome:.80,wet:.63,rain:0,exposure:1.025,forest:1,map:0,env:.36,light:0xffeedb,skyTone:0xcdd4c9,angle:-.74,elevation:61,shafts:.51},
 {name:'Night',hint:'Cool moonlight and illuminated windows',night:true,density:.00085,hue:0x202c46,ambient:.42,sun:.38,dome:.12,wet:.5,rain:0,exposure:1.12,forest:.7,map:0,env:.12,light:0xa5c4ff,skyTone:0x253453,angle:-.74,elevation:61,shafts:0},
]
export async function makeClimate(renderer,scene,camera,mobile=false){
 const loader=new HDRLoader()
 const skies=await Promise.all(['kloofendal_overcast_puresky'].map(async file=>{
  const t=await loader.loadAsync('./assets/env/'+file+'.hdr')
  if(mobile&&t.image?.data&&t.image.width>512){
   const src=t.image,w=512,h=Math.max(1,Math.round(src.height*w/src.width))
   const data=new src.data.constructor(w*h*4)
   for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const from=(Math.floor(y*src.height/h)*src.width+Math.floor(x*src.width/w))*4,to=(y*w+x)*4
    for(let c=0;c<4;c++)data[to+c]=src.data[from+c]
   }
   t.image={data,width:w,height:h};t.needsUpdate=true
  }
  t.mapping=T.EquirectangularReflectionMapping
  return t
 }))
 const hdr=skies[0]
 scene.environment=hdr
 scene.environmentIntensity=.49
 scene.fog=new T.FogExp2(0x8296a7,.00154)
 const dome=new T.Mesh(new T.SphereGeometry(1830,48,24),new T.ShaderMaterial({
  side:T.BackSide,depthWrite:false,depthTest:true,
  uniforms:{sky:{value:hdr},haze:{value:scene.fog.color},power:{value:.75},skyTone:{value:new T.Color(0xffffff)},forestLook:{value:0},sunAim:{value:new T.Vector3()},sunDisk:{value:0}},
  vertexShader:`varying vec3 dir;
  void main(){dir=normalize(position);vec4 p=projectionMatrix*(modelViewMatrix*vec4(position,1.)); gl_Position=p.xyww;}`,
  fragmentShader:`uniform sampler2D sky;uniform vec3 haze; uniform float power,forestLook;uniform vec3 skyTone,sunAim;uniform float sunDisk;varying vec3 dir;
  float cloudHash(vec2 q){vec3 a=fract(vec3(q.xyx)*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
  float cloudNoise(vec2 v){
   vec2 p=floor(v),f=fract(v);f=f*f*(3.-2.*f);
   return mix(mix(cloudHash(p),cloudHash(p+vec2(1,0)),f.x),mix(cloudHash(p+vec2(0,1)),cloudHash(p+vec2(1,1)),f.x),f.y);
  }
  void main(){
   vec3 d=normalize(dir);
   vec2 uv=vec2(atan(d.z,d.x)*.15915494+.54,asin(max(.022,d.y))*.31830988+.5);
   vec3 light=texture2D(sky,vec2(fract(uv.x),uv.y)).rgb;
   vec3 cloud=light*power*vec3(.83,.92,1.04);
   // Graveline's layered overcast palette blended into the FLOWREV HDR dome.
   ${mobile?`
   cloud=mix(cloud,skyTone*(.66+.27*power),.30*forestLook);
   `:`
   vec2 q=d.xz/(max(.0,d.y)+.17);
   float cover=.64*cloudNoise(q*3.)+.23*cloudNoise(q*6.1)+.13*cloudNoise(q*13.);
   vec3 soft=mix(vec3(.79,.89,.93),vec3(.40,.55,.68),smoothstep(.04,.88,d.y));
   soft=mix(soft,vec3(.98,.94,.85),smoothstep(.24,.88,cover)*.58);
   cloud=mix(cloud,soft*skyTone*(.47+.46*power),.44+.26*forestLook);
   `}
   float align=clamp(dot(d,sunAim),0.,1.);
   cloud+=vec3(1.,.83,.62)*sunDisk*(2.9*smoothstep(.99980,.999966,align)+.16*pow(align,128.));
   gl_FragColor=vec4(mix(haze*.93,cloud,smoothstep(-.026,.20,d.y)),1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
  }`
 }))
 dome.frustumCulled=false
 dome.layers.enable(1);dome.renderOrder=20
 const hemi=new T.HemisphereLight(0xe4efff,0x988678,1.65),sun=new T.DirectionalLight(0xffedd4,2.3)
 hemi.layers.enable(1);sun.layers.enable(1)
 sun.castShadow=true;sun.shadow.mapSize.setScalar(2048)
 sun.shadow.normalBias=.039;sun.shadow.bias=-.00024;sun.shadow.radius=2.4;sun.shadow.intensity=.74
 const sc=sun.shadow.camera
 Object.assign(sc,{left:-40,right:40,top:40,bottom:-40,near:5,far:175});sc.updateProjectionMatrix()
 scene.add(dome,hemi,sun,sun.target)
 const rt=new T.WebGLCubeRenderTarget(mobile?32:128,{type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipMapLinearFilter})
 const staging=rt.clone()
 const reflection={published:{value:rt.texture},previous:{value:rt.texture},blend:{value:1}}
 let front=rt,back=staging,probeCount=0,probeTime=0,faceCursor=-1
 const probe=new T.CubeCamera(.6,237,rt)
 probe.layers.set(1)
 scene.add(probe)
 const px=new T.Vector3(1e5,0,0),center=new T.Vector3(),sunDirection=new T.Vector3(),sunAxis=new T.Vector3(),sunRight=new T.Vector3(),sunUp=new T.Vector3(),worldUp=new T.Vector3(0,1,0)
 let index=-1,weather=climates[0]
 function set(i){
  const old=index
  index=((i%climates.length)+climates.length)%climates.length
  weather=climates[index];scene.fog.color.setHex(weather.hue)
  scene.environment=skies[weather.map];scene.environmentIntensity=weather.env
  sun.castShadow=!weather.night
  sun.color.setHex(weather.light)
  sun.shadow.intensity=.70+.13*weather.forest
  dome.material.uniforms.sky.value=scene.environment
  dome.material.uniforms.skyTone.value.setHex(weather.skyTone)
  dome.material.uniforms.forestLook.value=weather.forest
  hemi.color.setHex(index===7?0x96c2ff:index===4?0xe8dbf9:0xe5f0ff)
  hemi.groundColor.setHex(index===7?0x8194bc:0xa19681)
  hemi.intensity=weather.ambient;sun.intensity=weather.sun
  dome.material.uniforms.power.value=weather.dome
  scene.fog.density=weather.density
  if(old!==index)px.x=1e5
 }
 set(0)
 function update(pos,forest,quality,force=false,dt=0){
  dome.position.copy(camera.position)
  // Keep the shadow grid in light-space and follow only the player, not the viewing direction.
  sunAxis.set(Math.sin(weather.angle)*54,weather.elevation??54,Math.cos(weather.angle)*54)
  sunDirection.copy(sunAxis).normalize()
  dome.material.uniforms.sunAim.value.copy(sunDirection);dome.material.uniforms.sunDisk.value=weather.shafts??0
  forest.setLight(sunDirection,sun.color,sun.intensity)
  sunRight.crossVectors(worldUp,sunAxis).normalize()
  sunUp.crossVectors(sunAxis,sunRight).normalize()
  center.set(pos.x,Math.round(pos.y*4)*.25,pos.z)
  const unit=(sc.right-sc.left)/sun.shadow.mapSize.x
  const sx=center.dot(sunRight),sy=center.dot(sunUp)
  center.addScaledVector(sunRight,Math.round(sx/unit)*unit-sx).addScaledVector(sunUp,Math.round(sy/unit)*unit-sy)
  if(center.distanceToSquared(sun.target.position)>unit*unit*.24||force){
   sun.target.position.copy(center);sun.position.copy(sunAxis).add(center)
  }
  // Keep the last published environment map on economy settings.
  if(quality<0&&probeCount>0){faceCursor=-1;return}
  const dist=px.distanceToSquared(pos),jump=dist>44**2
  probeTime+=Math.min(.15,Math.max(0,dt))
  const phase=T.MathUtils.smoothstep(probeTime,0,quality?.38:.55)
  reflection.blend.value=phase
  // Road reflections can be disabled; the paint still receives current, smoothly blended reflections.
  if(!jump&&faceCursor<0&&(phase<1||dist<(quality>1?9:quality?25:100)))return
  const before=renderer.shadowMap.autoUpdate,priorTarget=renderer.getRenderTarget(),priorFace=renderer.getActiveCubeFace(),priorMip=renderer.getActiveMipmapLevel()
  renderer.shadowMap.autoUpdate=false
  forest.setProbe(true,quality>1)
  if(jump||faceCursor<0){
   px.copy(pos);probe.position.copy(pos);probe.position.y+=1.25;probe.renderTarget=back
   probe.updateMatrixWorld(true);faceCursor=0
  }
  dome.position.copy(probe.position)
  try{
   if(jump){back.texture.generateMipmaps=true;probe.update(renderer,scene);faceCursor=6}
   else {
    // Keep the currently displayed map untouched: render two faces per frame to staging.
    const end=Math.min(6,faceCursor+1)
    for(;faceCursor<end;faceCursor++){
     back.texture.generateMipmaps=faceCursor===5
     renderer.setRenderTarget(back,faceCursor);renderer.render(scene,probe.children[faceCursor])
    }
   }
  }finally{
   renderer.setRenderTarget(priorTarget,priorFace,priorMip)
   dome.position.copy(camera.position);forest.setProbe(false);renderer.shadowMap.autoUpdate=before
  }
  if(faceCursor<6)return
  reflection.previous.value=jump?back.texture:front.texture;reflection.published.value=back.texture
  reflection.blend.value=jump?1:0;probeTime=jump?1:0;probeCount++;faceCursor=-1
  const swap=front;front=back;back=swap
 }
 return {set,get index(){return index},get weather(){return weather},update,probe,envMap:rt.texture,reflection,sun,get probeCount(){return probeCount}}
}
const shader=`
uniform sampler2D viewImage,sceneDepth,volumeImage;
uniform vec4 lampHaloL,lampHaloR;
uniform float lampHaloPower;
uniform vec4 dustLens,carGuard;
uniform vec3 dustUp,dustColor;
uniform float dustAmount,volumeAmount,nitroAmount;
uniform float exposure,pace,rain,inside,seconds,swipe,forestLook,edgeQuality;
uniform vec2 resolution;
varying vec2 uv0;
float hash(vec2 p){vec3 m=fract(vec3(p.xyx)*.1031);m+=dot(m,m.yzx+33.33);return fract((m.x+m.y)*m.z);}
float luma(vec3 x){return dot(x,vec3(.242,.66,.098));}
float lampHalo(vec4 lamp,vec2 uv,vec2 ratio){
 if(lamp.w<=0.)return 0.;
 vec2 p=(uv-lamp.xy)*ratio/lamp.w;
 float d2=dot(p,p);if(d2>10.0)return 0.;
 float z=texture2D(sceneDepth,lamp.xy).r;
 float d=dustLens.z*dustLens.w/max(.001,dustLens.w-z*(dustLens.w-dustLens.z));
 float seen=smoothstep(-.26,.055,d-lamp.z);
 return seen*(.73*exp(-d2*1.42)+.27*exp(-d2*.38))*(1.-smoothstep(7.5,10.,d2));
}
float edgeLuma(vec3 rgb){return sqrt(clamp(luma(rgb),0.,1.));}
float edgeTap(vec2 uv){return edgeLuma(textureLod(viewImage,uv,0.).rgb);}
vec3 resolveEdge(vec2 uv,vec2 texel){
  vec3 c=texture2D(viewImage,uv).rgb;
  vec2 x=vec2(texel.x,0.),y=vec2(0.,texel.y);
  float n=edgeTap(uv+y),s=edgeTap(uv-y),e=edgeTap(uv+x),w=edgeTap(uv-x),l=edgeLuma(c);
  float high=max(l,max(max(n,s),max(e,w)));
  float low=min(l,min(min(n,s),min(e,w)));
  float span=high-low;
  if(span<max(.029,high*.126))return c;
  float ne=edgeTap(uv+y+x),nw=edgeTap(uv+y-x),se=edgeTap(uv-y+x),sw=edgeTap(uv-y-x);
  float h=abs(nw+sw-2.*w)+2.*abs(n+s-2.*l)+abs(ne+se-2.*e);
  float v=abs(nw+ne-2.*n)+2.*abs(w+e-2.*l)+abs(sw+se-2.*s);
  bool horizontal=h>=v;
  float plus=horizontal?n:e,minus=horizontal?s:w;
  bool positive=abs(plus-l)>=abs(minus-l);
  float other=positive?plus:minus;
  vec2 normal=(horizontal?y:x)*(positive?1.:-1.);
  vec2 tangent=horizontal?x:y;
  vec2 mid=uv+.5*normal;
  float threshold=max(.007,.24*abs(other-l)),mean=.5*(other+l);
  // Locate the ends of a staircase on either side, stopping early at corners.
  float a=1.,b=1.;
  float la=edgeTap(mid-tangent)-mean,lb=edgeTap(mid+tangent)-mean;
  for(int i=0;i<3;i++){
    if(min(abs(la),abs(lb))>=threshold)break;
    float stride=i==0?1.5:i==1?2.:3.5;
    if(abs(la)<threshold){a+=stride;la=edgeTap(mid-a*tangent)-mean;}
    if(abs(lb)<threshold){b+=stride;lb=edgeTap(mid+b*tangent)-mean;}
  }
  if(abs(la)<threshold)a+=4.;
  if(abs(lb)<threshold)b+=4.;
  float nearEnd=a<=b?la:lb;
  float shift=(nearEnd*(l-mean)<0.)?.5-min(a,b)/(a+b):0.;
  float average=(2.*(n+s+e+w)+nw+ne+sw+se)/12.;
  float thin=smoothstep(0.,1.,abs(average-l)/span);
  shift=max(shift,.44*thin*thin);
  return mix(c,textureLod(viewImage,uv+normal*shift,0.).rgb, .82);
}
vec3 bead(vec2 uv,vec2 scale,float time){
 vec2 q=uv*scale;
 vec2 tile=floor(q);
 float h=hash(tile),k=hash(tile.yx+83.);
 vec2 p=fract(q)-.2-.6*vec2(h,k);
 p.y*=.86;
 float pulse=fract(.24*time+h*6.);
 float r=(.023+.124*h)*smoothstep(0.,.06,pulse)*(1.-smoothstep(.55,1.,pulse));
 float seal=1.-smoothstep(r*.64,r+.004,length(p));
 return seal*vec3(p,1.);
}
void main(){
 vec2 uv=uv0,p=uv-.5;
 vec2 ratio=vec2(resolution.x/resolution.y,1.);
 vec2 texel=1./resolution;
 vec3 drops=vec3(0.);
 float blade=0.;
 if(rain>.001){
  float space=texture2D(sceneDepth,uv).x;
  float glass=inside>.5?smoothstep(.37,.52,uv.y)*smoothstep(.973,.981,space):.26;
  float phase=fract(seconds*.97);
  vec2 origin=vec2(.767,.385);
  vec2 rad=(uv-origin)*ratio;
  float theta=atan(rad.y,-rad.x);
  float radius=length(rad);
  float motion=.04+1.83*(.5-.5*cos(phase*6.2831853));
  float cleared=0.;
  if(swipe>.5&&inside>.5){
   cleared=step(theta,motion)*step(0.,theta)*smoothstep(.07,.11,radius)*(1.-smoothstep(.77,.79,radius));
   float line=abs(sin(theta-motion))*radius;
   blade=(1.-smoothstep(.006,.010,line))*step(0.,cos(theta-motion))*step(radius,.74)*glass;
  }
  vec2 v=uv*ratio;
  drops=bead(v,vec2(20.,18.),seconds)+bead(v,vec2(36.,29.),seconds*.77)+bead(v,vec2(57.,48.),seconds*1.27);
  drops*=glass*(1.-cleared)*rain;
  uv+=drops.xy*.18;
 }
 vec3 c=edgeQuality>.5?resolveEdge(uv,texel):texture2D(viewImage,uv).rgb;
 vec2 guard=(uv-carGuard.xy)/max(carGuard.zw,vec2(.0001));
 float keepCar=carGuard.z>.0001?smoothstep(.95,1.24,max(abs(guard.x),abs(guard.y))):1.;
 float blur=pace*keepCar*smoothstep(.27,.63,length((uv-vec2(.5,.39))*vec2(1.16,.94)))*(1.-inside*(1.-smoothstep(.36,.54,uv.y)));
 if(blur>.01){
  vec3 velocity=c;
  vec2 v=(uv-vec2(.5,.43))*blur*(.0075+.0023*forestLook+.0033*nitroAmount);
  for(int i=1;i<=6;i++)velocity+=texture2D(viewImage,uv-v*float(i)).rgb;
  c=mix(c,velocity/7.,min(.92,blur*1.63));
 }
 // Meridian-style low airborne scattering, analytically integrated in the main pass.
 if(dustAmount>.001){
  float z=texture2D(sceneDepth,uv).r;
  if(z<.99998){
   vec3 ray=normalize(vec3((uv*2.-1.)*dustLens.xy,-1.));
   float d=dustLens.z*dustLens.w/max(.001,dustLens.w-z*(dustLens.w-dustLens.z));
   float rise=max(0.,dot(ray,dustUp))*d;
   float veil=dustAmount*smoothstep(13.,132.,d)*(1.-.43*smoothstep(3.,32.,rise));
   c=mix(c,dustColor,veil);
  }
 }
 if(volumeAmount>.001){vec4 air=texture2D(volumeImage,uv);c=c*(1.-air.a)+air.rgb;}
 if(lampHaloPower>.001){
  float halo=lampHalo(lampHaloL,uv,ratio)+lampHalo(lampHaloR,uv,ratio);
  c+=vec3(.72,.84,1.)*halo*lampHaloPower;
 }
 c+=drops.z*(.036+drops.y*.74);
 vec2 rush=(uv-vec2(.5,.43))*ratio;
 float radiusRush=length(rush);
 float edgeRush=smoothstep(.27,.72,radiusRush)*keepCar;
 c+=vec3(.016,.037,.065)*nitroAmount*edgeRush;
 if(nitroAmount>.005){
  float angleRush=atan(rush.y,rush.x+.00001);
  float cellRush=(angleRush+3.14159)*31.;
  float seedRush=hash(vec2(floor(cellRush),17.));
  float thinRush=1.-smoothstep(.015,.085,abs(fract(cellRush)-.5));
  float travelRush=fract(radiusRush*2.7-seconds*(1.15+seedRush*.8)+seedRush*9.);
  float streakRush=thinRush*smoothstep(.72,.97,seedRush)*smoothstep(.05,.25,travelRush)*(1.-smoothstep(.48,.86,travelRush));
  c+=vec3(.20,.39,.72)*streakRush*edgeRush*nitroAmount;
 }
 c*=1.-.98*blade;
 c*=exposure*(1.02-.48*dot(p,p));
 // Slipstream soft highlight shoulder, kept in FLOWREV's linear/ACES pipeline.
 vec3 excess=max(vec3(0.),c-vec3(.72));
 c=min(c,vec3(.72))+excess/(1.+.40*excess);
 c=mix(vec3(max(0.,luma(c))),c,.88-.15*forestLook);
 c*=mix(vec3(.966,1.,1.033),vec3(1.031,1.,.927),forestLook);
 gl_FragColor=vec4(max(vec3(.0),c),1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 gl_FragColor.rgb=gl_FragColor.rgb*vec3(.979,.982,.98)+mix(vec3(.008,.013,.020),vec3(.005,.005,.003),forestLook);
 vec3 mid=clamp(gl_FragColor.rgb,0.,1.);
 gl_FragColor.rgb+=.086*mid*(1.-mid);
}`
export function makeFilm(renderer,scene,camera){
 const gl=renderer.getContext()
 let supported=0
 try{supported=Array.from(gl.getInternalformatParameter(gl.RENDERBUFFER,gl.RGBA16F,gl.SAMPLES)||[]).find(n=>n>0&&n<=4)||0}catch{}
 const target=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,samples:0,depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType)})
 const post=new T.Scene(),screen=new T.OrthographicCamera(-1,1,1,-1,0,1)
 const airScene=new T.Scene(),airTarget=new T.WebGLRenderTarget(2,2,{type:T.HalfFloatType,depthBuffer:false})
 const airU={depthMap:{value:target.depthTexture},lightMap:{value:null},shadowMatrix:{value:new T.Matrix4()},
  eyeWorld:{value:camera.matrixWorld},clip:{value:new T.Vector4()},sunVector:{value:new T.Vector3()},
  airTint:{value:new T.Color()},sunTint:{value:new T.Color()},density:{value:0},shaftPower:{value:0},steps:{value:12},groundLevel:{value:0},headOrigin:{value:new T.Vector3()},headDirection:{value:new T.Vector3()},headPower:{value:0}}
 const airPlane=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
  depthWrite:false,depthTest:false,uniforms:airU,
  vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
  fragmentShader:`
   #include <packing>
   varying vec2 v;
   uniform sampler2D depthMap,lightMap;
   uniform mat4 shadowMatrix,eyeWorld;
   uniform vec4 clip;
   uniform vec3 sunVector,airTint,sunTint;
   uniform float density,shaftPower,steps,groundLevel,headPower;
   uniform vec3 headOrigin,headDirection;
   float lightAt(vec3 p){
    float inside=smoothstep(.0,.080,min(min(p.x,1.-p.x),min(p.y,1.-p.y)));
    float d=unpackRGBAToDepth(texture2D(lightMap,p.xy));
    return mix(.66,smoothstep(-.0013,.0011,d-p.z+.00040),inside);
   }
   void main(){
    vec3 slope=vec3((v*2.-1.)*clip.xy,-1.);
    vec3 ray=normalize(mat3(eyeWorld)*slope);
    float z=texture2D(depthMap,v).r;
    float distance=clip.z*clip.w*length(slope)/max(.001,clip.w-z*(clip.w-clip.z));
    float stride=max(0.,min(distance,128.)-2.)/steps;
    vec3 p=eyeWorld[3].xyz+ray*(2.+stride*.5);
    vec3 delta=ray*stride,ld=mat3(shadowMatrix)*delta;
    vec3 lp=(shadowMatrix*vec4(p,1.)).xyz;
    float sum=0.,lit=0.,shaft=0.,beam=0.;
    for(int n=0;n<16;n++){
     if(float(n)>=steps)break;
     float weight=1./(1.+max(0.,p.y-groundLevel-1.)*.055);
     float litSample=lightAt(lp);
     sum+=weight;lit+=weight*litSample;
     shaft+=weight*smoothstep(.58,.99,litSample)*smoothstep(.08,.22,min(min(lp.x,1.-lp.x),min(lp.y,1.-lp.y)));
     if(headPower>.01){
      vec3 offset=p-headOrigin;
      float axial=dot(offset,headDirection);
      float radius=length(offset-headDirection*axial);
      float spread=.82+.21*max(0.,axial);
      float cone=(1.-smoothstep(spread*.48,spread,radius))*smoothstep(.12,2.,axial)*(1.-smoothstep(21.,46.,axial));
      beam+=cone*weight;
     }
     p+=delta;lp+=ld;
    }
    float forward=clamp(dot(ray,sunVector),0.,1.);
    float phase=.20+.53*pow(forward,5.)+1.8*pow(forward,36.);
    float alpha=min(.223,1.-exp(-density*stride*sum));
    vec3 illumination=airTint*.65+sunTint*phase*lit/max(.001,sum)+vec3(.72,.85,1.0)*(beam*headPower*2.1/max(.001,sum));
    float scatterPhase=.28+.62*pow(forward,3.)+.68*pow(forward,18.);
    vec3 streak=sunTint*shaftPower*scatterPhase*(shaft/max(.001,sum))*alpha;
    gl_FragColor=vec4(illumination*alpha+streak,alpha);
   }`
 }))
 airPlane.frustumCulled=false;airScene.add(airPlane)
 let volumeSun=null,headRig=null,lastVolumeDivisor=0
 const u={sceneDepth:{value:target.depthTexture},resolution:{value:new T.Vector2()},viewImage:{value:target.texture},pace:{value:0},seconds:{value:0},rain:{value:0},inside:{value:0},exposure:{value:1},swipe:{value:0},forestLook:{value:0},edgeQuality:{value:1},dustLens:{value:new T.Vector4()},dustUp:{value:new T.Vector3()},dustColor:{value:new T.Color()},dustAmount:{value:0},lampHaloL:{value:new T.Vector4()},lampHaloR:{value:new T.Vector4()},lampHaloPower:{value:0},volumeImage:{value:airTarget.texture},volumeAmount:{value:0},nitroAmount:{value:0},carGuard:{value:new T.Vector4()}}
 const quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({uniforms:u,
  vertexShader:`varying vec2 uv0;void main(){uv0=uv;gl_Position=vec4(position.xy,0.,1.);}`,
  fragmentShader:shader,depthWrite:false,depthTest:false}))
 post.add(quad)
 const count=1880,geo=new T.BufferGeometry(),pos=new Float32Array(count*6),rand=rng(33)
 for(let i=0;i<pos.length;i+=6){pos[i]=rand()*38-19;pos[i+1]=rand()*19-5;pos[i+2]=rand()*38-19}
 const attr=new T.BufferAttribute(pos,3);attr.setUsage(T.DynamicDrawUsage);geo.setAttribute('position',attr)
 const rain=new T.LineSegments(geo,new T.LineBasicMaterial({color:0xb0c1cb,transparent:true,opacity:.13,depthWrite:false}))
 rain.frustumCulled=false;scene.add(rain)
 function size(w,h,aa=false){
  const samples=aa?supported:0
  renderer.setSize(w,h,false)
  if(target.samples!==samples){target.samples=samples;target.dispose()}
  target.setSize(w,h);u.resolution.value.set(w,h)
 }
 function draw(dt,time,drive,weather,inside,quality=1,blur=true,glow=1,airMode=1){u.edgeQuality.value=quality;
  const boost=clamp(drive.nitroPower||0),speed=Math.abs(drive.speed),speedGate=T.MathUtils.smoothstep(speed,6,17),pace=clamp(speed*.019)*.82*speedGate+boost*.68
  u.nitroAmount.value=boost
  u.forestLook.value=weather.forest??0;u.pace.value=blur?pace*.38:0;u.rain.value=weather.rain*(inside?1:.73);u.swipe.value=+(weather.rain>.6)
  u.seconds.value=time;u.inside.value=+inside;u.exposure.value=weather.exposure*(inside?1.08:1)
  const proj=camera.projectionMatrix.elements,eye=camera.matrixWorld.elements
  u.dustLens.value.set(1/proj[0],1/proj[5],camera.near,camera.far);u.dustUp.value.set(eye[1],eye[5],eye[9])
  const dust=weather.dust??(weather.rain>.5?.024:weather.sun>3?.082:.062)
  u.dustAmount.value=dust*(inside?.78:1)
  u.dustColor.value.setHex(weather.sun<.55?0x778aa5:weather.light===0xffb264?0xcbb29a:0xadb2a5)
  setLensHalos(glow,inside)
  rain.visible=weather.rain>.2
  if(rain.visible){
   rain.position.copy(camera.position)
   for(let i=0;i<pos.length;i+=6){
    const x=pos[i]=(pos[i]+(1.1-drive.vx)*dt+57)%38-19
    const y=pos[i+1]=(pos[i+1]+24-14*dt)%19-5
    const z=pos[i+2]=(pos[i+2]-drive.vz*dt+57)%38-19
    pos[i+3]=x+.017-drive.vx*.008;pos[i+4]=y-.16;pos[i+5]=z-drive.vz*.008
   }
   attr.needsUpdate=true
  }
  renderer.setRenderTarget(target);renderer.render(scene,camera)
  const {calls,triangles}=renderer.info.render
  const strength=weather.volume??(weather.density>.0018?.00145:weather.forest>.8?.00081:weather.sun>3?.00112:(weather.shafts??0)>.2?.00087:.00044)
  const volumeOn=airMode>0&&renderer.shadowMap.enabled&&volumeSun?.shadow.map&&strength>0
  u.volumeAmount.value=volumeOn?1:0
  if(volumeOn){
   const divisor=airMode===2?5:7
   if(lastVolumeDivisor!==divisor||airTarget.width!==Math.ceil(target.width/divisor)||airTarget.height!==Math.ceil(target.height/divisor)){
    lastVolumeDivisor=divisor;airTarget.setSize(Math.ceil(target.width/divisor),Math.ceil(target.height/divisor))
   }
   airU.lightMap.value=volumeSun.shadow.map.texture;airU.shadowMatrix.value=volumeSun.shadow.matrix
   airU.clip.value.copy(u.dustLens.value)
   airU.sunVector.value.subVectors(volumeSun.position,volumeSun.target.position).normalize()
   airU.airTint.value.copy(u.dustColor.value);airU.sunTint.value.copy(volumeSun.color).multiplyScalar(Math.min(1.35,volumeSun.intensity*.51))
   airU.density.value=strength;airU.shaftPower.value=weather.shafts??0;airU.steps.value=airMode===2?16:11;airU.groundLevel.value=volumeSun.target.position.y
   if(headRig){airU.headOrigin.value.copy(headRig.origin);airU.headDirection.value.copy(headRig.direction);airU.headPower.value=headRig.power*(.24+.74*(1.-Math.min(1,weather.ambient*.55)))}
   renderer.setRenderTarget(airTarget);renderer.render(airScene,screen)
  }
  renderer.setRenderTarget(null);renderer.render(post,screen)
  return {calls,triangles}
 }
 const haloPos=new T.Vector3(),haloToEye=new T.Vector3(),haloView=new T.Vector3()
 function setLensHalos(glow,inside){
  u.lampHaloPower.value=0
  if(!glow||!headRig||headRig.power<.001||inside)return
  haloToEye.subVectors(camera.position,headRig.origin).normalize()
  const angles=T.MathUtils.smoothstep(haloToEye.dot(headRig.direction),.13,.74)
  if(angles<.001)return
  const size=camera.projectionMatrix.elements[5]*.061
  for(let i=0;i<2;i++){
   const h=i===0?u.lampHaloL.value:u.lampHaloR.value
   haloPos.copy(headRig.reflectors[i]).addScaledVector(headRig.direction,.115)
   const depth=-haloView.copy(haloPos).applyMatrix4(camera.matrixWorldInverse).z
   haloPos.project(camera)
   const visible=depth>camera.near+.05&&haloPos.z<1&&Math.abs(haloPos.x)<1.04&&Math.abs(haloPos.y)<1.04
   h.set(haloPos.x*.5+.5,haloPos.y*.5+.5,depth,visible?clamp(size/Math.max(.2,depth),.0026,.036):0)
  }
  u.lampHaloPower.value=angles*headRig.power*(glow===2?.61:.47)
 }
 const projected=new T.Vector3()
 function protectCar(root,dims){
  const guard=u.carGuard.value;if(!root){guard.set(0,0,0,0);return}
  let x0=1,y0=1,x1=0,y1=0
  for(const x of [-1,1])for(const y of [0,1])for(const z of [-1,1]){
   projected.set(x*dims.w*.56,y*dims.h,z*dims.l*.54).applyQuaternion(root.quaternion).add(root.position).project(camera)
   const sx=projected.x*.5+.5,sy=projected.y*.5+.5
   x0=Math.min(x0,sx);x1=Math.max(x1,sx);y0=Math.min(y0,sy);y1=Math.max(y1,sy)
  }
  guard.set(.5*(x1+x0),.5*(y1+y0),.018+.5*(x1-x0),.018+.5*(y1-y0))
 }
 function drawFast(weather){
  renderer.toneMappingExposure=weather.exposure??1
  renderer.setRenderTarget(null);renderer.render(scene,camera)
  return {calls:renderer.info.render.calls,triangles:renderer.info.render.triangles}
 }
 // One optional edge-smoothing pass for phones with enough GPU headroom.
 const mobilePost=new T.Scene(),mobileMaterial=new T.ShaderMaterial({
  depthTest:false,depthWrite:false,
  uniforms:{image:{value:target.texture},pixel:{value:new T.Vector2()}},
  vertexShader:`varying vec2 uvScreen;void main(){uvScreen=uv;gl_Position=vec4(position.xy,0.,1.);}`,
  fragmentShader:`
   uniform sampler2D image;uniform vec2 pixel;varying vec2 uvScreen;
   float lumaM(vec3 c){return dot(c,vec3(.299,.587,.114));}
   void main(){
    vec2 p=uvScreen;
    vec3 c=texture2D(image,p).rgb;
    float n=lumaM(texture2D(image,p+vec2(0.,pixel.y)).rgb);
    float s=lumaM(texture2D(image,p-vec2(0.,pixel.y)).rgb);
    float e=lumaM(texture2D(image,p+vec2(pixel.x,0.)).rgb);
    float w=lumaM(texture2D(image,p-vec2(pixel.x,0.)).rgb);
    float m=lumaM(c),contrast=max(max(n,s),max(e,w))-min(min(n,s),min(e,w));
    vec2 dir=vec2(w-e,s-n);
    dir=clamp(dir/(min(abs(dir.x),abs(dir.y))+.08),-1.,1.)*pixel*.55;
    vec3 edge=.5*(texture2D(image,p+dir).rgb+texture2D(image,p-dir).rgb);
    c=mix(c,edge,.65*smoothstep(.045,.22,contrast));
    c=mix(vec3(lumaM(c)),c,1.07);
    gl_FragColor=vec4(max(c,vec3(0.)),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`
 })
 mobilePost.add(new T.Mesh(new T.PlaneGeometry(2,2),mobileMaterial))
 function drawMobile(weather){
  if(!renderer.extensions.has('EXT_color_buffer_float'))return drawFast(weather)
  renderer.toneMappingExposure=weather.exposure??1
  renderer.setRenderTarget(target);renderer.render(scene,camera)
  const stats={calls:renderer.info.render.calls,triangles:renderer.info.render.triangles}
  mobileMaterial.uniforms.pixel.value.set(1/target.width,1/target.height)
  renderer.setRenderTarget(null);renderer.render(mobilePost,screen)
  return stats
 }
 return {size,draw,drawFast,drawMobile,protectCar,get blurStrength(){return u.pace.value},get haloState(){return {left:u.lampHaloL.value.toArray(),right:u.lampHaloR.value.toArray(),power:u.lampHaloPower.value}},setSun(sun){volumeSun=sun},setHeadRig(rig){headRig=rig},get airActive(){return u.volumeAmount.value>0}}
}










