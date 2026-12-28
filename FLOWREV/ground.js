import * as T from 'three'
import {limitMobileTexture} from './mobile-vehicles.js'
import {rng,smooth} from './world.js'
import {makeSlipstreamAggregate} from './slipstream-aggregate.js'

// Foliage on the road is baked only once into a tile, including a contact-shadow fringe.
// No per-leaf draw calls, meshes, physics, or distance streaming.
function leafLitter(){
 const rand=rng(22943),c=document.createElement('canvas'),q=c.getContext('2d')
 c.width=c.height=1024
 for(let i=0;i<2850;i++){
  let x=rand()*1024,y=rand()*1024
  let n=rand()**2*10+2,a=rand()*6.28,k=rand(),brown=rand()>.7
  q.save();q.translate(x,y);q.rotate(a);q.scale(n,n*(rand()*.38+.28))
  q.beginPath();q.moveTo(-1,0);q.quadraticCurveTo(-.26,-1.5,1,-.2);q.quadraticCurveTo(.02,1.19,-1,0)
  q.lineWidth=.36;q.strokeStyle='#20180ec0';q.stroke()
  q.fillStyle='hsl('+(brown?22+17*k:34+19*k)+' '+(42+k*25)+'% '+(24+rand()*39)+'%)';q.fill()
  q.strokeStyle='#ffe2917a';q.beginPath();q.moveTo(-1.23,.06);q.lineTo(.75,-.1);q.lineWidth=.08;q.stroke()
  q.restore()
 }
 const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t
}
export async function loadTerrainTextures(mobile=false){
 const loader=new T.TextureLoader()
 const files={grass:'ground.jpg',mud:'forest_ground_04_Diffuse.jpg',dust:'park_dirt_Diffuse.jpg',rock:'rock_face_03_Diffuse.jpg',gravel:'gravel_ground_01_Diffuse.jpg',bump:'gravel_ground_01_nor_gl.jpg',pave:'asphalt.jpg',micro:'riverbend-detail.png',wood:'weathered_planks.jpg',siding:'rusty_metal.jpg',stucco:'worn_plaster_wall.jpg'}
 const textures={leaves:leafLitter(),aggregate:makeSlipstreamAggregate()}
 const swatch=document.createElement('canvas');swatch.width=swatch.height=1
 const ctx=swatch.getContext('2d');ctx.fillStyle='#6e6c5e';ctx.fillRect(0,0,1,1)
 for(const k of Object.keys(files)){
  const t=textures[k]=new T.Texture(swatch)
  t.wrapS=t.wrapT=T.RepeatWrapping
  if(k==='micro')t.flipY=false
  if(k!=='bump'&&k!=='micro'&&k!=='pave')t.colorSpace=T.SRGBColorSpace
  t.needsUpdate=true
 }
 const pending=new Set()
 Object.defineProperty(textures,'request',{value:(keys,uniform)=>{
  for(const k of keys){
   if(pending.has(k))continue
   pending.add(k)
   loader.loadAsync('./assets/env/'+files[k]).then(t=>{
    if(mobile)limitMobileTexture(t)
    t.wrapS=t.wrapT=T.RepeatWrapping
    if(k==='micro')t.flipY=false
    if(k!=='bump'&&k!=='micro'&&k!=='pave')t.colorSpace=T.SRGBColorSpace
    t.anisotropy=k==='pave'?8:4
    textures[k].image=t.image;textures[k].anisotropy=mobile?1:t.anisotropy
    textures[k].needsUpdate=true
   }).catch(()=>pending.delete(k))
  }
 }})
 return textures
}
const common=`
varying vec3 vW;
varying vec4 vRoad;
uniform sampler2D canopy, grass, mud, dust, rock, leaves, gravel, bump, pave, micro, aggregate;
uniform float wet,forestLook,reflectLevel,boostGlow,exhaustGlow,headFill,headNear,headNose,headSpacing;
 uniform vec3 headProfile;
uniform samplerCube environment,environmentPrev;
uniform float environmentBlend;
uniform vec3 vehicle;
uniform vec2 facing;
float hash(vec2 p){vec3 m=fract(vec3(p.xyx)*.1031);m+=dot(m,m.yzx+33.33);return fract((m.x+m.y)*m.z);}
float fb(vec2 p){vec2 a=floor(p),b=fract(p);b=b*b*(3.-2.*b);
return mix(mix(hash(a),hash(a+vec2(1,0)),b.x),mix(hash(a+vec2(0,1)),hash(a+1.),b.x),b.y);}
`
const terrain=`
vec2 p=vW.xz;
float ao=texture2D(canopy,p/2560.+.5).r;
float veg=fb(.035*p)*.6+fb(.146*p)*.25+fb(p*.5)*.15;
vec3 lawn=texture2D(grass,p*.155).rgb*vec3(.472,.768,.458);
lawn*=.62+veg*.79;
float clearing=1.-smoothstep(11.,26.,length((p-vec2(-330.,-85.))*vec2(.77,1.)));
vec3 earth=texture2D(mud,p*.191).rgb;
vec3 shade=mix(earth*.75,lawn,smoothstep(.28,.73,ao*.77+.5*veg-.24));
float fields=1.-smoothstep(-475.,-348.,vW.z);
float strips=(.55+.45*cos(p.x*4.9+1.4*sin(p.y*.044)))*(1.-smoothstep(75.,172.,distance(cameraPosition,vW)));
float crop=smoothstep(.023,.11,abs(sin(p.x*.034)*sin(p.y*.043)))*smoothstep(.978,.999,vRoad.z);
lawn*=mix(vec3(1.),mix(vec3(.91,1.,.75),vec3(1.41,1.21,.73),smoothstep(.26,.67,veg))*(.88+.16*strips),crop);
shade=mix(shade,lawn,fields*ao);
shade=mix(shade,earth*1.26,clearing*(.86+.14*veg));
vec4 leaf=texture2D(leaves,p*.129);
shade=mix(shade,leaf.rgb*.84,leaf.a*(1.-smoothstep(.6,1.,ao)));
float mountains=max(smoothstep(40.,135.,vW.y),1.-smoothstep(.60,.934,vRoad.z));
vec3 stone=texture2D(rock,(p+vW.y*vec2(.7,.38))*.034).rgb;
shade=mix(shade,mix(vec3(.048,.071,.047),stone*vec3(.61,.79,.89),smoothstep(.25,.89,veg)),mountains);
diffuseColor.rgb=shade*mix(.22+.78*ao,.14+.86*ao,forestLook)*mix(vec3(1.),vec3(.81,.83,.77),forestLook)*(.98-wet*.19);
`
const pavement=`
vec2 p=vW.xz, st=vRoad.xy;
float ao=texture2D(canopy,p/2560.+.5).r;
float width=abs(vRoad.z),soil=1.-step(.0,vRoad.z),lateral=abs(st.x),rim=lateral-width;
float isBackroad=step(1.5,vRoad.w);
float backroad=isBackroad*smoothstep(55.,150.,st.y)*(1.-smoothstep(1020.,1170.,st.y));
float blend=vRoad.w-2.*isBackroad;
float d=distance(vW,cameraPosition);
vec3 grit=texture2D(gravel,p*.184).rgb;
vec2 roadUV=vec2(st.x*.38,st.y*.094);
vec2 footprint=max(fwidth(st),vec2(.003,.005));
float slipDetail=1.-smoothstep(18.,64.,d);
float slipGrit=1.-smoothstep(.012,.112,footprint.y);
float slipBroad=textureLod(aggregate,mat2(.8,.6,-.6,.8)*roadUV/1536.,0.).r-.51;
float slipStreak=texture2D(aggregate,vec2(5.7*st.x+.043*st.y,.49*st.y-.6*st.x)/1536.).r-.51;
vec3 base=texture2D(pave,st/5.36).rgb;
vec3 slipGrain=base-vec3(.349,.313,.276);
float slipStone=texture2D(pave,vec2(st.y+.28*st.x,st.x-.28*st.y)/16.83).r-.349;
float slipChips=texture2D(aggregate,st/17.13).r-.508;
float slipPits=texture2D(aggregate,vec2(st.y+.31*st.x,st.x-.31*st.y)/8.51).r-.508;
float m=base.g;
float spots=fb(p*.4)*.47+fb(.96*p)*.22+fb(p*.043)*.31;
float rough=texture2D(mud,p*.235).g;
float edge=smoothstep(-.085,.16,rim+grit.g*.43-.12+backroad*(.24+.87*grit.g));
float erosion=.29*spots+grit.g*.6+rough*.53;
if(rim>1.18-erosion*2.01)discard;
float gravelEdge=smoothstep(.02,.9,rim+.6*erosion);
vec3 stone=mix(grit*vec3(.46,.52,.62),texture2D(mud,p*.14).rgb,gravelEdge);
float groove=abs(abs(lateral-width*.5)-.79);
float track=1.-smoothstep(.04,.68,groove);
float drivable=mix(track,1.-smoothstep(.12,.5,abs(lateral-.83)),soil);
float slipTrack=(groove+.25*slipBroad+.042*slipStreak)*3.16;
float slipWheel=exp(-slipTrack*slipTrack)*(1.-smoothstep(width-.35,width,lateral));
float slipGutter=smoothstep(width-.35,width+.83,lateral);
vec3 slipAsphalt=vec3(.484,.459,.431)+.72*slipGrain+.38*slipStone;
slipAsphalt+=.057*slipBroad+.053*slipStreak+(.226*slipChips+.129*slipPits)*slipDetail;
slipAsphalt*=1.-.028*groove-slipWheel*(.091+.16*slipBroad+.075*slipStreak);
slipAsphalt*=1.-slipGutter*(.30-.24*slipStreak);
float joint=lateral-width*.54+.099*slipBroad+.046*slipStreak+.056*slipStone+.009*slipChips;
float seal=smoothstep(.045,.237,slipBroad+.62*slipStreak+.45*slipStone);
float seamWidth=.009+.038*seal;
float tarSeal=1.-smoothstep(max(0.,seamWidth-footprint.x),seamWidth+footprint.x,abs(joint));
float jointCoverage=min(1.,.036/(.036+footprint.x));
slipAsphalt*=1.-tarSeal*(.159+.184*seal)*jointCoverage*(1.-.75*backroad);
float crossDist=abs(mod(st.y+10.,24.)-12.);
float crossSeal=(1.-smoothstep(.015,.015+footprint.y,crossDist))*min(1.,.025/(.025+footprint.y));
slipAsphalt*=1.-.14*crossSeal*(1.-.68*backroad);
vec3 tar=pow(max(slipAsphalt,vec3(.035)),vec3(2.2))*mix(vec3(.83,.91,1.0),vec3(.89,.87,.80),forestLook);
vec3 dustColor=mix(texture2D(dust,p*.176).rgb,texture2D(dust,st*vec2(.54,.38)).rgb,.28);
tar=mix(tar,tar*.71+dustColor*.46,forestLook*(.15+.48*backroad)*(1.-.43*track));
tar=mix(tar,mix(tar*1.41,grit*vec3(.43,.47,.52),.29+spots*.29),backroad);
vec3 fineGravel=texture2D(gravel,st*vec2(.54,.63)).rgb;
vec3 dirt=mix(dustColor,texture2D(mud,p*.149).rgb,.27+.18*spots);
vec3 trail=mix(dirt,mix(grit,fineGravel,.35)*vec3(.82,.79,.73),.25+.31*drivable+.2*spots);
trail*=.69+.65*spots+.25*drivable;
float dash=1.-smoothstep(4.25,4.31,mod(st.y,10.8));
float aa=min(.13,max(.002,1.14*footprint.x));
float stripe=1.-smoothstep(.062-aa,.072+aa,abs(rim+.36)+.04*(grit.g-.21));
float split=1.-smoothstep(.062-aa,.068+aa,lateral);
float mark=clamp((1.-backroad)*max(stripe,split*dash)*blend*(.91+.26*spots-.45*rough),0.,1.);
float scuff=smoothstep(.11,.32,-slipChips-.38*slipPits-1.38*slipStone);
float paintOpacity=clamp(.765+.18*slipBroad+.165*slipStreak+.49*slipGrain.r-.46*scuff,.17,.92);
vec3 paint=pow(max(vec3(.14),vec3(.897,.888,.847)+.17*slipChips+.074*slipPits),vec3(2.2));
tar=mix(tar,paint,mark*paintOpacity);
vec3 albedo=mix(mix(tar,trail,soil),stone,edge);
vec4 leaf=texture2D(leaves,p*.147);
float scatter=smoothstep(-1.85,.7,rim+spots-.24);
scatter=max(scatter,max(backroad*.83,soil)*(.88-drivable*.61)*smoothstep(.11,.49,spots));
vec4 leaf2=texture2D(leaves,p.yx*.087);
albedo=mix(albedo,leaf2.rgb*.69,leaf2.a*scatter*.72);
albedo=mix(albedo,leaf.rgb,leaf.a*scatter);
float level=.44*slipBroad+.29*slipStreak+1.36*slipStone+.53*slipGrain.g*slipGrit-.074*slipWheel+.05*slipGutter;
float water=mix(smoothstep(-.167,.166,level),smoothstep(.53,.67,spots+.07*(m-.06)),soil);
float damp=wet*(1.-.74*soil)*(1.-.75*edge)*max(.0,1.-.61*leaf.a*scatter);
float asphaltWet=damp*(.22+.19*water)*(1.-.60*mark);
float trailWet=damp*(.36+.29*water);
diffuseColor.rgb=albedo*(.36+ao*.64)*(1.-mix(asphaltWet,trailWet,soil));
`
const glint=`
vec3 eye=normalize(vW-cameraPosition);
vec3 slope=normalize(cross(dFdx(vW),dFdy(vW)));
if(slope.y<0.)slope=-slope;
float cosV=clamp(-dot(eye,slope),0.,1.);
float grazing=pow(1.-cosV,3.3);
vec2 pebble=texture2D(bump,p*.32).rg-.5;
vec2 fine=texture2D(micro,p*.39).rg-.5;
float broken=1.19-.87*water;
vec2 rockSlope=(vec2(slipStone,-.36*slipStone)+slipGrit*(slipGrain.rg+vec2(slipPits,slipChips)*.32))*broken*(.15+.85*slipDetail);
vec2 normalTexture=mix(rockSlope*.33+fine*.14,pebble*.24+fine*.35,soil);
vec3 roadN=normalize(slope+vec3(normalTexture.x,0.,normalTexture.y));
vec3 ray=reflect(eye,roadN);
float pooled=water*smoothstep(.65,.92,wet)*smoothstep(.48,.88,water);
float lod=mix(3.5,1.65,pooled)+soil*.78+(1.-slipDetail)*.83;
if(damp>.020&&reflectLevel>.01){
 vec3 probe=textureCube(environment,ray,lod).rgb;
 if(environmentBlend<.999)probe=mix(textureCube(environmentPrev,ray,lod).rgb,probe,environmentBlend);
 probe*=.58+.42*ao;
 probe=probe/(1.+.38*max(probe-vec3(.65),vec3(0.)));
 float slipReflect=damp*(.038+.072*water+.114*grazing+.13*pooled*grazing)*(1.-mark*.68);
 float sheen=clamp(mix(slipReflect,.069*damp*grazing,soil)*(1.-.20*forestLook),0.,.24);
 outgoingLight=mix(outgoingLight,probe,sheen*reflectLevel);
}
outgoingLight+=vec3(.037,.040,.046)*grazing*(1.-.66*slipGutter-.44*mark)*(.80+.20*slipWheel)*(1.-soil)*(1.-.65*damp)*(.38+.62*ao);
vec2 rel=vW.xz-vehicle.xz;
vec2 local=vec2(dot(rel,vec2(facing.y,-facing.x)),dot(rel,facing));
float distAhead=-local.y;
// A dipped beam starts at the bumper, follows the chassis, and widens
// from the car's own track. Blend the two projectors, not two round pools.
float gap=distAhead-headNose;
float reach=max(1.,headProfile.z);
float carHalf=headProfile.x;
float dist=max(0.,gap);
float edgeWidth=carHalf+headProfile.y*dist;
float across=abs(local.x);
float skirt=.21+.040*dist;
float beamFootprint=1.-smoothstep(edgeWidth-skirt*.55,edgeWidth+skirt,across);
float start=smoothstep(-.15,.13,gap);
float lobe=exp(-pow((across-headSpacing*(1.+.034*dist))/(.39+.078*dist),2.));
float cutoff=reach*(.87+.13*smoothstep(-.32,.68,local.x));
float falloff=(1.-smoothstep(cutoff*.62,cutoff,dist))/(1.+.0085*dist*dist);
float wash=start*beamFootprint*falloff*(.59+.41*lobe)*smoothstep(.15,3.6,dist);
float nearWash=start*beamFootprint*(.72+.28*lobe)*(1.-smoothstep(2.1,9.8,dist));
vec2 pad=max(abs(local)-vec2(.76,1.72),vec2(.0));
outgoingLight*=1.-.78*exp(-dot(pad,pad)*3.68);
outgoingLight+=vec3(.34,.40,.49)*wash*headFill*(.79+.21*damp);
outgoingLight+=vec3(.44,.52,.64)*nearWash*headNear*(.81+.19*damp);
vec2 red=vec2(abs(local.x)-.599,local.y-2.39);
float tail=exp(-red.x*red.x*8.-abs(red.y)*1.26)*smoothstep(-.16,.18,red.y);
outgoingLight+=vec3(.126,.0008,.0014)*tail*(.63+water*.45)*damp;
float jet=exp(-pow(abs(local.x)*.92,2.)-pow((local.y-2.85)*.78,2.))*smoothstep(1.8,2.34,local.y);
outgoingLight+=vec3(.020,.125,.39)*jet*boostGlow*(.12+.88*damp)*(.72+.42*water);
 outgoingLight+=vec3(.26,.078,.014)*jet*exhaustGlow*(.22+.78*damp);
`
const regions=`
 {float n=texture2D(grass,vW.xz*.09).g;
 float sand=max(smoothstep(1010.,1110.,vW.x),smoothstep(1180.,1300.,vW.z));
 float urban=max(1.-smoothstep(-1110.,-1010.,vW.x),(1.-smoothstep(-860.,-770.,vW.z))*(1.-sand));
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.55,.36,.17)*(.75+n),sand);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.13,.135,.14)*(.8+n),urban);}
`
export function makeGround(scene,world,tex,canopy,environment,parking=null,reflection=null,mobile=false){
 const uniform={}
 for(const [name,value] of Object.entries({...tex,canopy,environment,vehicle:new T.Vector3(),facing:new T.Vector2(),wet:.77,forestLook:0,reflectLevel:1,boostGlow:0,exhaustGlow:0,headFill:0,headNear:0,headNose:2.1,headSpacing:.68,headProfile:new T.Vector3(1,.09,33)}))uniform[name]={value}
 if(reflection){uniform.environment=reflection.published;uniform.environmentPrev=reflection.previous;uniform.environmentBlend=reflection.blend}
 else {uniform.environmentPrev={value:environment};uniform.environmentBlend={value:1}}
 function mat(road){
  const m=new T.MeshLambertMaterial({side:T.DoubleSide,transparent:false,opacity:1})
  m.customProgramCacheKey=()=>road?'trail':'flowrev'
  m.onBeforeCompile=s=>{
   Object.assign(s.uniforms,uniform)
   s.vertexShader='attribute vec4 trail; varying vec4 vRoad; varying vec3 vW;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvW=position;vRoad=trail;')
   const simple=road?`
    float width=abs(vRoad.z),rim=abs(vRoad.x)-width;
    if(rim>1.05)discard;
    vec3 asphalt=texture2D(pave,vRoad.xy/5.36).rgb;
    vec3 gravelColor=texture2D(gravel,vW.xz*.184).rgb;
    float edge=smoothstep(-.18,.75,rim);
    float stripe=1.-smoothstep(.045,.10,abs(rim+.36));
    float dash=(1.-smoothstep(.045,.10,abs(vRoad.x)))*(1.-step(4.25,mod(vRoad.y,10.8)));
    vec3 roadColor=vRoad.z<0.?gravelColor:mix(asphalt,vec3(.65),max(stripe,dash));
    diffuseColor.rgb=mix(roadColor,gravelColor,edge)*(.92-.12*wet);
    vec2 rel=vW.xz-vehicle.xz;
    float ahead=-dot(rel,facing)-headNose;
    float side=abs(dot(rel,vec2(facing.y,-facing.x)));
    float beam=(1.-smoothstep(headProfile.x+max(0.,ahead)*headProfile.y,
      headProfile.x+.8+max(0.,ahead)*headProfile.y,side))
      *smoothstep(-.1,1.,ahead)*(1.-smoothstep(8.,max(9.,headProfile.z),ahead));
    diffuseColor.rgb+=vec3(.42,.50,.64)*beam*headFill;
   `: `
    vec2 p=vW.xz;
    vec3 lawn=texture2D(grass,p*.155).rgb*vec3(.47,.77,.46);
    vec3 earth=texture2D(mud,p*.191).rgb;
    float shade=texture2D(canopy,p/2560.+.5).r;
    float steep=1.-smoothstep(.68,.96,vRoad.z);
    diffuseColor.rgb=mix(mix(earth*.75,lawn,shade),texture2D(rock,p*.034).rgb,steep)
      *(.85-.12*wet)*mix(.66,1.,shade);
   `
   s.fragmentShader=common+s.fragmentShader.replace('#include <map_fragment>',(mobile?simple:road?pavement:terrain)+(road?'':regions))
   if(road&&!mobile)s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',glint+'\n#include <opaque_fragment>')
  }
  return m
 }
 const field=mat(false),road=mat(true),terrainTiles=[],terrainAt=new Map(),roadAt=new Map(),lowIndices=new Map()
 const cell=12,key=(x,z)=>x+4096*z
 function indexRoad(pos,indices){
  for(let i=0;i<indices.length;i+=3){
   const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3
   const tri=[...pos.slice(a,a+3),...pos.slice(b,b+3),...pos.slice(c,c+3)]
   const minX=Math.floor(Math.min(tri[0],tri[3],tri[6])/cell),maxX=Math.floor(Math.max(tri[0],tri[3],tri[6])/cell),minZ=Math.floor(Math.min(tri[2],tri[5],tri[8])/cell),maxZ=Math.floor(Math.max(tri[2],tri[5],tri[8])/cell)
   for(let x=minX;x<=maxX;x++)for(let z=minZ;z<=maxZ;z++){const k=key(x,z);let bin=roadAt.get(k);if(!bin)roadAt.set(k,bin=[]);bin.push(tri)}
  }
 }
 function surface(x,z){
  const tx=Math.floor(x/216),tz=Math.floor(z/216),tile=terrainAt.get(key(tx,tz))
  let y=world.height(x,z)
  if(tile){
   const {n,geo}=tile,p=geo.attributes.position,px=(x/216-tx)*n,pz=(z/216-tz)*n
   const ix=Math.min(n-1,Math.floor(px)),iz=Math.min(n-1,Math.floor(pz)),fx=px-ix,fz=pz-iz,i=ix+iz*(n+1)
   const a=p.getY(i),b=p.getY(i+1),c=p.getY(i+n+1),d=p.getY(i+n+2)
   y=fx+fz<=1?a+(b-a)*fx+(c-a)*fz:d+(c-d)*(1-fx)+(b-d)*(1-fz)
  }
  for(const t of roadAt.get(key(Math.floor(x/cell),Math.floor(z/cell)))||[]){
   const ax=t[3]-t[0],az=t[5]-t[2],bx=t[6]-t[0],bz=t[8]-t[2],dx=x-t[0],dz=z-t[2],det=ax*bz-az*bx
   if(Math.abs(det)<1e-8)continue
   const u=(dx*bz-dz*bx)/det,v=(ax*dz-az*dx)/det
   if(u>=-1e-5&&v>=-1e-5&&u+v<1.00001)y=Math.max(y,t[1]+u*(t[4]-t[1])+v*(t[7]-t[1]))
  }
  return y
 }
 let terrainKey='',terrainFast=false
 function add(pos,trail,indices,m){
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('trail',new T.Float32BufferAttribute(trail,4));geo.setIndex(indices)
  geo.computeVertexNormals()
  if(m===field){
   const ns=geo.attributes.normal,ts=geo.attributes.trail
   for(let i=0;i<ns.count;i++)ts.setZ(i,ns.getY(i))
  }
  const obj=new T.Mesh(geo,m)
  obj.receiveShadow=true;obj.matrixAutoUpdate=false
  if(m===field)obj.layers.enable(1);else indexRoad(pos,indices)
  scene.add(obj);geo.userData.mesh=obj;return geo
 }
 function coarseMesh(n){
  if(n<24)return null
  if(lowIndices.has(n))return lowIndices.get(n)
  const stride=mobile&&n%4===0?4:n>=72?4:2,half=stride/2,idx=[],k=(x,z)=>z*(n+1)+x
  for(let z=0;z<n;z+=stride)for(let x=0;x<n;x+=stride){
   const right=x+stride,bottom=z+stride
   if(x>0&&z>0&&right<n&&bottom<n){
    idx.push(k(x,z),k(x,bottom),k(right,z),k(right,z),k(x,bottom),k(right,bottom));continue
   }
   // Full-resolution perimeter prevents cracks when adjacent tiles use different tiers.
   const poly=[k(x,z)]
   if(!x)for(let j=z+1;j<bottom;j++)poly.push(k(x,j))
   poly.push(k(x,bottom))
   if(bottom===n)for(let i=x+1;i<right;i++)poly.push(k(i,bottom))
   poly.push(k(right,bottom))
   if(right===n)for(let j=bottom-1;j>z;j--)poly.push(k(right,j))
   poly.push(k(right,z))
   if(!z)for(let i=right-1;i>x;i--)poly.push(k(i,z))
   const center=k(x+half,z+half)
   for(let i=0;i<poly.length;i++)idx.push(center,poly[i],poly[(i+1)%poly.length])
  }
  const a=new T.Uint16BufferAttribute(idx,1);lowIndices.set(n,a);return a
 }
 function setDetail(x,z,fast){
  const key=Math.floor(x/36)+':'+Math.floor(z/36)
  if(fast===terrainFast&&(!fast||key===terrainKey))return
  terrainKey=key;terrainFast=fast
  for(const t of terrainTiles){
   const dx=Math.max(0,Math.abs(t.cx-x)-size*.5),dz=Math.max(0,Math.abs(t.cz-z)-size*.5)
   const index=t.low&&dx*dx+dz*dz>(fast?(mobile?24:105):420)**2?t.low:t.full
   if(t.geo.index!==index)t.geo.setIndex(index)
  }
 }
 const size=216
 const pendingTiles=[]
 const roadTiles=new Set()
 for(const path of world.paths)for(const p of path.points){
  for(let u=Math.floor((p.x-32)/size);u<=Math.floor((p.x+32)/size);u++)
   for(let v=Math.floor((p.z-32)/size);v<=Math.floor((p.z+32)/size);v++)roadTiles.add(key(u,v))
 }
 function terrainY(x,z){
  const f=world.info(x,z)
  // Recess terrain under the entire road and shoulder to prevent grass
  // textures clipping through the asphalt on slopes and tile boundaries.
  return f.height-(1-smooth(f.width+4,f.width+14,f.distance))*.65
 }
 function buildTile(u,v,coarse=false,replace=false){
  const kTile=key(u,v),old=terrainAt.get(kTile)
  if(old&&(old.coarse===coarse||(!replace&&!old.coarse)))return
  if(old){scene.remove(old.geo.userData.mesh);old.geo.dispose();terrainTiles.splice(terrainTiles.indexOf(old),1)}
  const ring=Math.max(Math.abs(u+.5),Math.abs(v+.5)),n=mobile?(coarse?12:24):roadTiles.has(kTile)?(Math.abs(u+.5)>4.6||Math.abs(v+.5)>4?32:72):coarse?12:ring<4?72:ring<6?24:12
  const pos=[],uv=[],idx=[]
  for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
   let x=size*(u+i/n),z=size*(v+j/n)
   let y=terrainY(x,z)
   // All tile edges share the same 18 m samples, including low-detail tiles.
   if(i===0||i===n||j===0||j===n){
    const along=i===0||i===n?z:x,lo=Math.floor(along/18)*18,t=(along-lo)/18
    const edge=(v)=>terrainY(i===0||i===n?x:v,i===0||i===n?v:z)
    if(t)y=edge(lo)*(1-t)+edge(lo+18)*t
   }
   pos.push(x,y,z);uv.push(0,0,0,0)
   const k=i+j*(n+1)
   if(i<n&&j<n)idx.push(k,k+n+1,k+1,k+1,k+n+1,k+n+2)
  }
  const geo=add(pos,uv,idx,field)
  const tile={geo,n,coarse,full:geo.index,low:coarseMesh(n),cx:size*(u+.5),cz:size*(v+.5)}
  terrainTiles.push(tile);terrainAt.set(key(u,v),tile)
 }
 for(let u=-10;u<10;u++)for(let v=-10;v<10;v++){
  if(mobile){buildTile(u,v,Math.hypot((u+.5)*size-world.spawn.x,(v+.5)*size-world.spawn.z)>330);continue}
  if(Math.max(Math.abs(u+.5),Math.abs(v+.5))<4||roadTiles.has(key(u,v)))buildTile(u,v)
  else {buildTile(u,v,true);pendingTiles.push({u,v})}
 }
 let tileX=Infinity,tileZ=Infinity,lastMobileStream=-Infinity
 function streamTiles(x,z,a){
  if(mobile){
   const now=performance.now();if(now-lastMobileStream<250)return;lastMobileStream=now
   // Keep the nearby road crisp, with a wider coarse ring for the horizon.
   // Upgrade one tile at a time to avoid long frames while driving.
   let upgrade=null,down=null,nearest=Infinity,furthest=0
   for(const tile of terrainTiles){
    const d=Math.hypot(tile.cx-x,tile.cz-z)
    if(tile.coarse&&d<350&&d<nearest){nearest=d;upgrade=tile}
    if(!tile.coarse&&d>640&&d>furthest){furthest=d;down=tile}
   }
   const tile=upgrade||down
   if(tile)buildTile(Math.floor(tile.cx/size),Math.floor(tile.cz/size),!upgrade,true)
   return
  }
  const tx=Math.floor(x/size),tz=Math.floor(z/size)
  if(tx!==tileX||tz!==tileZ){
   tileX=tx;tileZ=tz
   pendingTiles.sort((p,q)=>score(q)-score(p))
   function score(p){
    const dx=(p.u+.5)*size-x,dz=(p.v+.5)*size-z
    return Math.hypot(dx,dz)+.25*(dx*Math.sin(a)+dz*Math.cos(a))
   }
  }
  for(let i=0;i<2&&pendingTiles.length;i++){
   const next=pendingTiles[pendingTiles.length-1]
   if(Math.hypot((next.u+.5)*size-x,(next.v+.5)*size-z)>1950)break
   const p=pendingTiles.pop()
   buildTile(p.u,p.v)
  }
 }
 for(const path of world.paths){
  const a=path.points
  for(let start=0;start<a.length-1;start+=60){
   const pos=[],uv=[],idx=[]
   for(let i=start;i<=Math.min(start+60,a.length-1);i++){
    const p=a[i],w=p.width,cross=[-w-1.24,-w,-w*.5,0,w*.5,w,w+1.24]
    let blend=1
    for(const f of world.junctions)blend=Math.min(blend,smooth(8,12,Math.hypot(p.x-f.x,p.z-f.z)))
    for(let j=0;j<cross.length;j++){
     const r=cross[j],x=p.x-p.dz*r,z=p.z+p.dx*r
     const y=world.base(x,z)+.016+([.026,.0,.014,.014,.018,.012,.016][path.id]??.014)-.012*(r/w)**2
     const k=pos.length/3
     pos.push(x,y,z);uv.push(r,p.s,path.dirt?-w:w,path.dirt?0:blend+(path.id===2?2:0))
     if(i>start&&j>0)idx.push(k-8,k-7,k,k-8,k,k-1)
    }
   }
   add(pos,uv,idx,road)
  }
 }
 if(parking)for(const {a,b,d,e} of parking.rects){
  const pos=[],attrs=[],idx=[],nx=Math.ceil((b-a)/.7),nz=Math.ceil((e-d)/.7)
  for(let iz=0;iz<=nz;iz++)for(let ix=0;ix<=nx;ix++){
   const u=a+(b-a)*ix/nx,v=d+(e-d)*iz/nz,p=parking.flat(u,v)
   const edge=Math.min(ix,nx-ix,iz,nz-iz)
   pos.push(p.x,p.y+.040,p.z)
   attrs.push(u-14,v+2200,14,0)
   const k=ix+iz*(nx+1)
   if(ix<nx&&iz<nz)idx.push(k,k+nx+1,k+1,k+1,k+nx+1,k+nx+2)
  }
  add(pos,attrs,idx,road)
 }
 let lastRequestX=Infinity,lastRequestZ=Infinity
 return {uniform,setDetail,surface,update(x,y,z,a,wet,forestLook=0){
  streamTiles(x,z,a)
  uniform.forestLook.value=forestLook;uniform.vehicle.value.set(x,y,z);uniform.facing.value.set(Math.sin(a),Math.cos(a));uniform.wet.value=wet
  if((x-lastRequestX)**2+(z-lastRequestZ)**2>35**2){
   lastRequestX=x;lastRequestZ=z
   const needed=new Set(['rock','grass','pave','micro','gravel','bump'])
   for(const d of [0,100,260]){
    const sx=x-Math.sin(a)*d,sz=z-Math.cos(a)*d,site=world.info(sx,sz)
    needed.add(site.zone==='fields'?'dust':site.zone==='pass'?'rock':'mud')
    if(Math.hypot(sx,sz)<1350){needed.add('wood');needed.add('siding');needed.add('stucco')}
   }
   tex.request(needed,uniform)
  }
 }}
}












