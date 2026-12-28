import * as T from 'three'
import {biome} from './world.js'
import {limitMobileTexture} from './mobile-vehicles.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// FLOWREV woodland. Geometry adapted from Morax Highvale, crown shading and wind
// informed by Ridge. See assets/forest/NOTICE.md and Ridge-LICENSE.txt.

// Heights are metres. Crown radius, clear bole and density vary independently.
// Detailed branches, reduced shoots and solid ridge crowns share one transform.
const species=[
  {name:'Douglas fir',h:23,r:.36,radius:3.4,bare:.30,layers:16,angle:.035,tint:[.46,.56,.42],width:10},
  {name:'Sitka spruce',h:18,r:.31,radius:3.5,bare:.16,layers:18,angle:-.04,tint:[.36,.46,.41],width:11.2},
  {name:'Young fir',h:6,r:.112,radius:1.58,bare:.09,layers:11,angle:.07,tint:[.39,.56,.50],width:4.8},
  {name:'Silver fir',h:15,r:.25,radius:2.84,bare:.18,layers:15,angle:.18,tint:[.63,.71,.49],width:8.3},
  {name:'Mountain pine',h:26,r:.412,radius:3.25,bare:.38,layers:16,angle:.14,tint:[.65,.72,.47],width:10.5},
  {name:'Forest maple',h:11,r:.24,width:11.35},
  {name:'Japanese zelkova',h:11,r:.225,width:12.8},
  {name:'Mountain beech',h:11,r:.235,width:13.5}
]
const asset=name=>new URL('./assets/forest/'+name,import.meta.url).href
const V=T.Vector3, tau=Math.PI*2
function random(seed){
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
}
const axis=a=>new V(Math.cos(a),0,Math.sin(a))

async function readTree(name){
  const res=await fetch(asset(name+'.tree'))
  if(!res.ok)throw new Error('Forest asset unavailable: '+name)
  const raw=await res.arrayBuffer()
  const [tag,n,k]=new Uint32Array(raw,0,3)
  if(tag!==827605586||12+n*48+k*2!==raw.byteLength)throw new Error('Invalid tree: '+name)
  const data=new Float32Array(raw,12,n*12)
  return {data,indices:new Uint16Array(raw,12+n*48,k),v:i=>new V().fromArray(data,i*12)}
}

async function loadTextures(renderer,mobile=false){
  const loader=new T.TextureLoader()
  async function load(name,repeat=false){
    const t=await loader.loadAsync(asset(name+'.webp'))
    if(repeat)t.wrapS=t.wrapT=T.RepeatWrapping
    t.colorSpace=T.SRGBColorSpace
    t.anisotropy=repeat?4:1
    if(mobile)limitMobileTexture(t,name==='views'?2048:1024)
    renderer.initTexture(t)
    return t
  }
  const [fir,wood,needles,leaves,fern,broad,views]=await Promise.all([
    load('pine-bark',true),load('bark',true),load('boughs'),load('leaves'),load('fern'),load('broad'),load('views')
  ])
  const grass=grassSpikes()
  renderer.initTexture(grass)
  return {fir,wood,needles,leaves,grass,fern,broad,views}
}

// A meadow is a continuous bed of individual blades and occasional flowering
// stems. Draw narrow tapering ribbons with staggered roots into four reusable
// patches. Mipmaps retain fine stems without thousands of separate meshes.
function grassSpikes(){
  const c=document.createElement('canvas'),ctx=c.getContext('2d'),r=random(37138)
  c.width=1024;c.height=512
  // RGB bleed under the alpha cutoff prevents dark grains in coarse mips.
  ctx.fillStyle='rgba(117,142,76,.023)';ctx.fillRect(0,0,c.width,c.height)
  for(let k=0;k<4;k++){
    ctx.save();ctx.translate(k%2*512,k>=2?256:0)
    ctx.beginPath();ctx.rect(4,4,504,248);ctx.clip()
    for(let j=0;j<49;j++){
      const origin=14+r()*484,y=232+18*r()
      const lean=26*(r()-.5)+15*Math.cos(origin*.027+k)
      const growth=(.54+r()*.42)*(.78+.21*Math.sin(origin*.021+k))
      const height=220*growth*(.5+.5*Math.sin(origin*Math.PI/512))
      for(let i=0;i<13;i++){
        const x=origin+(r()-.5)*34,s=(r()-.5)*2
        const span=height*(.44+.64*r())
        const stem=i===0&&r()<.46
        const top=stem?Math.max(33,y-span-55):y-span*(1-.36*s*s)
        const bend=lean+s*(stem?9:36+r()*47)
        const xt=x+bend,xc=x+.21*bend,yc=y-.74*span
        const w=stem?1.15:1.1+3.1*r()
        const dry=r()<.093
        const tone=r()*16
        const fill=ctx.createLinearGradient(0,y,0,top)
        fill.addColorStop(0,'#344125')
        fill.addColorStop(.6,dry?'#a28641':'hsl('+(77+11*r())+' 28% '+(34+tone)+'%)')
        fill.addColorStop(1,dry?'#cab16d':'hsl('+(69+15*r())+' 32% '+(46+tone)+'%)')
        ctx.fillStyle=fill
        ctx.beginPath();ctx.moveTo(x-w,y);ctx.quadraticCurveTo(xc-w,yc,xt,top)
        ctx.quadraticCurveTo(xc+w,yc,x+w,y);ctx.fill()
        if(stem) {
          ctx.fillStyle=r()<.53?'#b29553':'#d1b56c'
          for(let n=0;n<9;n++){
            const t=n/9
            ctx.beginPath();ctx.ellipse(xt+bend*t*.38+(r()-.5)*3,top-17*t,1.23,3.35,(r()-.5)*1.28,0,tau);ctx.fill()
          }
        }
      }
    }
    ctx.restore()
  }
  const tex=new T.CanvasTexture(c)
  tex.name='FLOWREV / bent grass and seed heads'
  tex.colorSpace=T.SRGBColorSpace
  return tex
}

// Ridge's two-scale crown density reduced to per-vertex AO and smooth normals.
// In WebGL the eight crowns share the result across all of their instances.
// Baking in local space also makes the shading follow yaw, branches and wind.
const width=24, height=36, layer=width*height, count=layer*width
function smoothGrid(input, radius) {
  for (const [step,extent] of [[1,width],[width,height],[layer,width]]) {
    const dest = new Float32Array(count)
    for(let i=0;i<count;i+=step*extent)for(let j=0;j<step;j++){
      const start=i+j
      let sum=0
      for(let t=-radius;t<extent;t++){
        if(t+radius<extent)sum+=input[start+(t+radius)*step]
        if(t>radius)sum-=input[start+(t-radius-1)*step]
        if(t>=0)dest[start+t*step]=sum/(2*radius+1)
      }
    }
    input=dest
  }
  return input
}
const index=(v,size)=>Math.max(1,Math.min(size-2,Math.floor(v)))
function shadeCrown(wood,crown) {
  crown.computeBoundingBox()
  const {min,max}=crown.boundingBox
  const sx=(width-4)/(max.x-min.x),sy=(height-4)/(max.y-min.y),sz=(width-4)/(max.z-min.z)
  const voxel=(x,y,z)=>index((x-min.x)*sx+2,width)
    +width*index((y-min.y)*sy+2,height)+layer*index((z-min.z)*sz+2,width)
  const density=new Float32Array(count)
  const p=crown.attributes.position
  // Triangles contribute both solid angle and occupied volume, including
  // the centres of wide sprays, without over-weighting small leaf clusters.
  const idx=crown.index.array
  for(let i=0;i<idx.length;i+=3){
    const a=idx[i],b=idx[i+1],c=idx[i+2]
    const x=(p.getX(a)+p.getX(b)+p.getX(c))/3
    const y=(p.getY(a)+p.getY(b)+p.getY(c))/3
    const z=(p.getZ(a)+p.getZ(b)+p.getZ(c))/3
    density[voxel(x,y,z)]+=1
  }
  for(let i=0;i<p.count;i++)density[voxel(p.getX(i),p.getY(i),p.getZ(i))]+=.58
  for(let i=0;i<count;i++)density[i]=1-Math.exp(-density[i]*1900/p.count)
  const small=smoothGrid(density,1),large=smoothGrid(smoothGrid(small,2),2)
  const shade=new Float32Array(count)
  for(let k=0;k<count;k++)shade[k]=1-Math.exp(-1.8*small[k]-4.8*large[k])
  for(const g of [wood,crown]){
    const {position,normal,color}=g.attributes
    for(let i=0;i<position.count;i++){
      const k=voxel(position.getX(i),position.getY(i),position.getZ(i))
      const sky=shade[k+width]
      const occlusion=.4*shade[k]+.6*sky
      const gain=g===wood?.94-.46*occlusion:1.13-.56*occlusion
      color.setXYZ(i,gain*color.getX(i),gain*color.getY(i),gain*color.getZ(i)*(1+.22*occlusion))
      if(g!==crown)continue
      const x=normal.getX(i)+1.4*(shade[k-1]-shade[k+1])
      const y=Math.max(.08,normal.getY(i)+1.1*(shade[k-width]-shade[k+width]))
      const z=normal.getZ(i)+1.4*(shade[k-layer]-shade[k+layer])
      const inv=1/Math.hypot(x,y,z)
      normal.setXYZ(i,x*inv,y*inv,z*inv)
    }
  }
}

