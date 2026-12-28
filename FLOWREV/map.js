import {eventRoutes} from './event-routes.js'
import {roadNavigation} from './road-navigation.js'
const tau=Math.PI*2
export const names={cedars:'Sarayu',mill:'Offroad',fields:'Valley Village',pass:'Mountain',desert:'Dune Flats',city:'Neon City',coast:'Azure Coast',industry:'Ironworks',deep:'Deepwood',sky:'Skyline Ridge',south:'Southbank'}
export function makeMap(world,getRoute,getPlayer){
 let waypoint=null,navLine=null,nav=roadNavigation(world)
 const mini=document.getElementById('mini'),atlas=document.getElementById('atlas')
 const full=atlas.getContext('2d'),small=mini.getContext('2d')
 const maps=world.paths.map(a=>{
  const p=new Path2D()
  a.points.forEach((v,i)=>{if(!i)p.moveTo(v.x,v.z);else if(i%2===0||i===a.points.length-1)p.lineTo(v.x,v.z)})
  return p
 })
 const routes=eventRoutes(world).map(r=>{
  const line=new Path2D();r.points.forEach((p,i)=>i?line.lineTo(p.x,p.z):line.moveTo(p.x,p.z))
  return {...r,line}
 })
 const areaLabels=[
  {...world.spawn,label:'Sarayu'},
  {...world.at(1,300),label:'Forest Offroad'},
  {...world.at(0,943),label:'Valley'},
  {...world.at(3,300),label:'Mountain'},{x:-880,z:60,label:'Deepwood'},{x:870,z:-320,label:'Skyline'},{x:60,z:720,label:'Southbank'},{x:1550,z:0,label:'DUNE FLATS'},{x:-1600,z:120,label:'NEON CITY'},{x:700,z:1230,label:'AZURE COAST'},{x:500,z:-1040,label:'IRONWORKS'},{x:-300,z:-560,label:'Countryside'}
 ]
 let scale=.2,centerX=0,centerZ=0
 let contours=null
 function terrainContours(){
  if(contours)return contours
  contours=new Path2D()
  const step=85,nx=54,nz=42,x0=-2295,z0=-1785
  const heights=Array.from({length:nz+1},(_,j)=>Array.from({length:nx+1},(_,i)=>world.height(x0+i*step,z0+j*step)))
  for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){
   const x=x0+i*step,z=z0+j*step
   const h=[heights[j][i],heights[j][i+1],heights[j+1][i+1],heights[j+1][i]]
   const xy=[[x,z],[x+step,z],[x+step,z+step],[x,z+step]]
   for(let level=Math.ceil(Math.min(...h)/12)*12;level<Math.max(...h);level+=12){
    const hits=[]
    for(let k=0;k<4;k++){
     const b=(k+1)%4
     if((h[k]<level)===(h[b]<level))continue
     const t=(level-h[k])/(h[b]-h[k])
     hits.push([xy[k][0]+t*(xy[b][0]-xy[k][0]),xy[k][1]+t*(xy[b][1]-xy[k][1])])
    }
    for(let k=0;k+1<hits.length;k+=2){contours.moveTo(...hits[k]);contours.lineTo(...hits[k+1])}
   }
  }
  return contours
 }
 const places=[world.spawn,world.at(1,265),world.at(0,943),world.at(3,182)]
 let navFrom=null,lastNav=0,navPoints=[],navIndex=0
 function circle(q,x,y,r,col,edge=''){
  q.beginPath();q.arc(x,y,r,0,tau);q.fillStyle=col;q.fill()
  if(edge){q.lineWidth=3;q.strokeStyle=edge;q.stroke()}
 }
 function roads(q,large){
  q.lineCap='round';q.lineJoin='round'
  for(const dark of [true,false])for(let i=0;i<maps.length;i++){
   q.lineWidth=large?(dark?22:11):(dark?14:8)
   q.strokeStyle=dark?'#101b20b3':i===1?'#f2be80':'#f6f8f8';q.stroke(maps[i])
  }
 }
 function routeOverlay(q,large){
  q.save();q.lineJoin='round';q.lineCap='round'
  for(const r of routes){
   if(getRoute()?.label!==r.label)continue
   const color=r.mode==='drift'?'#bd92ff':'#62d4ff'
   q.strokeStyle='#101b29';q.lineWidth=large?19:15;q.stroke(r.line)
   q.strokeStyle=color;q.lineWidth=large?10:8;q.stroke(r.line)
   for(const p of r.checks.slice(0,-1)){
    q.save();q.translate(p.x,p.z);q.rotate(Math.PI/4);q.fillStyle=color;q.fillRect(-7,-7,14,14);q.restore()
   }
   circle(q,r.start.x,r.start.z,large?22:12,color,'#ffffff')
   const p=r.end;circle(q,p.x,p.z,large?22:12,'#f3d49a','#ffffff')
   if(large){
    q.font='bold 19px Arial';q.textAlign='center';q.textBaseline='middle';q.fillStyle='#142033'
    q.fillText('S',r.start.x,r.start.z);q.fillText('F',p.x,p.z)
   }
  }
  if(waypoint){
   if(navLine){q.strokeStyle='#102641';q.lineWidth=17;q.stroke(navLine);q.strokeStyle='#39aaff';q.lineWidth=10;q.stroke(navLine)}
   circle(q,waypoint.x,waypoint.z,large?19:11,'#42e3c3','#ffffff')
  }
  q.restore()
 }
 function arrow(q,angle,scale=1){
  q.save();q.rotate(-angle);q.scale(scale,scale)
  q.lineJoin='round';q.lineWidth=6;q.strokeStyle='#fff';q.fillStyle='#ff5537'
  q.beginPath();q.moveTo(0,-28);q.lineTo(21,22);q.lineTo(0,14);q.lineTo(-21,22);q.closePath()
  q.stroke();q.fill();q.restore()
 }
 function overview(pos){
  lastPos={x:pos.x,z:pos.z,yaw:pos.yaw}
  let q=full;q.clearRect(0,0,1200,660)
  q.save();q.translate(600,330);q.scale(scale,scale);q.translate(-centerX,-centerZ)
  const k=.43/scale
  q.fillStyle='#c98f4a33';q.fillRect(1060,-1700,1100,3400);q.fillStyle='#8a7cff2b';q.fillRect(-2200,-1700,1140,3400)
  q.fillStyle='#8d9aa02b';q.fillRect(-1060,-1700,2120,910);q.fillStyle='#e8cf8a26';q.fillRect(-1060,880,2120,540);q.fillStyle='#0d6f8c99';q.fillRect(-2200,1420,4400,400)
  q.fillStyle='#2f7d4a2e';q.fillRect(-1060,-790,2120,1670)
  q.strokeStyle='#c0d9cb35';q.lineWidth=1.3/scale;q.stroke(terrainContours())
  q.strokeStyle='#b4d6dd24';q.lineWidth=1/scale;q.beginPath()
  for(let x=-2200;x<=2200;x+=200){q.moveTo(x,-1700);q.lineTo(x,1700)}
  for(let z=-1600;z<=1600;z+=200){q.moveTo(-2200,z);q.lineTo(2200,z)}
  q.stroke()
  roads(q,true);routeOverlay(q,true)
  for(const area of areaLabels){
   q.save();q.font='700 '+24*k+'px Segoe UI, Arial';q.textAlign='center';q.textBaseline='bottom'
   q.lineWidth=6*k;q.strokeStyle='#101a29';q.strokeText(area.label,area.x,area.z-32)
   q.fillStyle='#e2ecfa';q.fillText(area.label,area.x,area.z-32);q.restore()
  }
  routes.forEach((r,i)=>{
   const p=r.start;circle(q,p.x,p.z,17*k,{drift:'#ff7a00',duel:'#ff3b5c',time:'#4aa8ff',trap:'#c99a00',zone:'#4f9a1f'}[r.mode]||'#009c84','#ffffff')
   q.font='bold '+17*k+'px Arial';q.textAlign='center';q.textBaseline='middle';q.fillStyle='white';q.fillText(String(i+1),p.x,p.z)
  })
  q.font='bold 34px Segoe UI';q.textAlign='center';q.textBaseline='middle'

  q.translate(pos.x,pos.z);arrow(q,pos.yaw,.8*k);q.restore()
 }
 function update(pos,drive,foot,cars=[]){
  if(waypoint&&navPoints.length){
   let closest=navIndex,best=Infinity
   for(let i=navIndex;i<Math.min(navPoints.length,navIndex+80);i++){
    const p=navPoints[i],d=(p.x-pos.x)**2+(p.z-pos.z)**2
    if(d<best){best=d;closest=i}
   }
   if(best>45**2&&performance.now()-lastNav>4000)rebuildNav(pos)
   else if(closest!==navIndex){navIndex=closest;trimNav()}
  }
  const q=small
  q.clearRect(0,0,480,480);q.save();q.translate(240,240)
  const fog=q.createRadialGradient(0,0,10,0,0,225)
  fog.addColorStop(0,'#101e23a6');fog.addColorStop(1,'#101b2060')
  circle(q,0,0,224,fog,'#edf6f751');q.clip()
  q.save();q.rotate(pos.yaw)
  const zoom=Math.max(1.17,2.28-Math.abs(drive.speed)*.022)
  q.scale(zoom,zoom);q.translate(-pos.x,-pos.z)
  for(const area of areaLabels){
   if(Math.hypot(area.x-pos.x,area.z-pos.z)>185/zoom)continue
   q.save();q.translate(area.x,area.z);q.rotate(-pos.yaw);q.scale(1/zoom,1/zoom)
   q.font='600 17px Segoe UI, Arial';q.textAlign='center';q.textBaseline='middle'
   q.lineWidth=5;q.strokeStyle='#101a29';q.strokeText(area.label,0,0)
   q.fillStyle='#dce8f8';q.fillText(area.label,0,0);q.restore()
  }
  roads(q,false);routeOverlay(q,false)
  for(const r of routes){
   const p=r.start
   if(Math.hypot(p.x-pos.x,p.z-pos.z)>210/zoom)continue
   circle(q,p.x,p.z,9,r.mode==='drift'?'#8c61c9':'#278fc3','#ffffff')
   q.fillStyle='white';q.font='bold 12px Arial';q.textAlign='center';q.textBaseline='middle';q.fillText('0'+(routes.indexOf(r)+1),p.x,p.z)
   q.save();q.translate(p.x,p.z);q.rotate(-pos.yaw);q.scale(1/zoom,1/zoom)
   q.font='600 19px Segoe UI, Arial';q.textAlign='center';q.textBaseline='bottom'
   q.lineWidth=5; q.strokeStyle='#101a29';q.strokeText(r.label,0,-15)
   q.fillStyle='#ffffff';q.fillText(r.label,0,-15);q.restore()
  }
  if(foot)for(const c of cars.length?cars:[drive])circle(q,c.x,c.z,4,'#ffc261','#fff')
  q.restore()
  arrow(q,0)
  q.restore()
  if(waypoint){
   const dx=waypoint.x-pos.x,dz=waypoint.z-pos.z,c=Math.cos(pos.yaw),s=Math.sin(pos.yaw)
   const u=dx*c-dz*s,v=dx*s+dz*c,len=Math.hypot(u,v)||1
   const k=Math.min(zoom,196/len)
   circle(q,u*k,v*k,13,'#42e3c3','#ffffff')
  }
  q.restore();q.save();q.translate(240,240)
  const x=212*Math.sin(pos.yaw),y=-212*Math.cos(pos.yaw)
  circle(q,x,y,22,'#162327ca')
  q.textBaseline='middle';q.textAlign='center';q.font='bold 26px Arial';q.fillStyle='white';q.fillText('N',x,y);q.restore()
  const active=getRoute()
  if(active){
   q.save();q.translate(240,240);q.font='700 20px Segoe UI, Arial';q.textAlign='center';q.textBaseline='middle'
   q.fillStyle='#101a29d9';const w=q.measureText(active.label).width+20
   q.fillRect(-w/2,155,w,30);q.fillStyle='#f3d49a';q.fillText(active.label,0,170);q.restore()
  }
 }
 // drag to pan, wheel or pinch to zoom, tap to set a waypoint
 const fingers=new Map();let moved=0
 const redraw=()=>overview(lastPos||world.spawn),px=()=>1200/atlas.getBoundingClientRect().width
 function zoom(f){scale=Math.min(1.6,Math.max(.17,scale*f));redraw()}
 atlas.style.touchAction='none'
 atlas.onpointerdown=e=>{atlas.setPointerCapture(e.pointerId);if(!fingers.size)moved=0;fingers.set(e.pointerId,[e.clientX,e.clientY])}
 atlas.onpointermove=e=>{
  const old=fingers.get(e.pointerId);if(!old)return
  const before=[...fingers.values()],now=[e.clientX,e.clientY];fingers.set(e.pointerId,now)
  const dx=now[0]-old[0],dy=now[1]-old[1];moved+=Math.abs(dx)+Math.abs(dy)
  if(fingers.size===2){const after=[...fingers.values()],gap=a=>Math.hypot(a[0][0]-a[1][0],a[0][1]-a[1][1]);zoom(gap(after)/(gap(before)||1))}
  else{centerX-=dx*px()/scale;centerZ-=dy*px()/scale;redraw()}
 }
 atlas.onpointercancel=e=>fingers.delete(e.pointerId)
 atlas.onpointerup=e=>{
  fingers.delete(e.pointerId);if(moved>8||fingers.size)return
  const r=atlas.getBoundingClientRect(),x=((e.clientX-r.x)*px()-600)/scale+centerX,z=((e.clientY-r.y)*px()-330)/scale+centerZ
  const event=routes.find(v=>Math.hypot(x-v.start.x,z-v.start.z)<13/scale)
  setWaypoint(event?event.start:{x,z})
 }
 atlas.onwheel=e=>{e.preventDefault();zoom(e.deltaY<0?1.2:.83)}
 const tools=document.createElement('div');tools.className='maptools'
 for(const [text,run] of [['+',()=>zoom(1.35)],['−',()=>zoom(.74)],['Me',()=>{const p=getPlayer();centerX=p.x;centerZ=p.z;zoom(.6/scale)}],['All',()=>{centerX=centerZ=0;zoom(.2/scale)}]]){
  const b=document.createElement('button');b.textContent=text;b.onclick=run;tools.append(b)}
 atlas.after(tools)

 function trimNav(){
  navLine=new Path2D()
  navPoints.slice(navIndex).forEach((v,i)=>i?navLine.lineTo(v.x,v.z):navLine.moveTo(v.x,v.z))
 }
 function rebuildNav(current){
  navFrom={x:current.x,z:current.z};lastNav=performance.now()
  navPoints=nav(navFrom,waypoint);navIndex=0;trimNav()
 }
 function setWaypoint(p){
  waypoint={x:p.x,z:p.z};rebuildNav(getPlayer());overview(lastPos||world.spawn)
 }
 let lastPos=null
 routes.forEach(r=>{
  const b=document.createElement('button');b.textContent='0'+(routes.indexOf(r)+1)+' · '+r.label;b.onclick=()=>setWaypoint(r.start);document.getElementById('spots').append(b)
 })
 const clear=document.createElement('button');clear.textContent='Clear waypoint'
 clear.onclick=()=>{waypoint=null;overview(lastPos||world.spawn)}
 document.getElementById('spots').append(clear)
 return {update,overview,places,route:()=>({points:waypoint?navPoints.slice(navIndex):[],waypoint}),clearWaypoint(){waypoint=null;navPoints=[];navLine=null}}
}


