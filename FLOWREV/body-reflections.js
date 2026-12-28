import * as T from 'three'
// Highvale/Meridian two-lobe clearcoat, with Graveline's derivative-based cubemap filtering.
const control=new WeakMap()
const profiles={
 paint:[.232,.81,1.03],glass:[.24,.69,.95],privacy:[.18,.57,1.4],windshield:[.27,.72,1.03],
 chrome:[.37,.68,1.22],metal:[.14,.37,1.75],composite:[.05,.25,1.9],forged:[.09,.29,1.55],
 optical:[.12,.41,1.32],crystal:[.09,.36,1.28],reverseCap:[.12,.41,1.43],
 mirrors:[.58,.76,.88],bright:[.30,.62,1.15],daylights:[.12,.39,1.24],bronze:[.07,.26,1.55],redline:[.045,.17,1.9],
 tintedMetal:[.11,.30,1.6],bulbs:[.09,.27,1.5]
}
function tuning(texture){
 if(!control.has(texture))control.set(texture,{value:.91,cube:{value:texture},oldCube:{value:texture},probeBlend:{value:1},left:{value:new T.Vector3()},right:{value:new T.Vector3()},lamps:{value:0},rightAxis:{value:new T.Vector3(1,0,0)},optic:{value:new T.Vector2(.24,.15)}})
 return control.get(texture)
}
export function reflectionBuffers(texture,reflection){
 const bus=tuning(texture);bus.cube=reflection.published;bus.oldCube=reflection.previous;bus.probeBlend=reflection.blend
}
export function setHeadReflections(texture,rig){
 if(!texture?.isCubeTexture)return
 const bus=tuning(texture);bus.left.value.copy(rig.reflectors[0]);bus.right.value.copy(rig.reflectors[1]);bus.lamps.value=rig.power;bus.rightAxis.value.copy(rig.right);bus.optic.value.set(rig.opticWidth,rig.opticHeight)
}
export function bodyReflection(material,kind,env){
 const tune=profiles[kind]
 if(!tune||!env?.isCubeTexture||!material?.isMeshStandardMaterial||material.userData.flowrevReflection)return material
 material.userData.flowrevReflection=kind
 if(material.envMap===env)material.envMap=null
 const prior=material.onBeforeCompile,priorKey=material.customProgramCacheKey()
 material.customProgramCacheKey=()=>priorKey+'|flowrev-road-coat-27:'+kind
 const optical=['optical','crystal','reverseCap','bulbs','bright','chrome','daylights'].includes(kind)
 const isPaint=kind==='paint'
 material.onBeforeCompile=function(shader,renderer){
  prior.call(this,shader,renderer)
  const bus=tuning(env)
  shader.uniforms.flowrevBodyCube=bus.cube;shader.uniforms.flowrevBodyOldCube=bus.oldCube;shader.uniforms.flowrevBodyProbeBlend=bus.probeBlend
  shader.uniforms.flowrevBodyTuning={value:new T.Vector3(...tune)}
  shader.uniforms.flowrevBodyQuality=bus
  if(isPaint){
   shader.vertexShader='varying vec3 flowrevPaintLocal;\n'+shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nflowrevPaintLocal=transformed;')
   shader.fragmentShader='varying vec3 flowrevPaintLocal;\n'+shader.fragmentShader
   shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',[
    '#include <roughnessmap_fragment>',
    'vec3 dustP=flowrevPaintLocal;',
    'float dustSide=smoothstep(.47,.83,abs(dustP.x));',
    'float skirts=1.-smoothstep(.20,.72,dustP.y);',
    'float wheels=exp(-pow((abs(dustP.z)-1.31)*2.7,2.))*(1.-smoothstep(.34,.88,dustP.y));',
    'float valleDustPattern=.60+.20*sin(dustP.z*11.+dustP.y*30.+1.3*sin(dustP.x*12.))+.12*sin(dustP.y*53.-dustP.z*26.);',
    'float dustFeather=1.-smoothstep(.23,.79,length(fwidth(dustP))*17.);',
    'float flowrevRoadDust=clamp(dustSide*(.092*skirts+.067*wheels)*mix(.67,valleDustPattern,dustFeather),0.,.13);',
    'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.205,.169,.138),flowrevRoadDust);',
    'roughnessFactor=mix(roughnessFactor,max(.71,roughnessFactor),flowrevRoadDust*.83);'
   ].join('\n'));
  }
  if(optical){
   shader.uniforms.flowrevLampL=bus.left;shader.uniforms.flowrevLampR=bus.right;shader.uniforms.flowrevLampPower=bus.lamps;shader.uniforms.flowrevLampAxis=bus.rightAxis;shader.uniforms.flowrevLampSize=bus.optic
   shader.vertexShader='varying vec3 flowrevLensWorld;\n'+shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nflowrevLensWorld=(modelMatrix*vec4(transformed,1.)).xyz;')
   shader.fragmentShader='varying vec3 flowrevLensWorld;uniform vec3 flowrevLampL,flowrevLampR;uniform float flowrevLampPower;uniform vec3 flowrevLampAxis;uniform vec2 flowrevLampSize;\n'+shader.fragmentShader
  }
  shader.fragmentShader='uniform samplerCube flowrevBodyCube,flowrevBodyOldCube;uniform vec3 flowrevBodyTuning;uniform float flowrevBodyQuality,flowrevBodyProbeBlend;\nvec3 flowrevReadCube(vec3 ray,float lod){vec3 fresh=textureLod(flowrevBodyCube,ray,lod).rgb;if(flowrevBodyProbeBlend>.999)return fresh;return mix(textureLod(flowrevBodyOldCube,ray,lod).rgb,fresh,flowrevBodyProbeBlend);}\n'+shader.fragmentShader
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
   {
    vec3 eyeDir=normalize(vViewPosition),surfaceN=normal;
    ${isPaint?`
    #ifdef USE_CLEARCOAT
      surfaceN=normalize(mix(geometryClearcoatNormal,normal,.14));
    #endif
    `:''}
    vec3 reflectionRay=inverseTransformDirection(reflect(-eyeDir,surfaceN),viewMatrix);
    vec3 rx=dFdx(reflectionRay),ry=dFdy(reflectionRay);
    float side=float(textureSize(flowrevBodyCube,0).x);
    float footprint=.48*side/max(.15,max(abs(reflectionRay.x),max(abs(reflectionRay.y),abs(reflectionRay.z))));
    float footprint2=max(dot(rx,rx),dot(ry,ry))*footprint*footprint;
    float baseMip=${isPaint?'.96':'1.38'}+.29*flowrevBodyTuning.z;
    float filterMip=.5*log2(exp2(2.*baseMip)+min(footprint2,110.));
    filterMip+=.46*(1.-flowrevBodyQuality);
    vec3 clearScene=flowrevReadCube(reflectionRay,filterMip);
    float clearLuma=dot(clearScene,vec3(.213,.715,.072));
    // Soft roll-off without greying out black paint or turning the chrome white.
    clearScene*=${isPaint?'1.15/(1.+.14*clearLuma)':'1./(1.+.20*clearLuma)'};
    float grazing=clamp(1.-dot(eyeDir,surfaceN),0.,1.);
    float edge=pow(grazing,4.0);
    float strength=mix(flowrevBodyTuning.x,flowrevBodyTuning.y,edge)*flowrevBodyQuality;
    float ready=smoothstep(0.,.025,clearLuma);
    vec3 lit=max(vec3(0.),outgoingLight-totalEmissiveRadiance);
    ${isPaint?`
      vec3 pigmentRay=inverseTransformDirection(reflect(-eyeDir,normal),viewMatrix);
      vec3 broad=flowrevReadCube(pigmentRay,filterMip+1.20);
      broad/=1.+.26*dot(broad,vec3(.213,.715,.072));
      lit+=broad*diffuseColor.rgb*(.46+.22*(1.-edge))*flowrevBodyQuality;
    `:''}
    outgoingLight=mix(lit,clearScene,strength*ready${isPaint?'*(1.-.26*flowrevRoadDust)':''})+totalEmissiveRadiance${optical?'*(1.-.12*strength)':''};
    ${optical?`vec3 lensL=flowrevLensWorld-flowrevLampL,lensR=flowrevLensWorld-flowrevLampR;
    vec3 lens=dot(lensL,lensL)<dot(lensR,lensR)?lensL:lensR;
    float lensSide=dot(lens,flowrevLampAxis);
    vec3 vertical=lens-flowrevLampAxis*lensSide;
    float lensRadius2=(lensSide*lensSide)/(flowrevLampSize.x*flowrevLampSize.x)+dot(vertical,vertical)/pow(flowrevLampSize.y,2.);
    float outer=exp(-.58*lensRadius2)*(1.-smoothstep(1.6,5.2,lensRadius2));
    float core=exp(-1.85*lensRadius2);
    outgoingLight+=vec3(.79,.898,1.)*(1.46*outer+3.25*core)*(.81+.19*grazing)*flowrevLampPower;`:''}
   }
   #include <opaque_fragment>
  `)
 }
 material.needsUpdate=true
 return material
}