// One spatial wave shared by branch, sun depth, fine grass and pasture passes.
const windSource=`
 vec2 windAt(vec2 p) {
   float phase=dot(p,vec2(.203,.094));
   float wave=floraTime*1.69-phase;
   float gust=windPressure*(.49+.69*sin(wave)+.33*sin(wave*1.77-p.x*.069));
   return vec2(gust,.37*gust+.24*windPressure*cos(floraTime*2.13-phase*.88));
 }
`
function buildSet(){
  const pos=[],norm=[],uv=[],color=[],index=[]
  return {
    add(p,n,s,t,k,rgb){
      pos.push(p.x,p.y,p.z);norm.push(n.x,n.y,n.z);uv.push(s,t)
      if(rgb)color.push(rgb[0]*k,rgb[1]*k,rgb[2]*k)
      else color.push(k,k,k)
      return pos.length/3-1
    },
    triangle(a,b,c){index.push(a,b,c)},
    quad(a,b,c,d){index.push(a,b,c,c,b,d)},
    mesh(){
      const g=new T.BufferGeometry()
      for(const [name,a,size] of [['position',pos,3],['normal',norm,3],['uv',uv,2],['color',color,3]])
        g.setAttribute(name,new T.Float32BufferAttribute(a,size))
      g.setIndex(index)
      return g
    }
  }
}

// The user's native trees have an curved trunk line. Keep the bends
// and the bark seam of each source ring, extend the base below sloping ground.
function growBole(source,spec,steps,wood){
  const {h,r}=spec,n=steps+1,rings=[]
  for(let j=0;j<9;j++){
    const c=new V()
    for(let k=0;k<steps;k++)c.add(source.v(j*n+k))
    rings.push(c.divideScalar(steps))
  }
  const scale=h/rings.at(-1).y
  const radius=r/source.v(n*2).sub(rings[2]).length()
  for(let j=-1;j<9;j++){
    const i=Math.max(0,j),c=rings[i]
    for(let k=0;k<=steps;k++){
      const id=i*n+k,off=source.v(id).sub(c)
      const p=c.clone().multiplyScalar(scale).addScaledVector(off,radius*(j<1?.98+.124*Math.sin(3*tau*k/steps):1))
      if(j<0)p.y=-1.94
      const normal=off.setY(.008/scale).normalize()
      const glow=(j<=0?.85:j===1?1.24:j>=4?.84:1.48)*source.data[id*12+8]
      const ix=wood.add(p,normal,k/steps,p.y/(tau*r*1.04),glow,[1.10,1.08,1.14])
      if(j>=0&&k>0)wood.quad(ix-n-1,ix-1,ix-n,ix)
    }
  }
  for(const ring of rings)ring.multiplyScalar(scale)
  return f=>{
    const height=f*h
    let j=1
    while(j<8&&rings[j].y<height)j++
    return rings[j-1].clone().lerp(rings[j],(height-rings[j-1].y)/(rings[j].y-rings[j-1].y))
  }
}

function branch(wood,o,d,r,taper=.12){
  const side=new V(-d.z,0,d.x).normalize()
  const up=new V().crossVectors(side,d).normalize()
  for(let j=0;j<3;j++){
    const theta=tau*j/3
    const n=side.clone().multiplyScalar(Math.cos(theta)).addScaledVector(up,Math.sin(theta))
    const i=wood.add(o.clone().addScaledVector(n,r),n,0,j*.21,.52)
    wood.add(o.clone().add(d).addScaledVector(n,taper*r),n,.8,j*.21,.64)
    if(j>0)wood.quad(i-2,i-1,i,i+1)
    if(j===2)wood.quad(i,i+1,i-4,i-3)
  }
}

// One anchored spray, with separately coloured shaded interior and lit tips.
// Two folded planes on different axes stay volumetric when seen from below.
function spray(crown,rng,spec,o,d,width,roll,shade,root){
  // Remember main whorls while we still know which sprays have a real
  // connection to the trunk. Floating twig ends must not survive reduction.
  if(!crown.whorls)crown.whorls=[]
  crown.whorls.push(o.distanceToSquared(root)<.043 ? (roll>.91?2:1) : 0)
  const tile=Math.floor(rng()*4)
  const u=(tile%2)*.5,v=tile>=2?.5:0
  const t=new V(-d.z,0,d.x).normalize()
  const b=new V().crossVectors(t,d).normalize()
  t.multiplyScalar(Math.cos(roll)).addScaledVector(b,Math.sin(roll))
  const bend=(rng()-.5)*width*.3
  for(let j=0;j<3;j++){
    const f=j*.5
    const q=o.clone().addScaledVector(d,f)
    if(j===1)q.y-=width*.14
    if(j===2)q.addScaledVector(t,bend)
    for(const s of [-.5,.5]){
      const p=q.clone().addScaledVector(t,width*s*(j===2?.82:1))
      p.y=Math.max(p.y,spec.h*.035+q.y*.035)
      const normal=p.clone().sub(root).setY(0).normalize()
      normal.y=.44+.65*f+.24*s*Math.sin(roll);normal.normalize()
      const k=shade*(.43+f*.61+s*.3*Math.sin(roll))
      const ix=crown.add(p,normal,u+(s+.5)*.474+.013,v+f*.466+.017,k,spec.tint)
      if(j>0&&s>0)crown.quad(ix-3,ix-2,ix-1,ix)
    }
  }
}

function conifer(source,index){
  const spec=species[index],{r,h,layers,bare,radius}=spec
  const rng=random(633+index*197)
  const wood=buildSet(), crown=buildSet()
  const centre=growBole(source,spec,index%2?6:8,wood)
  let heading=rng()*tau
  for(let j=0;j<layers;j++){
    const whorl=(j+rng()*.46)/layers
    const level=bare+whorl*(.975-bare)
    const arms=Math.floor(5+2.4*rng()-1.9*whorl)
    const len=radius*(1.09-.16*whorl-.69*whorl**2)*(.85+rng()*.24)
    heading+=tau*(.10+.39*rng())
    for(let i=0;i<arms;i++){
      const a=heading+(i+rng()*.39)*tau/arms
      const base=centre(level+(rng()-.5)*.027)
      const pitch=spec.angle+(rng()-.49)*.74+whorl*.41-.20
      const d=axis(a).setY(pitch).multiplyScalar(len*(.76+rng()*.49))
      const light=(.85+.42*whorl)*(.69+.56*rng())
      const diameter=r*(.067+rng()*.052)
      branch(wood,base,d.clone().multiplyScalar(.88),diameter*(1-.61*whorl))
      const start=base.clone().addScaledVector(d,.031)
      const width=len*(.55+rng()*.39)
      spray(crown,rng,spec,start,d,width,(rng()-.5)*.86,light,base)
      const raised=d.clone().multiplyScalar(.85+rng()*.23)
      raised.y+=len*(.053+rng()*.18)
      spray(crown,rng,spec,start,raised,width*.76,1.15+rng()*.63,light*1.08,base)
      if(j%3!==0){
        const twig=axis(a+(i%2?-.67:.67)).setY(pitch+.34).multiplyScalar(len*.72)
        const fork=base.clone().addScaledVector(d,.32)
        if(j<layers*.61)branch(wood,fork,twig.clone().multiplyScalar(.83),diameter*.43)
        spray(crown,rng,spec,fork,twig,width*.54,.8+rng(),light,base)
      }
      // Sparse pendulous shoots at the outer tips break up the silhouette.
      if(j%2===0)continue
      const outer=axis(a+(rng()-.5)*1.33).setY(.17-1.4*rng()).multiplyScalar(.49*len)
      const o=base.clone().addScaledVector(d,.59)
      spray(crown,rng,spec,o,outer,len*(.22+rng()*.25),rng()*2.51,light*1.2,base)
    }
  }
  // Broad upper whorls taper gradually into one central leader.
  for(let i=0;i<18;i++){
    const tier=i/18,base=centre(.852+.139*tier)
    const d=axis(i*2.4).multiplyScalar(radius*(.55-.41*tier)*(.79+rng()*.32)).setY(h*(.077+.033*rng())*(1-.72*tier))
    spray(crown,rng,spec,base,d,radius*(.57-.29*tier),.52+rng()*1.33,1.12,base)
  }
  // Small broken stubs below the live crown.
  for(let i=0;i<Math.floor(bare*h*2.8);i++){
    const root=centre(.064+bare*rng())
    branch(wood,root,axis(i*2.38+rng()*.41).setY(.48-rng()*.75).multiplyScalar(r*(1.22+rng()**3*2.14)),r*.113)
  }
  const needles=crown.mesh()
  needles.userData.whorls=crown.whorls
  return [wood.mesh(),needles]
}

