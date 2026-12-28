// A fixed road graph. Coordinates and widths in metres; paths share real vertices.
// The same surface is sampled by tyres, vegetation, track ribbons and chase camera.
const {sin,cos,exp,max,min,sqrt,floor,hypot,atan2}=Math
export const clamp=(x,l=0,r=1)=>min(r,max(l,x))
export function smooth(a,b,x){const t=clamp((x-a)/(b-a));return t*t*(3-2*t)}
export function rng(s=9){return ()=>((s=(Math.imul(1664525,s)+1013904223)>>>0)/4294967296)}
const main=[[-520,308],[-552,226],[-565,118],[-584,-6],[-643,-115],[-631,-210],[-540,-308],[-495,-406],[-391,-505],[-221,-528],[-81,-506],[76,-518],[234,-560],[417,-515],[501,-442],[575,-310],[674,-230],[703,-122],[649,-14],[658,65],[736,175],[708,267],[590,330],[509,385],[535,488],[482,548],[348,559],[241,502],[143,515],[22,575],[-121,565],[-251,510],[-373,492],[-462,426]]
const mill=[main[2],[-506,37],[-408,12],[-359,-54],[-292,-89],[-221,-72],[-153,-87],[-115,-147],[-116,-220],[-69,-317],[28,-391],main[11]]
const valley=[main[30],[-86,463],[-94,338],[-162,242],[-176,165],[-117,57],mill[6],[-212,-164],[-315,-212],[-360,-298],[-408,-386],main[8]]
const summit=[main[18],[548,21],[421,28],[349,75],[360,140],[421,206],[383,260],[255,239],[174,269],[186,333],[261,384],[296,432],main[27]]
const west=[main[4],[-735,-150],[-850,-105],[-898,10],[-880,135],[-815,235],[-710,282],[-620,262],main[1]]
const east=[main[17],[805,-160],[880,-262],[872,-372],[810,-472],[712,-545],[600,-576],[500,-562],main[13]]
const south=[main[26],[300,640],[215,710],[100,735],[-30,708],[-150,725],[-280,690],[-385,605],main[31]]
function spline(v,a,b,c,d){return b+.5*v*(c-a+v*(2*a-5*b+4*c-d+v*(3*(b-c)+d-a)))}
export function biome(x,z){return x>1060?'desert':x<-1060?'city':z>880?'coast':z<-790?'industry':null}
function zone(x,z){const b=biome(x,z);if(b)return b;return z< -350 || x>5&&z< -120?'fields':x>60||z>430&&x>-330?'pass':'cedars'}
function base(x,z){
 const hill=exp(-(((x-417)/348)**2+((z-242)/355)**2))
 return 8+hill*52+sin(z*.006+x*.002)*4.7+sin(.011*x-.004*z)*2.5+cos(.014*z+.009*x)*1.4+1.25*sin(x*.024)*cos(z*.019)-smooth(1420,1520,z)*30
}
function relief(x,z){
 const u=floor(x),v=floor(z),s=smooth(0,1,x-u),t=smooth(0,1,z-v)
 function h(a,b){let k=(Math.imul(a,1911520717)^Math.imul(b,1689535553));k=Math.imul(k^(k>>>15),2246822507);return ((k^(k>>>13))>>>0)/2147483648-1}
 return (1-t)*((1-s)*h(u,v)+s*h(u+1,v))+t*((1-s)*h(u,v+1)+s*h(u+1,v+1))
}
function wild(x,z){
 const out=hypot(x*.92,z*1.12)
 const folds=sin(x*.017+sin(z*.013)*1.7)*.36+sin(z*.011+x*.008)*.52+cos(.027*z-.021*x)*.17+cos(.051*x)*sin(.072*z)*.064
 const h=out<628?0:relief(x*.0034,z*.0034)*89+relief(x*.008,z*.008)*35+relief(x*.018,z*.018)*16+folds*19
 return (1-max(smooth(940,1110,Math.abs(x)),smooth(770,900,Math.abs(z))))*((5+folds*8.7)*(.2+.8*smooth(-485,-190,z))+
 smooth(628,1160,out)*(98+h*.78)+smooth(947,1780,out)*(185+h*.68)+17*exp(-(((x+387)/141)**2+((z-200)/114)**2)))
}
const desert=[east[2],[1150,-260],[1450,-520],[1900,-330],[1980,150],[1650,450],[1200,380],[950,230],main[20]]
const city=[west[3],[-1150,0],[-1300,-330],[-1850,-360],[-1960,0],[-1830,370],[-1300,350],[-1150,0]]
const grid=[city[2],[-1420,-100],[-1700,0],[-1800,200],city[5]]
const coast=[south[3],[130,960],[500,1270],[1100,1340],[1560,1100],desert[5]]
const shore=[south[3],[-250,1080],[-800,1300],[-1450,1180],[-1800,750],city[5]]
const works=[main[11],[120,-860],[520,-1180],[1150,-1130],[1420,-850],desert[2]]
const yard=[works[1],[-450,-1120],[-1150,-1060],[-1700,-750],city[3]]
const key=(x,z)=>x+z*4096
export function createWorld(){
 const paths=[],cells=new Map(),solids=new Map(),reserveCells=new Map(),nodes=new Map(),junctions=[]
 // Sweep test shoulders at three tight asphalt/gravel transitions. Use the
 // same smooth local width for contact, foliage exclusion and rendered road.
 const aprons=[[-565,118,1.58],[76,-518,1.02],[-391,-505,.55]]
 const flare=(x,z)=>Math.max(...aprons.map(([a,b,w])=>w*(1-smooth(8,25,hypot(x-a,z-b)))))
 const get=(a,i,closed)=>closed?a[(i+a.length)%a.length]:a[clamp(i,0,a.length-1)]
 for(const [id,ctrl] of [main,mill,valley,summit,west,east,south,desert,city,grid,coast,shore,works,yard].entries()){
  const closed=id===0,dirt=id===1,pts=[],width=([6.25,4.8,5.35,7.3,6.4,6.8,6.2][id]??7.2)
  let dist=0
  function push(x,z){
   const prev=pts.at(-1)
   if(prev)dist+=hypot(x-prev.x,z-prev.z)
   const p={x,z,y:base(x,z),s:dist,id,width:width+flare(x,z),dirt,zone:dirt?'mill':id===3?'pass':id>6?zone(x,z):id>3?['deep','sky','south'][id-4]:zone(x,z)}
   pts.push(p);return p
  }
  for(let i=0;i<ctrl.length-!closed;i++){
   const [a,b,c,d]=[-1,0,1,2].map(k=>get(ctrl,i+k,closed))
   nodes.set(b,(nodes.get(b)||0)+1)
   const n=Math.ceil(hypot(c[0]-b[0],c[1]-b[1])/2.6)
   for(let j=0;j<n;j++)push(...[0,1].map(k=>spline(j/n,a[k],b[k],c[k],d[k])))
  }
  if(!closed)nodes.set(ctrl.at(-1),(nodes.get(ctrl.at(-1))||0)+1)
  push(...(closed?ctrl[0]:ctrl.at(-1)))
  const path={id,closed,dirt,width,length:dist,points:pts};paths.push(path)
  for(let i=0;i<pts.length;i++){
   const p=pts[i],pre=pts[i?i-1:closed?pts.length-2:0],q=pts[i<pts.length-1?i+1:closed?1:i]
   const len=hypot(q.x-pre.x,q.z-pre.z)
   p.dx=(q.x-pre.x)/len;p.dz=(q.z-pre.z)/len;p.yaw=atan2(-p.dx,-p.dz);p.index=i
   if(i===pts.length-1)continue
   const ax=q.x-p.x,az=q.z-p.z,seg={p,ax,az,r:1/(ax*ax+az*az)}
   for(let u=floor((min(p.x,q.x)-64)/32);u<=floor((max(p.x,q.x)+64)/32);u++)
    for(let v=floor((min(p.z,q.z)-64)/32);v<=floor((max(p.z,q.z)+64)/32);v++){
     const k=key(u,v);if(!cells.has(k))cells.set(k,[]);cells.get(k).push(seg)
    }
  }
 }
 nodes.forEach((n,[x,z])=>{if(n>1)junctions.push({x,z})})
 const nearJunction=(x,z,r=20)=>junctions.some(p=>(p.x-x)**2+(p.z-z)**2<r*r)
 function search(x,z,out,force=false){
  const list=cells.get(key(floor(x/32),floor(z/32)))
  let best=Infinity,near=null,ox=0,oz=0
  if(list)for(let i=0;i<list.length;i++){
   const {p,ax,az,r}=list[i],dx=x-p.x,dz=z-p.z
   const t=clamp((dx*ax+dz*az)*r),u=dx-t*ax,v=dz-t*az,k=u*u+v*v
   if(k<best){best=k;near=p;ox=u;oz=v}
  }
  if(force&&best>4096)for(const path of paths)for(const p of path.points){
   const k=(p.x-x)**2+(p.z-z)**2;if(k<best){best=k;near=p;ox=x-p.x;oz=z-p.z}
  }
  const distance=sqrt(best)
  if(out){
   out.distance=distance;out.width=near?.width??6.25
   out.nx=distance&&near?ox/distance:1;out.nz=distance&&near?oz/distance:0
   out.dirt=!!near?.dirt;out.zone=distance<110?near.zone:zone(x,z);out.point=near
   out.barrier=false
  }
  return distance
 }
 function elevation(x,z,dist){
  const y=base(x,z)
  if(dist<=8.8)return y
  return y+smooth(9.1,62,dist)*wild(x,z)-.38*smooth(8.8,12,dist)*(1-smooth(12,23,dist))
 }
 function height(x,z){return elevation(x,z,search(x,z))}
 function info(x,z,force=false){const o={};o.height=elevation(x,z,search(x,z,o,force));return o}
 function sample(x,z){
  const o=info(x,z)
  if(o.dirt&&nearJunction(x,z,19)){
   for(const {p,ax,az,r} of cells.get(key(floor(x/32),floor(z/32)))){
    if(p.dirt)continue
    const dx=x-p.x,dz=z-p.z,t=clamp((dx*ax+dz*az)*r)
    const distance=hypot(dx-t*ax,dz-t*az)
    if(distance<=p.width){o.dirt=false;o.surfaceHeight=(p.id===0?.042:.03)-.012*(distance/p.width)**2;break}
   }
  }
  if(o.point)o.height+=o.surfaceHeight??((o.point.id===0?.042:o.point.id===1?.016:.03)-.012*clamp(o.distance/o.width)**2)*(1-smooth(o.width,o.width+1,o.distance))
  return o
 }
 function reserve(x,z,r){
  const a={x,z,r}
  for(let i=floor((x-r)/32);i<=floor((x+r)/32);i++)for(let j=floor((z-r)/32);j<=floor((z+r)/32);j++){
   const k=key(i,j);if(!reserveCells.has(k))reserveCells.set(k,[]);reserveCells.get(k).push(a)
  }
 }
 function roadClear(x,z,margin=0){
  const list=cells.get(key(floor(x/32),floor(z/32)))
  if(!list)return true
  for(const {p,ax,az,r} of list){
   const dx=x-p.x,dz=z-p.z,t=clamp((dx*ax+dz*az)*r)
   if((dx-t*ax)**2+(dz-t*az)**2<(p.width+margin)**2)return false
  }
  return true
 }
 function clear(x,z,margin=0){
  const o={};search(x,z,o)
  if(o.distance<o.width+margin)return false
  const pad=Math.max(0,margin)
  for(let i=floor((x-pad)/32);i<=floor((x+pad)/32);i++)for(let j=floor((z-pad)/32);j<=floor((z+pad)/32);j++){
   const list=reserveCells.get(key(i,j))
   if(list)for(const a of list)if((a.x-x)**2+(a.z-z)**2<(a.r+margin)**2)return false
  }
  return true
 }
 function addCollider(x,z,r=0.25,kind=r===.135?'guard':'static'){
  const o={x,z,r,kind}
  for(let i=floor((x-r-2)/8);i<=floor((x+r+2)/8);i++)for(let j=floor((z-r-2)/8);j<=floor((z+r+2)/8);j++){
   const k=key(i,j);if(!solids.has(k))solids.set(k,[]);solids.get(k).push(o)
  }
 }
 function collision(x,z,r){
  const candidates=solids.get(key(floor(x/8),floor(z/8)))
  if(!candidates)return null
  let depth=0,nx=0,nz=0,kind
  for(const a of candidates){
   const u=x-a.x,v=z-a.z,d=u*u+v*v
   if(d>=(a.r+r)**2)continue
   const l=sqrt(d)||.0001
   if(a.r+r-l>depth){depth=a.r+r-l;nx=u/l;nz=v/l;kind=a.kind}
  }
  return depth?{depth,nx,nz,kind}:null
 }
 const at=(id,s)=>paths[id].points.find(p=>p.s>=s)??paths[id].points.at(-1)
 const spawn=at(0,28)
 return {paths,junctions,nearJunction,spawn,at,height,base,info,sample,reserve,clear,roadClear,collision,addCollider}
}