function broadleaf(source){
  const {data,indices}=source,wood=buildSet(),crown=buildSet(),ids=[]
  for(let i=0;i<data.length/12;i++){
    const j=i*12,leaf=data[j+11]===1
    const p=source.v(i).multiplyScalar(.575)
    if(i<9)p.y-=1.16
    // Spread and drop the tips of the lower limbs without moving their roots.
    const r=Math.hypot(p.x,p.z)
    if(r>1){
      p.y-=(r-1)*.21
      p.x*=1+.047*Math.sin(p.z*1.12+p.y*.85)
      p.z*=1+.063*Math.sin(p.x*1.23-p.y*.7)
    }
    const n=new V().fromArray(data,j+3)
    if(leaf)n.setY(n.y+.7).normalize()
    ids[i]=(leaf?crown:wood).add(p,n,data[j+6],data[j+7],data[j+8]*(.68+.03*p.y),leaf?[.64,.74,.81]:[.72,.76,.84])
  }
  for(let i=0;i<indices.length;i+=3){
    const a=indices[i],b=indices[i+1],c=indices[i+2]
    ;(data[a*12+11]?crown:wood).triangle(ids[a],ids[b],ids[c])
  }
  return [wood.mesh(),crown.mesh()]
}

// A vase-shaped street tree and spreading beech. Growing each fork first
// keeps the foliage attached even on the near side of a turning camera.
function hardwood(id){
  const beech=id===7,rng=random(384715+id*1517)
  const wood=buildSet(),crown=buildSet()
  const base=beech?2.15:3.44
  const spine=t=>new V(Math.sin(t*.54)*t*.061,t,Math.sin(t*.73)*t*.037)
  const bark=species[id].r
  const rings=[-1.7,0,.23,1.18,base,base+1.68,base+3.25,8.68,9.65]
  for(let j=0;j<rings.length;j++){
    const y=rings[j],origin=spine(Math.max(y,0)).setY(y)
    const r=bark*(j<2?1.48:j===2?1.16:Math.max(.13,1.1-.1*y))
    for(let k=0;k<=8;k++){
      const outward=axis(k*tau/8)
      const radius=r*(1+Math.sin(3*k*tau/8)*(j<3?.18:.074))
      const ix=wood.add(origin.clone().addScaledVector(outward,radius),outward,k/8,y*.676,j<2?.52:j<6?1.42:.88)
      if(k&&j)wood.quad(ix-10,ix-1,ix-9,ix)
    }
  }
  function fan(start,direction,span,pitch,lit){
    // Fold each spray around a midrib. Each tile is a photographed shoot.
    const tile=rng()<.71?(rng()<.5?1:2):(rng()<.5?0:3)
    const dir=axis(direction),side=axis(direction+Math.PI*.5)
    const drift=.25*(rng()-.5),curl=.07+rng()*.17
    const tint=beech?[.82,.84,.92]:[.83,.87,.85]
    for(let i=0;i<=2;i++){
      const t=i*.5
      const p=start.clone().addScaledVector(dir,t*span*Math.cos(pitch))
      p.y+=span*(t*Math.sin(pitch)+(i===1?curl:0))
      for(const s of [-1,1]){
        const v=p.clone().addScaledVector(side,span*(s*.56+t*drift))
        v.y+=s*drift*span
        const n=v.clone().setY(.64+.98*t).normalize()
        n.y+=.5;n.normalize()
        const light=lit*(.58+.61*t+.16*s*drift)*(.65+.044*v.y)
        const ix=crown.add(v,n,(tile%2)*.5+.25+s*.246,Math.floor(tile/2)*.5+.006+.49*t,light,tint)
        if(i&&s===1)crown.quad(ix-3,ix-2,ix-1,ix)
      }
    }
  }
  const count=beech?17:15
  for(let j=0;j<count;j++){
    const f=j/(count-1),angle=j*2.399+rng()*.43
    const y=base+f*(8.61-base)
    const reach=(beech?3.91:3.38)*(.72+.29*rng())*(1-.64*f*f)
    const o=spine(y),elbow=axis(angle).multiplyScalar(reach*.44).setY(.62+.55*rng())
    branch(wood,o,elbow,bark*(.56-.33*f),.53)
    const hub=o.clone().add(elbow)
    const bright=.86+rng()*.45
    for(const sign of [-1,1]){
      const a=angle+sign*(.45+rng()*.51)
      const twig=axis(a).multiplyScalar(reach*(.52+.18*rng())).setY(.17+.66*rng()-.21*f)
      const end=hub.clone().add(twig)
      branch(wood,hub,twig,bark*(.25-.105*f),.48)
      const span=1.35+.53*rng()-.49*f
      fan(hub,a,span*1.21,.45+.89*rng(),bright)
      fan(end.clone().addScaledVector(twig,-.29),a+sign*.6,span,.24+.71*rng(),bright)
      fan(end,a,span*.89,-.54+.9*rng()+.32*f,bright)
      if(j%3===0)fan(end,a-1.17*sign,span*.9,1.18,bright)
    }
    fan(o,angle,2.13-f*.55,1.05+.47*rng(),bright*.87)
  }
  // Fill the forks of the highest whorls. At a grazing angle, an outer
  // leaf spray can otherwise be separated from the fine twig by its mask.
  for(let j=count-6;j<count;j++){
    const fork=spine(base+j/(count-1)*(8.61-base)),angle=j*2.399+.2
    const d=axis(angle).multiplyScalar(1.19).setY(.76)
    branch(wood,fork,d,bark*.18,.39)
    fan(fork,angle,1.88,.49,.91)
    fan(fork.clone().addScaledVector(d,.55),angle+.74,1.43,.81,1.03)
  }
  return [wood.mesh(),crown.mesh()]
}


// Mountain distances still use rooted tree meshes. The inner tier keeps the
// same whorls as the full tree, dropping only the folds and small side shoots.
function build(){
  const position=[],normal=[],uv=[],color=[],indices=[]
  function point(x,y,z,nx,ny,nz,u,v,r,g,b) {
    const norm=1/Math.max(.0001,Math.hypot(nx,ny,nz))
    normal.push(nx*norm,ny*norm,nz*norm);uv.push(u,v);color.push(r,g,b)
    position.push(x,y,z)
    return position.length/3-1
  }
  function finish(){
    const g=new T.BufferGeometry()
    for(const [name,data,size] of [['position',position,3],['normal',normal,3],['color',color,3],['uv',uv,2]]){
      g.setAttribute(name,new T.Float32BufferAttribute(data,size))
    }
    g.setIndex(indices)
    return g
  }
  return {point,indices,finish}
}
function stem(b,h,r,cap,reach){
  for(const t of [0,.40,.77,1])for(let i=0;i<=5;i++){
    const x=Math.cos(i*tau/5),z=Math.sin(i*tau/5)
    const w=r*(1.02-.95*t*t),y=t===0?-cap:h*reach*t,k=.83+.27*Math.sin(t*4)
    const a=b.point(x*w,y,z*w,x,.04,z,i/5-3,y/(tau*r),k,k,k)
    if(t>0&&i)b.indices.push(a-7,a-1,a-6,a-6,a-1,a)
  }
}
function sapling(crown,spec,id){
  const b=build()
  stem(b,spec.h,spec.r*.94,1.9,.963)
  const a=crown.attributes
  const r=random(3834+id*7)
  const cuts=id===5?[0,2,3,5]:[0,1,4,5]
  const conifer=id<5, rate=id===5?.94:.60
  const last=a.position.count-(conifer?108:0)
  let next=r()
  for(let i=0;i<a.position.count;i+=6){
    next+=rate
    if(conifer){
      const anchor=crown.userData.whorls[i/6]
      if(i<last && (!anchor || anchor===1&&r()>.33))continue
    }else if(i<last&&next<1)continue
    next-=Math.floor(next)
    const spread=conifer?1.28:id===5?1.12:1.26
    let start
    for(let j=0;j<4;j++){
      const source=i+cuts[j],other=i+cuts[j^1]
      const move=(spread-1)*.5
      const x=a.position.getX(source),y=a.position.getY(source),z=a.position.getZ(source)
      const brightness=conifer?1.09:1.03
      const n=b.point(x+(x-a.position.getX(other))*move,
        y+(y-a.position.getY(other))*move,z+(z-a.position.getZ(other))*move,
        a.normal.getX(source),a.normal.getY(source),a.normal.getZ(source),
        a.uv.getX(source),a.uv.getY(source),
        a.color.getX(source)*brightness,a.color.getY(source)*brightness,a.color.getZ(source)*brightness)
      if(j===0)start=n
    }
    b.indices.push(start,start+1,start+2,start+2,start+1,start+3)
  }
  return b.finish()
}

function clump(id,count){
  const g=buildSet(),rng=random(38412+id)
  const blades=count??[4,6,8,10,10][id],rings=[1,1,3,2,2][id]
  for(let j=0;j<blades;j++){
    const angle=j*2.4+rng()*.48,dir=axis(angle),side=axis(angle+Math.PI/2)
    const scale=.63+rng()*.57
    const width=[.327,.41,.16,.48,.61][id]*scale
    const lean=rng()*.13,dx=id===0?(rng()-.5)*.63:0
    for(let i=0;i<=rings;i++){
      const t=i/rings
      const reach=id===0?.042+.42*j/blades+t*.08:id===1?.04+.17*j/blades+t*.26:id===2?.92*t*t:id===3?.14+t*.41:.25+t*.21
      const lift=(id===2?1.78*t-1.08*t*t:t)*scale
      const normal=dir.clone().setY(id===0?2.1:.55+t).normalize()
      for(const sign of [-1,1]){
        const p=dir.clone().multiplyScalar(reach).setY(lift-.095)
        p.addScaledVector(side,sign*width+dx)
        p.y+=sign*lean*width
        const u=(sign+1)*.5
        const ix=id===0 ? g.add(p,normal,[u,.13+.87*u,u*.79,.12+u*.74,u][j],.037+t*(.91-.038*j),.41+.91*t)
          :id===1 ? g.add(p,normal,.012+.48*(u+j%2),t,.42+.67*t)
          :id===2 ? g.add(p,normal,u,t,.32+.72*t)
          :g.add(p,normal,.005+(j%2)*.5+u*.49,.005+(j%4<2?.5:0)+t*.49,.32+.72*t)
        if(sign===1&&i)g.quad(ix-3,ix-2,ix-1,ix)
      }
    }
  }
  return g.mesh()
}

// Narrow, arcing blades of susuki with a pale seed panicle. They stay
// readable next to the farm fence even at very low grazing angles.
function susuki(){
  const g=buildSet(),rng=random(62916)
  for(let j=0;j<12;j++){
    const angle=j*2.399+.61*rng(),dir=axis(angle),side=axis(angle+Math.PI/2)
    const plume=j===1||j===6
    const rise=plume?1+.19*rng():.45+.52*rng()
    const curvature=plume?.24:.31+.56*rng()
    const color=plume?[.31,.28,.11]:j%4?[.15,.21,.043]:[.32,.29,.082]
    const normal=dir.clone().setY(.96).normalize()
    const root=dir.clone().multiplyScalar(.18*rng()).setY(-.065)
    for(let i=0;i<=4;i++){
      const t=i/4
      const q=root.clone().addScaledVector(dir,curvature*t*t*.69)
      q.y+=rise*t-(plume?0:curvature*.48*t*t*t*t)
      const w=plume?.0028:.009*(1-t*t)+.0006
      for(const sign of [-1,1]){
        const v=q.clone().addScaledVector(side,w*sign)
        const ix=g.add(v,normal,0,t,.45+.61*t,plume&&i===4?[.64,.45,.19]:color)
        if(i&&sign===1)g.quad(ix-3,ix-2,ix-1,ix)
      }
      if(plume&&i===4){
        for(let k=0;k<14;k++){
          const f=axis(k*2.4),pale=[.65,.55,.28]
          const r=q.clone().addScaledVector(dir,-.046*k/14)
          r.y-=.009*k
          const tip=r.clone().addScaledVector(f,.008+k*.002).addScaledVector(dir,.019)
          tip.y+=.047+.033*rng()
          const ix=g.add(r.clone().addScaledVector(f,-.0025),normal,0,1,.87,pale)
          g.add(tip,normal,0,1,1.04,pale)
          g.add(r.clone().addScaledVector(f,.0035),normal,0,1,1,pale)
          g.triangle(ix,ix+1,ix+2)
        }
      }
    }
  }
  return g.mesh()
}

function goldenrod(){
  const g=buildSet(),rng=random(267)
  for(let j=0;j<6;j++){
    const a=j*2.4,side=axis(a),normal=axis(a+Math.PI/2)
    const stem=side.clone().multiplyScalar(.06+.2*rng()).setY(.52+.51*rng())
    const color=[.09,.19,.025]
    for(const t of [0,1])for(const s of [-1,1]){
      const p=stem.clone().multiplyScalar(t).addScaledVector(normal,s*.005)
      p.y-=.02
      const i=g.add(p,side,0,t,1,color)
      if(t&&s===1)g.quad(i-3,i-2,i-1,i)
    }
    for(let k=0;k<5;k++){
      const o=stem.clone().addScaledVector(axis(k*2.38),rng()*.073)
      o.y-=.033*k
      const n=axis(k*2.38).setY(.71).normalize()
      const center=g.add(o,n,0,1,1,[.65,.29,.016])
      for(let u=0;u<5;u++){
        const theta=tau*u/5
        const p=o.clone().addScaledVector(axis(theta),.021+rng()*.017)
        p.y+=.026*rng()
        g.add(p,n,0,1,.8+rng()*.5,[1.14,.59,.015])
        g.triangle(center,center+u+1,center+(u+1)%5+1)
      }
    }
  }
  return g.mesh()
}

// Folded fans are rooted on the same branches at both mesh levels. Tag bark
// in UV space so a species, its limbs and needles share a single draw call.
async function growTrees() {
  const [pine,spruce,maple]=await Promise.all(['NativePineA','NativeSpruceA','Rounded'].map(readTree))
  return species.map((spec,i)=>{
    const [wood,crown]=i>5?hardwood(i):i===5?broadleaf(maple):conifer(i%2?spruce:pine,i)
    shadeCrown(wood,crown)
    const uv=wood.attributes.uv
    for(let j=0;j<uv.count;j++)uv.setX(j,uv.getX(j)-3)
    const full=mergeGeometries([wood,crown])
    const stand=sapling(crown,spec,i)
    wood.dispose();crown.dispose()
    return {full,stand}
  })
}

const saturate=k=>Math.max(0,Math.min(1,k))
function smooth(a,b,x) {const t=saturate((x-a)/(b-a)); return t*t*(3-2*t)}
const patchKey=(i,j)=>i*4096+j
const gridKey=(x,z,size)=>patchKey(Math.floor(x/size),Math.floor(z/size))
const levels={near:[22,43,7], stand:[48,88,13]}
const fadeSource=`
  uniform float floraTime;
  uniform vec2 groveEye,groveLead;
  uniform float windPressure,groveRange,groveFarScale,groveMobile;
  varying float groveFade,groveSeed;
  ${windSource}
  float forestDetailDistance(vec2 p){return min(length(groveEye-p),length(groveLead-p)+6.);}
  float phaseOffset(vec2 p) {return fract(dot(p,vec2(.1347,.2931)));}
  float standBlend(float r,float seed) {return smoothstep(${levels.stand[0]}.,${levels.stand[1]}.,r-seed*${levels.stand[2]}.);}
  float nearBlend(float r,float seed) {return smoothstep(${levels.near[0]}.,${levels.near[1]}.,r-seed*${levels.near[2]}.);}
`
const outwardNormal=T.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;','')

// The depth pass samples the same wind and transition. The primary and
// secondary patterns are complementary, with a small overlap in the tips.
function liveMaterial(maps, mode, uniforms, depth=false) {
  const {map,bark}=maps
  const full=mode==='full',tree=full||mode==='stand',grass=mode==='grass'||mode==='meadow'
  const setup={map,side:T.DoubleSide,alphaTest:map ? .32 : 0}
  const material=depth?new T.MeshDepthMaterial({...setup,depthPacking:T.RGBADepthPacking})
    :new T.MeshLambertMaterial({...setup,vertexColors:true})
  material.customProgramCacheKey=()=> 'flowrev.forest.5.'+mode+'.'+depth
  material.name='FLOWREV / '+mode+(depth?' (sun)':'')
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms)
    if(tree)shader.uniforms.groveBark={value:bark}
    shader.vertexShader=fadeSource+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec3 base=instanceMatrix[3].xyz;
      vec2 across=instanceMatrix[0].xz;
      vec2 ahead=instanceMatrix[2].xz;
      float eyeDistance=${tree?'forestDetailDistance(base.xz)':'length(groveEye-base.xz)'}/groveRange;
      float shift=phaseOffset(base.xz);groveSeed=shift;
      ${grass?`
        vec2 cell=vec2(step(.5,shift),step(.5,fract(shift*2.)));
        vMapUv=.5*cell+.5*(.006+.988*uv);
      `:''}
      float stemHeight=max(0.,position.y*instanceMatrix[1].y);
      vec2 breeze=windAt(base.xz);
      float wobble=floraTime*3.2-dot(base.xz,vec2(.17,.21));
      vec2 drift;
      ${tree?`
        float nearWeight=nearBlend(eyeDistance,shift);
        groveFade=${full?'1.-nearWeight':'mix(nearWeight-standBlend(eyeDistance,shift),1.-smoothstep(16.,30.,eyeDistance*groveRange),groveMobile)'};
        vec2 reach=across*position.x+ahead*position.z;
        float flex=smoothstep(.29,3.11,length(reach))*smoothstep(.36,1.85,stemHeight);
        float gust=sin(wobble-.51*dot(reach,vec2(.95,.68))+.32*stemHeight);
        drift=breeze*(.018*stemHeight*smoothstep(.55,10.,stemHeight));
        drift+=vec2(.052,.028)*flex*gust;
        transformed.y+=.047*gust*flex/instanceMatrix[1].y;
        ${full?`
          float detail=sin(wobble*2.49+stemHeight*2.1+dot(reach,vec2(2.13,1.9)));
          drift+=flex*windPressure*vec2(.019,-.013)*detail;`:''}
      `:`
        float waving=sin(1.74*wobble+stemHeight*3.+position.x*2.12);
        drift=(breeze+.21*vec2(.87,.55)*waving)*stemHeight*${mode==='brush'?'.073':'.196'}*smoothstep(0.,.65,position.y);
        float fade= smoothstep(${({grass:'30.,52.', meadow:'58.,116.', fern:'26.,42.', brush:'59.,86.', flower:'17.,29.',blades:'11.,18.'})[mode]},eyeDistance-shift*5.);
        ${mode==='meadow'?'fade=max(fade,.82*(1.-smoothstep(11.,37.,eyeDistance)));':''}
        groveFade=1.-fade;
        transformed.y-=(.13+max(0.,position.y))*fade;
      `}
      transformed.x+=dot(drift,across)/max(.0001,dot(across,across));
      transformed.z+=dot(drift,ahead)/max(.0001,dot(ahead,ahead));
    `)
    shader.fragmentShader='varying float groveFade,groveSeed;\n'+(tree?'uniform sampler2D groveBark;\n':'')+shader.fragmentShader
    if(tree)shader.fragmentShader=shader.fragmentShader.replace('#include <alphatest_fragment>',`
      float coverage=min(1.,groveFade*1.75);
      if(coverage<=.0)discard;
      float cut=${full?'.35':'.27'};
      if(coverage<1.){
        float noise=groveSeed;
        cut+=(1.-coverage)*(.77+.11*noise);
      }
      if(diffuseColor.a<cut)discard;
    `)
    if(depth){
      if(full)shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',
        'if(vMapUv.x>=0.)diffuseColor.a*=texture2D(map,vMapUv).a;')
      return
    }
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',outwardNormal)
    if(map)shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      ${tree?`
      if(vMapUv.x<0.){
        diffuseColor.rgb*=texture2D(groveBark,vMapUv+vec2(3.,0.)).rgb*1.15;
      }else{`:''}
        vec4 scan=texture2D(map,vMapUv,${grass?'.23':tree?'.17':'.22'});
        diffuseColor*=scan;
        float lum=dot(diffuseColor.rgb,vec3(.26,.61,.13));
        diffuseColor.rgb=mix(vec3(lum),diffuseColor.rgb,${grass?'.70':'.75'});
        diffuseColor.rgb=diffuseColor.rgb/(1.+.44*lum)+vec3(.002,.003,.002);
      ${tree?'}':''}
    `)
    shader.fragmentShader=shader.fragmentShader.replace('#include <shadowmap_pars_fragment>',
      '#include <shadowmap_pars_fragment>\n#include <shadowmask_pars_fragment>')
    shader.fragmentShader='uniform vec3 floraSunDirection,floraSunTint;uniform float floraSunPower;\n'+shader.fragmentShader
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      float leaf=${tree?'step(0.,vMapUv.x)':mode==='blades'?'.92':'1.'};
      vec3 sunView=normalize(mat3(viewMatrix)*floraSunDirection);
      float lightFront=dot(normal,sunView);
      float uphill=clamp(normal.y*.3+.7,0.,1.);
      vec3 eyeDir=normalize(vViewPosition);
      float rim=pow(1.-abs(dot(normal,eyeDir)),2.);
      float transmit=pow(max(0.,-lightFront),1.32)*(.48+.52*rim);
      float sheen=pow(max(0.,dot(normal,((eyeDir+sunView)*inversesqrt(max(.0001,dot(eyeDir+sunView,eyeDir+sunView)))))),13.)*max(0.,lightFront);
      float directMask=floraSunPower>0.03?getShadowMask():0.;
      outgoingLight+=diffuseColor.rgb*(.15+.11*leaf)*uphill;
      outgoingLight+=floraSunTint*floraSunPower*directMask*(diffuseColor.rgb*(.48*transmit*leaf+.11*max(0.,lightFront))+.023*sheen*leaf);
      #include <opaque_fragment>
    `)
    if(!tree&&map)shader.fragmentShader=shader.fragmentShader.replace('#include <alphatest_fragment>',
      'if(diffuseColor.a*groveFade<'+(grass?'.29':'.327')+')discard;')
  }
  return material
}

// Prelit orthographic views of the Morax species. Only this layer is used
// when rendering a lightweight reflection. No changes to main-camera LOD.
function distantMaterial(map,uniforms) {
  const mat=new T.MeshBasicMaterial({map,alphaTest:.31,side:T.DoubleSide})
  mat.name='FLOWREV / wooded hills'
  mat.customProgramCacheKey=()=> 'flowrev.wooded.hills.6'
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms)
    shader.vertexShader=fadeSource+`
      attribute vec4 standFoot, standShape;
      attribute vec3 standTint;
      uniform float groveProbe;
      varying vec3 distantTint;
      uniform vec3 floraSunDirection;uniform float floraSunPower;
    `+shader.vertexShader.replace('#include <begin_vertex>',`
      vec3 root=standFoot.xyz;
      float r=length(groveEye-root.xz),lod=forestDetailDistance(root.xz),stagger=phaseOffset(root.xz);
      groveFade=max(groveProbe,mix(standBlend(lod/groveRange,stagger),smoothstep(15.,27.,lod),groveMobile));
      groveFade*=1.-smoothstep((1040.+stagger*115.)*groveFarScale,(1240.+stagger*115.)*groveFarScale,r);
      // All cards face the stable world anchor, not the current camera heading.
      vec2 toward=groveEye-root.xz;
      vec2 right=normalize(vec2(toward.y,-toward.x)+vec2(.00001,.0));
      float y=position.y*standShape.y;
      vec3 transformed=root;
      if(groveFade>.0){
        transformed.xz+=right*(position.x*standShape.x);
        transformed.xz+=max(0.,y)*.018*windAt(root.xz);
        transformed.y+=y;
      }
      vMapUv=vec2(standShape.z,standShape.w)+vec2(.002,.004)+vec2(uv.x*.246,uv.y*.325);
      float sideLight=dot(right,floraSunDirection.xz)*(uv.x-.5)*1.9;
      float crownLight=(.19+sideLight*.22)*smoothstep(.18,.96,uv.y);
      distantTint=standTint*(1.12+floraSunPower*crownLight);
    `)
    shader.fragmentShader='varying float groveFade;\nvarying vec3 distantTint;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        if(groveFade<=.0)discard;
        diffuseColor*=texture2D(map,vMapUv,.28);
        diffuseColor.rgb*=distantTint;
      `).replace('#include <alphatest_fragment>','if(diffuseColor.a<.34+1.1*(1.-min(1.,groveFade*1.55)))discard;')
  }
  return mat
}

function gridPush(map,id,tree) {
  let list=map.get(id)
  if(!list)map.set(id,list=[])
  list.push(tree)
}

function farCells(root,groves,map,uniforms) {
  const material=distantMaterial(map,uniforms)
  const quads=[]
  for(const trees of groves.values()){
    const geo=new T.InstancedBufferGeometry(),bounds=new T.Box3(),p=new V()
    geo.setIndex([0,2,1,1,2,3])
    geo.setAttribute('position',new T.Float32BufferAttribute([-.5,-.146,0,.5,-.146,0,-.5,1.092,0,.5,1.092,0],3))
    geo.setAttribute('uv',new T.Float32BufferAttribute([0,0,1,0,0,1,1,1],2))
    const feet=new Float32Array(4*trees.length),shape=new Float32Array(4*trees.length),rgb=new Float32Array(3*trees.length)
    for(let i=0;i<trees.length;i++){
      const t=trees[i],s=species[t.id],h=s.h*t.h,w=s.width*t.w*(t.id<5?1.13:1.04)
      const frame=Math.min(t.id,5)*2+(t.a>Math.PI?1:0)
      feet.set([t.x,t.y,t.z,0],i*4)
      shape.set([w,h,(frame%4)*.25,1-(1+Math.floor(frame/4))/3],i*4)
      const scale=t.id<5?1.08:1.17
      rgb.set([t.r*scale,t.g*scale,t.b*scale],i*3)
      bounds.expandByPoint(p.set(t.x-w*.55,t.y-.16*h,t.z-w*.55))
      bounds.expandByPoint(p.set(t.x+w*.55,t.y+1.12*h,t.z+w*.55))
    }
    geo.setAttribute('standFoot',new T.InstancedBufferAttribute(feet,4))
    geo.setAttribute('standShape',new T.InstancedBufferAttribute(shape,4))
    geo.setAttribute('standTint',new T.InstancedBufferAttribute(rgb,3))
    geo.instanceCount=trees.length
    geo.boundingSphere=bounds.getBoundingSphere(new T.Sphere())
    const mesh=new T.Mesh(geo,material)
    mesh.matrixAutoUpdate=false
    mesh.name='FLOWREV / ridge'
    mesh.layers.enable(1)
    mesh.renderOrder=2
    root.add(mesh)
    quads.push(mesh)
  }
  return quads
}


function coverField(){
  // One linear-channel terrain mask, including the approach to each trunk.
  // Paths and uneven ground sample the same coordinates as the forest.
  const n=1536,k=n/2560
  const pixels=new Uint8Array(n*n).fill(255)
  const map=new T.DataTexture(pixels,n,n,T.RedFormat,T.UnsignedByteType)
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=true
  map.name='FLOWREV / projected crown occlusion'
  return {
    map,
    darken(x,z,r){
      const cx=(x+1280)*k-.5,cy=(z+1280)*k-.5
      const extent=k*r,inv=1/(extent*extent)
      for(let i=Math.ceil(cy-extent);i<=cy+extent;i++){
        const yy=(i-cy)*(i-cy)*inv
        for(let j=Math.ceil(cx-extent);j<=cx+extent;j++){
          const d2=yy+(j-cx)*(j-cx)*inv
          if(d2>=1)continue
          const a=i*n+j
          const f=1-d2
          pixels[a]=Math.max(86,Math.round(pixels[a]*(1-.36*f*f-.25*Math.exp(-21*d2))))
        }
      }
    },
    sample(x,z){
      return pixels[Math.floor((1280+z)*k)*n+Math.floor((1280+x)*k)]/255||1
    }
  }
}

function scatter(world,shade,stats) {
  const nearBy=new Map(),hills=new Map()
  const step=6.44
  const {sin,cos}=Math
  for(let i=-210;i<210;i++)for(let j=-210;j<210;j++){
    const rng=random(83293+Math.imul(i,17478421)+Math.imul(j,593806151))
    const x=step*(i+.18+rng()*.64),z=step*(j+.18+rng()*.64)
    if(biome(x,z))continue
    const site=world.info(x,z),d=site.distance-site.width
    const field=site.zone==='fields',pass=site.zone==='pass',mill=site.zone==='mill'
    const fieldSpill=48+13*sin(x*.017-z*.041)+11*cos(z*.062+x*.009)
    const breakUp=sin(.041*x+.024*z+sin(z*.081))+.62*cos(.032*z-.073*x)
    const moisture=sin(.029*z+.011*x+cos(x*.102))+.6*cos(.055*x-.072*z)
    const remote=smooth(90,295,d)
    let density=mill?.96:field?.67:pass?.72:.88
    density+=.116*breakUp-.09*remote
    if(site.zone==='cedars')density*=.90
    if(site.zone==='town')density*=.12
    if(pass)density*=.14+.86*smooth(12,34+11*breakUp,d)
    if(field && d<fieldSpill){
      const island=breakUp>1.32 && moisture>.5 && d>17
      density*=island?.86:.007
    }
    if(d<2.5 || rng()>density)continue
    const mixBroad=field?.54:mill?.17:pass?.27:.25
    const broad=rng()<mixBroad+.19*moisture
    const young=rng()<(mill?.09:pass?.17:.10)
    const t=rng()
    let id=broad?(t<.33?5:t<.63?6:7):young?2:t<.25?1:t<.35?3:t<.62?0:4
    if(d<12 && !field&&!pass&&!young && rng()<.53)id=rng()<.54?4:0
    const spec=species[id]
    const r=.82+.3*rng()+.066*breakUp
    const h=r*(field&&!remote?.88:1)*(mill||!field&&!pass?1.105:1)*(.94+.049*moisture)
    const w=r*(id>=5?1.08:1.055)*(.92+.24*rng())
    const radius=(spec.radius??4.3)*w
    const margin=Math.max(2.4,(id<5?.51:.79)*radius+1)
    if(d<margin||!world.clear(x,z,margin))continue
    const y=site.height
    if(!Number.isFinite(y))continue
    const light=(.83+.44*rng())*(1+.084*moisture)
    const cool=sin(x*.047+cos(z*.15))+cos(z*.064-x*.036)
    const color=rng()+cool*.12
    const warmth=id<5?.84+.21*rng():color<.08?1.87:color<.32?1.41:.9+.32*rng()
    const tree={
      x,y:y-.09,z,id,w,h,a:tau*rng(),
      r:light*warmth,g:light*(id<5?1.04:warmth>1.65?.91:1.02),
      b:light*(id<5?1.32+.092*cool:warmth>1.2?.86:1.20+.105*cool),
    }
    if(d<=25)world.addCollider(x,z,w*spec.r*1.08)
    gridPush(nearBy,gridKey(x,z,32),tree)
    gridPush(hills,gridKey(x,z,256),tree)
    shade.darken(x,z,radius*1.65)
    stats.trees++
    if(id<5)stats.conifers++
    if(d<=25)stats.colliders++
  }
  shade.map.needsUpdate=true
  return {nearBy,hills}
}

// Batched pools contain a bounded number of matrices. Update only the
// occupied prefixes, without replacing any GPU buffers while driving.
function batchFactory(group,uniforms,stats) {
  return (name,geo,map,bark,mode,max,cast=false)=>{
    const props={map,bark}
    const material=liveMaterial(props,mode,uniforms)
    const mesh=new T.InstancedMesh(geo,material,max)
    mesh.matrixAutoUpdate=false
    mesh.name='FLOWREV / '+name
    mesh.setColorAt(0,new T.Color())
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.instanceColor.setUsage(T.DynamicDrawUsage)
    mesh.castShadow=cast; mesh.receiveShadow=true
    mesh.visible=false;mesh.count=0
    mesh.frustumCulled=false
    if(cast)mesh.customDepthMaterial=liveMaterial(props,mode,uniforms,true)
    const mat=mesh.instanceMatrix.array,col=mesh.instanceColor.array
    group.add(mesh)
    return {
      mesh,
      push(x,y,z,cos,sin,h,r,g,b,slopeX=0,slopeZ=0){
        if(mesh.count>=max){stats.poolExhausted++;stats.poolOverflow[name]=(stats.poolOverflow[name]||0)+1;return}
        const i=mesh.count++,p=i*16,q=i*3
        mat[p]=cos;mat[p+2]=-sin;mat[p+5]=h;mat[p+8]=sin;mat[p+10]=cos
        mat[p+1]=cos*slopeX-sin*slopeZ;mat[p+9]=sin*slopeX+cos*slopeZ
        mat[p+12]=x;mat[p+13]=y;mat[p+14]=z
        col[q]=r;col[q+1]=g;col[q+2]=b
      },
      upload(){
        mesh.visible=mesh.count>0
        if(mesh.visible)for(const a of [mesh.instanceMatrix,mesh.instanceColor]){
          a.clearUpdateRanges();a.addUpdateRange(0,mesh.count*a.itemSize);a.needsUpdate=true
        }
      },
    }
  }
}

// A conservative wedge rejects unseen medium trees. Keep caps for
// multiple metres of travel and a quick steering or view change.
function inView(dx,dz,view,pad) {
  const forward=dx*view.x+dz*view.z
  const side=Math.abs(dx*view.z-dz*view.x)
  return forward+pad>side*view.tangent
}
function closeForest(nearBy,models,batch,maps,stats,mobile=false) {
  const sets=species.map((s,id)=>{
    const leaf=id>=5?maps.leaves:maps.needles
    const bark=id%2?maps.wood:maps.fir
    return {
      full:batch(s.name,models[id].full,leaf,bark,'full',880,true),
      medium:batch(s.name+' / stand',models[id].stand,leaf,bark,'stand',2900)
    }
  })
  const near=levels.near,med=levels.stand
  return (x,z,view,range=1)=>{
    for(const s of sets)s.full.mesh.count=s.medium.mesh.count=0
    const radius=mobile?42:(med[1]+med[2])*range+view.reach+8
    const imin=Math.floor((x-radius)/32),imax=Math.floor((x+radius)/32)
    const jmin=Math.floor((z-radius)/32),jmax=Math.floor((z+radius)/32)
    for(let i=imin;i<=imax;i++)for(let j=jmin;j<=jmax;j++){
      const list=nearBy.get(patchKey(i,j))
      if(!list)continue
      for(const t of list) {
        const dx=t.x-x,dz=t.z-z,dist=Math.min(Math.hypot(dx,dz),Math.hypot(t.x-view.x,t.z-view.z)+6),d2=dist*dist
        // Retain nearby shadow casters and a generous margin around the view.
        if(dx*dx+dz*dz>38**2 && dx*view.fx+dz*view.fz<-.35*Math.hypot(dx,dz)-12)continue
        const q=t.x*.1347+t.z*.2931,seed=q-Math.floor(q)
        if(d2>((med[1]+med[2]*seed)*range+4.5)**2)continue
        const set=sets[t.id],cos=Math.cos(t.a)*t.w,sin=Math.sin(t.a)*t.w
        if(!mobile&&d2<((near[1]+near[2]*seed)*range+4.5)**2)
          set.full.push(t.x,t.y,t.z,cos,sin,t.h,t.r,t.g,t.b)
        if(mobile?d2<36**2:d2>(Math.max(0,(near[0]+near[2]*seed)*range-4.5))**2)
          set.medium.push(t.x,t.y,t.z,cos,sin,t.h,t.r,t.g,t.b)
      }
    }
    stats.near=stats.medium=0
    for(const s of sets){
      stats.near+=s.full.mesh.count
      stats.medium+=s.medium.mesh.count
      s.full.upload();s.medium.upload()
    }
  }
}


// Two deterministic tile rings. Spend a few cells per frame beyond the fade
// zone, refill synchronously only on an actual jump. Each tuft is rooted
// once, so changing direction cannot move grass to another patch.
function meadowBlades(){
  const mesh=buildSet(),r=random(341186)
  for(let i=0;i<7;i++){
    const a=i*2.39996+r()*.67,dir=axis(a)
    const spread=axis(a+Math.PI*.5)
    const root=dir.clone().multiplyScalar(.06+.23*r()).setY(-.11)
    const h=.63+.76*r(),bend=.18+.28*r()
    const width=.006+.008*r()
    const n=dir.clone().setY(.75).normalize()
    const rgb=i%4===0?[.34,.32,.102]:[.173,.274,.075]
    let first
    for(let j=0;j<=2;j++){
      const t=j*.5
      const p=root.clone().addScaledVector(dir,t*t*bend)
      p.y+=t*h-.09*t*t
      const ix=mesh.add(p.clone().addScaledVector(spread,-width*(1-t*t)),n,0,t,.32+.73*t,rgb)
      if(j<2)mesh.add(p.clone().addScaledVector(spread,width*(1-t*t)),n,1,t,.32+.96*t,rgb)
      if(j===0)first=ix
      if(j===1) mesh.quad(first,first+1,ix,ix+1)
      if(j===2) mesh.triangle(ix-2,ix-1,ix)
    }
  }
  return mesh.mesh()
}
function groundCover(world,shade,batch,maps,stats,mobile=false) {
  const meadow=buildSet()
  for(let k=0;k<2;k++)for(let y=0;y<=1;y++)for(const sign of [-1,1]){
    const p=new V(k?0:sign*.5,y-.19,k?sign*.5:0)
    const j=meadow.add(p,new V(0,1,0),.5+.494*sign,.006+.988*y,.39+.71*y)
    if(y&&sign===1)meadow.quad(j-3,j-2,j-1,j)
  }
  const grassFuzz=buildSet()
  for(let k=0;k<3;k++){
    const a=k*2.14,dir=axis(a),side=axis(a+Math.PI*.5)
    for(const t of [0,1])for(const s of [-1,1]){
      const p=dir.clone().multiplyScalar(.16+t*.15).addScaledVector(side,s*.54)
      p.y=-.166+t*(.94-.09*k+.09*s)
      const n=dir.clone().setY(1.6+.2*t).normalize()
      const i=grassFuzz.add(p,n,.5+s*.494,.006+.988*t,.59+.67*t)
      if(t&&s===1)grassFuzz.quad(i-3,i-2,i-1,i)
    }
  }
  const sets=[
    batch('Fine verge',grassFuzz.mesh(),maps.grass,null,'grass',34000),
    batch('Broadleaf dock',clump(1,5),maps.broad,null,'fern',4100),
    batch('Bracken',clump(2,6),maps.fern,null,'fern',2450),
    batch('Hawthorn',clump(3,8),maps.leaves,null,'brush',2840,true),
    batch('Wildflower spikes',goldenrod(),null,null,'flower',950),
    batch('Tussocks',susuki(),null,null,'flower',1350),
    batch('Pasture',meadow.mesh(),maps.grass,null,'meadow',30000),
    batch('Individual blades',meadowBlades(),null,null,'blades',9200)
  ]
  const cutoff=[63,60,60,105,44,44,129]
  // Keep active arrays at fixed capacity during the drive. Separate large
  // blades from ground cover, as their useful distances differ considerably.
  function ring(tile,samples,reach,preload,coarse) {
    const cells=new Map(),spare=[],queue=[]
    let oldI,oldJ,oldLeadI,oldLeadJ
    function seed(i,j) {
      const id=patchKey(i,j)
      let block=cells.get(id)
      if(block)return block
      block=spare.pop()||{a:new Float32Array(coarse?3072:8320)}
      const rng=random((coarse?18277:98263)+Math.imul(i,47239123)+Math.imul(j,8563987))
      let n=0
      let slopeX=0,slopeZ=0
      const place=(kind,x,y,z,w,h,r,g,b)=>{
        const angle=rng()*tau
        const a=block.a
        if(n+12>a.length){stats.poolExhausted++;stats.poolOverflow.tile=(stats.poolOverflow.tile||0)+1;return}
        a[n++]=kind;a[n++]=x;a[n++]=y;a[n++]=z
        a[n++]=w*Math.cos(angle);a[n++]=w*Math.sin(angle);a[n++]=h
        a[n++]=r;a[n++]=g;a[n++]=b
        a[n++]=slopeX;a[n++]=slopeZ
      }
      for(let u=0;u<samples;u++)for(let v=0;v<samples;v++){
        const x=(i+(u+rng())/samples)*tile,z=(j+(v+rng())/samples)*tile
        const info=world.info(x,z)
        const d=info.distance-info.width
        // Keep the full width of grass patches and seed heads off every road,
        // including wider roads crossing at junctions.
        if((biome(x,z)&&biome(x,z)!=='coast')||!world.roadClear(x,z,4.5)||!Number.isFinite(info.height))continue
        const y=info.height-.019-.097*(1-smooth(.05,2.7,d))
        const open=info.zone==='fields',high=info.zone==='pass'
        const veil=.44+.27*Math.sin(x*.51+Math.cos(z*.46))+.29*Math.cos(z*.35-x*.36)
        const gust=.5+.32*Math.sin(.21*z+.158*x)+.18*Math.cos(.32*x+.085*z)
        const light=shade.sample(x,z)
        const sun=light*(.83+.46*rng())
        const dry=.48*gust+.18*veil+(open?.26:high?-.175:.04)
        const bed=.45*veil+.25*gust+.24*Math.sin(x*.138+z*.236+Math.cos(.41*z-.17*x))+.24*rng()
        if(coarse) {
          if(!open&&!high&&d>3.3&&veil>.35&&rng()<.24&&world.clear(x,z,1.45)){
            const height=.66+1.85*rng()*veil
            place(3,x,y,z,.93+height*.54,height,sun*.89,sun*.97,sun*.88)
          }
          if(bed>.35&&rng()<(open?.79:high?.68:.39)&&world.clear(x,z,1.04)){
            const h=(open?.43:high?.34:.22)*(.54+.64*bed+.33*rng())
            slopeX=world.height(x+1,z)-info.height
            slopeZ=world.height(x,z+1)-info.height
            const scale=Math.max(0,1-.75*Math.hypot(slopeX,slopeZ))
            if(scale>.4)place(6,x,y,z,(2.21+1.15*rng())*scale,h*scale,sun*(.61+.61*dry),sun*(.83+.18*dry),sun*(.71-.15*dry))
            slopeX=slopeZ=0
          }
          continue
        }
        if(!world.clear(x,z,.14))continue
        const side=smooth(.23,1.52,d)
        const h=(.16+.23*rng()+.32*bed)*(open?1.03:high?.86:.87)*(.68+.32*side)
        const w=Math.min(d*1.27,(.72+.67*rng())*(.72+.28*side))
        if(rng()<.39+.81*bed)place(0,x,y,z,w,h,sun*(.63+.66*dry),sun*(.81+.13*dry),sun*(.78-.24*dry))
        const t=rng()
        if(d>.53&&t<.037+.11*veil+.14*(1-side)){
          const rust=(dry>.47&&t<.062)
          place(1,x,y,z,.37+.37*rng(),.135+.29*rng(),sun*(rust?1.42:.84),sun*(rust?.73:.87),sun*(rust?.32:.61))
        }else if(d>.85&&!open&&!high&&t>.948&&veil>.11){
          place(2,x,y,z,.47+.46*rng(),.32+.48*rng(),sun*2.46,sun*1.90,sun*1.38)
        }else if(t>.982&&d>.55&&veil>.53){
          place(4,x,y,z,.37+.31*rng(),h+.27*rng(),sun*1.17,sun*1.19,sun*.91)
        }else if(t>.942&&d>.7&&gust>.64){
          place(5,x,y,z,.54+.45*rng(),h+.35*rng(),sun*.98,sun,sun*.82)
        }
      }
      block.i=i;block.j=j;block.n=n
      cells.set(id,block)
      return block
    }
    const loadRadius=mobile?Math.min(preload,46):preload
    const spread=Math.ceil(loadRadius/tile)
    function prefetch(x,z,lx=x,lz=z){
      const a=Math.floor(x/tile),b=Math.floor(z/tile),c=Math.floor(lx/tile),d=Math.floor(lz/tile)
      if(oldI!==a||oldJ!==b||oldLeadI!==c||oldLeadJ!==d){
        oldI=a;oldJ=b;oldLeadI=c;oldLeadJ=d;queue.length=0
        for(const [key,block] of cells)if((Math.abs(block.i-a)>spread||Math.abs(block.j-b)>spread)&&(Math.abs(block.i-c)>spread||Math.abs(block.j-d)>spread)){
          cells.delete(key);spare.push(block)
        }
        for(let i=Math.min(a,c)-spread;i<=Math.max(a,c)+spread;i++)for(let j=Math.min(b,d)-spread;j<=Math.max(b,d)+spread;j++){
          const cx=(i+.5)*tile,cz=(j+.5)*tile,d2=Math.min((cx-x)**2+(cz-z)**2,.76*((cx-lx)**2+(cz-lz)**2))
          if(d2<loadRadius*loadRadius&&!cells.has(patchKey(i,j)))queue.push({i,j,d2})
        }
        queue.sort((a,b)=>b.d2-a.d2)
      }
      let budget=mobile?1:coarse?12:10
      const deadline=mobile?performance.now()+2:Infinity
      while(budget&&queue.length&&performance.now()<deadline){
        const c=queue.pop()
        if(!cells.has(patchKey(c.i,c.j))){seed(c.i,c.j);budget--}
      }
    }
    function fill(x,z,view,range=1) {
      const span=reach*range
      for(let i=Math.floor((x-span)/tile);i<=Math.floor((x+span)/tile);i++)
      for(let j=Math.floor((z-span)/tile);j<=Math.floor((z+span)/tile);j++){
        const dx=(i+.5)*tile-x,dz=(j+.5)*tile-z
        if(dx*dx+dz*dz>(span+.71*tile)**2)continue
        // On phones, fill only prefetched tiles. Seeding a whole ring here
        // would block the render frame when entering a new region.
        const block=mobile?cells.get(patchKey(i,j)):seed(i,j)
        if(!block)continue
        const a=block.a
        for(let k=0;k<block.n;k+=12) {
          const kind=a[k],ax=a[k+1]-x,az=a[k+3]-z
          if(ax*ax+az*az>((cutoff[kind]+7)*range)**2)continue
          sets[kind].push(a[k+1],a[k+2],a[k+3],a[k+4],a[k+5],a[k+6],a[k+7],a[k+8],a[k+9],a[k+10],a[k+11])
          if(kind===0&&range>.64&&ax*ax+az*az<27*27)sets[7].push(a[k+1],a[k+2],a[k+3],a[k+5],a[k+4],a[k+6]*1.44,a[k+7],a[k+8],a[k+9])
        }
      }
    }
    return {fill,prefetch,cells}
  }
  const local=ring(11,16,62,101,false),rolling=ring(19,9,123,174,true)
  return (x,z,view,refresh,range=1)=>{
    local.prefetch(x,z,view.x,view.z);if(range>.55)rolling.prefetch(x,z,view.x,view.z)
    if(!refresh)return
    for(const s of sets)s.mesh.count=0
    local.fill(x,z,view,range);if(range>.55)rolling.fill(x,z,view,range)
    stats.tufts=0;stats.tiles=local.cells.size+rolling.cells.size
    for(const s of sets){s.upload();stats.tufts+=s.mesh.count}
  }
}

export async function createForest(scene,world,renderer,mobile=false){
  const stats={trees:0,conifers:0,colliders:0,near:0,medium:0,tufts:0,tiles:0,poolExhausted:0,poolOverflow:{},rebuilds:0}
  const group=new T.Group()
  group.name='FLOWREV / mixed woodland'
  const uniforms={
    floraTime:{value:0},windPressure:{value:.67},groveEye:{value:new T.Vector2()},
    groveProbe:{value:0},groveRange:{value:1},groveFarScale:{value:mobile?.58:1},groveMobile:{value:mobile?1:0},groveLead:{value:new T.Vector2()},
    floraSunDirection:{value:new T.Vector3(0,1,0)},floraSunTint:{value:new T.Color(0xffffff)},floraSunPower:{value:0}
  }
  const mapsPromise=loadTextures(renderer,mobile),modelsPromise=growTrees()
  const shade=coverField()
  const {nearBy,hills}=scatter(world,shade,stats)
  renderer.initTexture(shade.map)
  const [maps,models]=await Promise.all([mapsPromise,modelsPromise])
  const quads=farCells(group,hills,maps.views,uniforms)
  hills.clear()
  let probe=false
  quads[0].material.onBeforeRender=(_,scene,camera)=>{
    uniforms.groveProbe.value=+(probe||!camera.layers.isEnabled(0))
  }
  const batch=batchFactory(group,uniforms,stats)
  const close=closeForest(nearBy,models,batch,maps,stats,mobile)
  const meadow=groundCover(world,shade,batch,maps,stats,mobile)
  const view={x:0,z:0,reach:0}
  let oldX=Infinity,oldZ=Infinity,oldRange=-1,oldLeadX=Infinity,oldLeadZ=Infinity,leadX=0,leadZ=0
  const position=new V()
  scene.add(group)
  const look=new T.Vector3()
  let grassEnabled=true,refreshGrass=0
  let oldFx=0,oldFz=0
  function update(camera,dt,time,range=1,wind=.85,anchor=null) {
    camera.getWorldDirection(look)
    // LOD, streaming and alpha fades only depend on the player, never on orbit or camera mode.
    if(anchor)position.set(anchor.x,0,anchor.z)
    else camera.getWorldPosition(position)
    const {x,z}=position
    const vx=anchor?.vx||0,vz=anchor?.vz||0,u=Math.hypot(vx,vz)
    const reach=(range<.58?19:range<.88?39:49)*smooth(3,39,u)
    const steer=1-Math.exp(-Math.max(0,dt||0)*2.8)
    if((x-oldX)**2+(z-oldZ)**2>75**2){leadX=0;leadZ=0}
    leadX+=(reach*vx/Math.max(1,u)-leadX)*steer
    leadZ+=(reach*vz/Math.max(1,u)-leadZ)*steer
    const qx=x+leadX,qz=z+leadZ
    refreshGrass-=dt||0
    const refresh=Math.abs(range-oldRange)>.055||(x-oldX)**2+(z-oldZ)**2>4.25**2||(qx-oldLeadX)**2+(qz-oldLeadZ)**2>6.2**2||(look.x-oldFx)**2+(look.z-oldFz)**2>.035
    const refreshMeadow=refresh||(grassEnabled&&refreshGrass<=0)
    if(refresh)refreshGrass=.3
    uniforms.groveEye.value.set(x,z);uniforms.groveLead.value.set(qx,qz)
    uniforms.groveRange.value=range;uniforms.windPressure.value=wind
    uniforms.floraTime.value=Number.isFinite(time)?time:uniforms.floraTime.value+(dt||0)
    if(refresh){
      oldFx=look.x;oldFz=look.z;view.fx=look.x;view.fz=look.z
      oldX=x;oldZ=z;oldRange=range;oldLeadX=qx;oldLeadZ=qz;stats.rebuilds++
      view.x=qx;view.z=qz;view.reach=Math.hypot(leadX,leadZ)
      close(x,z,view,range)
      for(const q of quads) {
        const s=q.geometry.boundingSphere,p=s.center
        q.visible=(p.x-x)**2+(p.z-z)**2<((mobile?880:range<.55?720:range<.8?1080:1365)+s.radius)**2
      }
    }
    if(!mobile||grassEnabled)meadow(x,z,view,refreshMeadow,range)
  }
  function dispose(){
    group.removeFromParent()
    const materials=new Set(),geometries=new Set()
    for(const m of group.children) {
      if(m.isInstancedMesh)m.dispose()
      materials.add(m.material);geometries.add(m.geometry)
      if(m.customDepthMaterial)materials.add(m.customDepthMaterial)
    }
    for(const m of materials)m.dispose()
    for(const g of geometries)g.dispose()
    for(const t of Object.values(maps))t.dispose()
    shade.map.dispose()
    group.clear()
    nearBy.clear()
  }
  const broadGreen=group.children.filter(m=>['FLOWREV / Pasture','FLOWREV / Fine verge'].includes(m.name))
  const grassMeshes=group.children.filter(m=>['FLOWREV / Fine verge','FLOWREV / Pasture','FLOWREV / Individual blades'].includes(m.name))
  return {group,update,stats,canopyAO:shade.map,dispose,setGrass(value){
    grassEnabled=!!value
    for(const m of grassMeshes)m.visible=grassEnabled
    if(mobile){
      const coverNames=['Broadleaf dock','Bracken','Hawthorn','Wildflower spikes','Tussocks']
      for(const m of group.children)if(coverNames.some(n=>m.name==='FLOWREV / '+n))m.visible=grassEnabled&&m.count>0
    }
    refreshGrass=0
  },setLight(direction,tint,power){
    uniforms.floraSunDirection.value.copy(direction);uniforms.floraSunTint.value.copy(tint)
    uniforms.floraSunPower.value=Math.min(1,power*.36)
  },setProbe(flag,detail=false){
    probe=!!flag
    for(const m of broadGreen){if(flag&&detail)m.layers.enable(1);else m.layers.disable(1)}
  }}
}









