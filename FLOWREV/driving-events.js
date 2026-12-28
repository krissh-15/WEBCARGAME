import * as T from 'three'
import {eventRoutes} from './event-routes.js'
import {Drive} from './alderwick-drive.js'
import {disposeDrive} from './alderwick-physics/drive.js'
export function drivingEvents(world,scene,garage=[],trafficRivals=[]){
 const routes=eventRoutes(world)
 let rival=null,rivalDrive=null,rivalCarry=0,rivalS=0,rivalIndex=0,rivalFinished=Infinity
 function moveRival(dt){
  if(!rival||!event||!rivalDrive)return
  const points=event.points
  const d=rivalDrive,wrap=a=>Math.atan2(Math.sin(a),Math.cos(a))
  rivalCarry+=Math.min(dt,.1)
  while(rivalCarry>=1/120){
   rivalCarry-=1/120
   let best=Infinity
   for(let i=Math.max(0,rivalIndex-3);i<Math.min(points.length,rivalIndex+45);i++){
    const p=points[i],dist=(p.x-d.x)**2+(p.z-d.z)**2
    if(dist<best){best=dist;rivalIndex=i}
   }
   const p=points[rivalIndex],look=Math.min(42,6+Math.abs(d.speed)*.70)
   let j=rivalIndex
   while(j+1<points.length&&points[j].s<p.s+look)j++
   const aim=points[j],heading=Math.atan2(d.x-aim.x,d.z-aim.z)
   const error=wrap(heading-d.yaw),bend=Math.abs(wrap(aim.yaw-p.yaw))
   // Plan braking ahead of the turn using the road's changing heading.
   let target=rivalCruise
   for(let k=rivalIndex;k+8<points.length&&points[k].s-p.s<90;k+=8){
    const a=points[k],b=points[k+8],arc=b.s-a.s||1
    const curvature=Math.abs(wrap(b.yaw-a.yaw))/arc
    const corner=Math.sqrt(12/Math.max(.001,curvature))
    const distance=Math.max(0,a.s-p.s-5)
    target=Math.min(target,Math.sqrt(corner*corner+2*8.5*distance))
   }
   target=Math.max(9,target)
   const hand=event.mode==='drift'&&bend>.42&&Math.abs(d.speed)>10&&Math.abs(d.speed)<24
   d.step(1/120,{turn:Math.max(-1,Math.min(1,error*2.2)),throttle:d.speed<target?1:.15,
    brake:Math.max(0,Math.min(1,(d.speed-target-1)/8)),handbrake:hand,
    nitro:!hand&&bend<.16&&d.speed>12&&d.speed<target&&d.nitro>.08,analog:true})
   rivalS=p.s
   if(rivalIndex>=points.length-3){rivalFinished=time;break}
  }
  rival.position.set(d.x,d.y||world.height(d.x,d.z),d.z);rival.rotation.y=d.yaw
 }
 let rivalCruise=20
 let lastRival=null
 function chooseRival(){
  if(rival)scene.remove(rival)
  const roster=[...garage,...trafficRivals]
  if(!roster.length)return
  const choices=roster.filter(e=>e!==lastRival)
  const entry=(choices.length?choices:roster)[Math.floor(Math.random()*(choices.length||roster.length))]
  lastRival=entry
  rival=entry.car.root.clone(true)
  rival.visible=true;rival.position.set(0,0,0);rival.rotation.set(0,0,0)
  rivalCruise=Math.random()<.45?56+Math.random()*5:40+Math.random()*10
  rivalIndex=0;rivalFinished=Infinity;rivalCarry=0
  if(rivalDrive)disposeDrive(rivalDrive)
  rivalDrive=new Drive(world)
  rivalDrive.vehicleSpec=entry.dims
  const p=event.start
  rivalDrive.reset(p.x+p.dz*1.7,p.z-p.dx*1.7,p.yaw)
  scene.add(rival)
 }
 function hideRival(){if(rival)rival.visible=false}
 // Race gantry: tapered pylons, double-sided LED banner, checker strip and sky beams.
 const COLORS={speed:'#00f0c8',drift:'#ff7a00',duel:'#ff3b5c',time:'#4aa8ff',trap:'#ffd23f',zone:'#a6ff4d'}
 const steel=new T.MeshStandardMaterial({color:0x0d0f1a,metalness:.75,roughness:.3})
 function banner(text,sub,color){
  const c=document.createElement('canvas');c.width=1024;c.height=160;const x=c.getContext('2d')
  x.fillStyle='#090a14';x.fillRect(0,0,1024,160);x.fillStyle=color
  for(let i=0;i<64;i++)x.fillRect(i*16,i%2?144:128,16,16)
  x.beginPath();x.moveTo(0,0);x.lineTo(250,0);x.lineTo(200,128);x.lineTo(0,128);x.fill()
  x.textBaseline='middle';x.textAlign='center';x.font='italic 800 62px Race,Arial';x.fillStyle='#090a14';x.fillText(sub,108,68)
  x.fillStyle='#fff';x.font='italic 800 78px Race,Arial';x.fillText(text.toUpperCase(),630,68,730)
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t
 }
 function gate(p,next,mode,finish,label){
  const g=new T.Group(),color=COLORS[mode],w=(p.width||6)+1.8
  const y=world.sample(p.x,p.z).height
  g.position.set(p.x,y,p.z);g.rotation.y=Math.atan2(next.x-p.x,next.z-p.z);scene.add(g)
  const glow=new T.MeshBasicMaterial({color})
  const beam=new T.MeshBasicMaterial({color,transparent:true,opacity:.13,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide})
  const add=(geo,m,x,yy,z=0)=>{const o=new T.Mesh(geo,m);o.position.set(x,yy,z);g.add(o);return o}
  for(const side of [-1,1]){
   const x=side*w
   add(new T.CylinderGeometry(.28,.62,6.4,4),steel,x,2.7).rotation.y=Math.PI/4
   for(const z of [-.46,.46])add(new T.BoxGeometry(.11,5,.05),glow,x,2.8,z)
   add(new T.OctahedronGeometry(.42),glow,x,6.35)
   add(new T.CylinderGeometry(.5,.16,34,10,1,true),beam,x,23)
  }
  for(const yy of [4.55,6])add(new T.BoxGeometry(w*2,.14,.5),steel,0,yy)
  add(new T.BoxGeometry(w*2,.07,.56),glow,0,4.44)
  const tex=banner(label,finish?'FINISH':mode.toUpperCase(),color)
  const face=new T.MeshBasicMaterial({map:tex}),bw=Math.min(w*2-1,10)
  // one front-facing panel per direction, so the text never reads mirrored
  add(new T.PlaneGeometry(bw,bw*160/1024),face,0,5.28,-.28).rotation.y=Math.PI
  add(new T.PlaneGeometry(bw,bw*160/1024),face,0,5.28,.28)
  return g
 }
 for(const r of routes){
  r.gates=[gate(r.start,r.points[1],r.mode,false,r.label),gate(r.end,r.points.at(-2),r.mode,true,r.label)]
 }
 const lines=routes.map(r=>{
  const vertices=[],indices=[]
  r.points.forEach((p,i)=>{
   const a=r.points[Math.max(0,i-1)],b=r.points[Math.min(r.points.length-1,i+1)]
   const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz)||1
   for(const side of [-1,1]){
    const x=p.x+dz/len*.22*side,z=p.z-dx/len*.22*side
    vertices.push(x,world.height(x,z)+.12,z)
   }
   if(i){const n=i*2;indices.push(n-2,n-1,n,n-1,n+1,n)}
  })
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geo.setIndex(indices)
  const line=new T.Mesh(geo,new T.MeshBasicMaterial({color:COLORS[r.mode],side:T.DoubleSide,transparent:true,opacity:.8,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}))
  line.visible=false;scene.add(line);return line
 })
 const overlay=document.createElement('div');overlay.className='race-announcement';overlay.hidden=true
 overlay.innerHTML='<small></small><strong></strong><span></span>';document.body.append(overlay)
 const announce=(tag,headline,sub)=>{
  overlay.querySelector('small').textContent=tag;overlay.querySelector('strong').textContent=headline;overlay.querySelector('span').textContent=sub
  overlay.hidden=false;overlay.classList.remove('animate');void overlay.offsetWidth;overlay.classList.add('animate')
 }
 const box=document.createElement('aside');box.className='event-hud';box.hidden=true
 box.innerHTML='<div class="event-kicker"></div><div class="event-main"></div><div class="event-detail"></div><div class="event-progress"><i></i></div>'
 const prompt=document.createElement('button');prompt.className='event-start';prompt.hidden=true
 document.body.append(box,prompt)
 const title=box.querySelector('.event-kicker'),main=box.querySelector('.event-main'),detail=box.querySelector('.event-detail'),bar=box.querySelector('i')
 const briefing=document.createElement('div');briefing.className='race-briefing';briefing.hidden=true
 briefing.innerHTML='<small>RACE EVENT</small><h2></h2><p></p><div><button data-enter>Enter race</button><button data-cancel>Cancel</button></div>'
 document.body.append(briefing)
 let prepared=null
 let near=null,event=null,phase='off',time=0,score=0,top=0,refresh=0,check=0,expires=0,offTime=0,result=''
 function start(){
  if(!near||phase==='running'||phase==='countdown')return
  prepared=near;briefing.hidden=false;prompt.hidden=true
  briefing.querySelector('[data-enter]').focus()
  briefing.querySelector('h2').textContent=near.label
 briefing.querySelector('p').textContent={drift:'Score '+near.target+' drift points along the route.',speed:'Beat your rival to the finish gate.',duel:'One-on-one against a fast rival. No room for mistakes.',time:'Solo run. Set your fastest time.',trap:'Hit the highest speed you can before the finish.',zone:'Keep your average speed high through the whole zone.'}[near.mode]
 }
 function cancel(){prepared=null;briefing.hidden=true}
 briefing.querySelector('[data-cancel]').onclick=cancel
 briefing.querySelector('[data-enter]').onclick=()=>{
  if(!prepared)return
  event=prepared
  if(!['speed','duel'].includes(event.mode)){hideRival();if(rivalDrive){disposeDrive(rivalDrive);rivalDrive=null}}else chooseRival()
  if(event.mode==='duel')rivalCruise=60
  rivalS=event.start.s;cancel();phase='countdown';time=score=top=refresh=check=offTime=0;prompt.hidden=true;box.hidden=false
  announce('RACE CONTROL','3','Get ready')
 }
 prompt.onclick=start
 function proximity(car,foot,paused,engine){
  if(phase==='done'&&performance.now()>expires){phase='off';event=null;overlay.hidden=true}
  lines.forEach((line,i)=>line.visible=routes[i]===event&&(phase==='running'||phase==='countdown'))
  near=null;let best=7
  if(!paused&&!foot&&engine&&Math.abs(car.speed)<2)for(const r of routes){
   const d=Math.hypot(car.x-r.start.x,car.z-r.start.z);if(d<best){best=d;near=r}
  }
  if(prepared&&(paused||foot||near!==prepared))cancel()
  prompt.hidden=paused||foot||!!prepared||!near||phase==='running'||phase==='countdown'
  if(near)prompt.textContent=(matchMedia('(pointer:coarse)').matches?'':'G · ')+'Start '+near.mode
  box.hidden=paused||foot||phase==='off'
  for(const r of routes){const live=phase==='running'||phase==='countdown',g=r.gates[0]
   g.visible=(!live||r===event)&&Math.hypot(car.x-g.position.x,car.z-g.position.z)<450
   r.gates[1].visible=live&&r===event}
 }
 function finish(message){phase='done';result=message;expires=performance.now()+6000;refresh=1
  if(rivalDrive){disposeDrive(rivalDrive);rivalDrive=null}
  hideRival()
  const done=message==='COMPLETE',m=event.mode,rivalled=m==='speed'||m==='duel'
  let len=event.points.at(-1).s-event.points[0].s,value=time,unit='s',stars=0,won=null
  if(m==='drift'){value=Math.round(score);unit='pts';stars=[1,2,3.5].filter(k=>value>=event.target*k).length}
  else if(m==='trap'){value=Math.round(top*3.6);unit='km/h';stars=[0,30,60].filter(k=>value>=event.target+k).length}
  else if(m==='zone'){value=Math.round(len/time*3.6);unit='km/h';stars=[0,20,40].filter(k=>value>=event.target+k).length}
  else if(rivalled){won=time<rivalFinished;stars=won?3:time<rivalFinished*1.08?2:1}
  else stars=[26,33,42].filter(v=>len/time>=v).length||1
  announce(event.label.toUpperCase(),!done?'EVENT ENDED':won===false?'DEFEAT':stars?'EVENT COMPLETE':'TARGET MISSED',unit==='s'?time.toFixed(2)+' S':value+' '+unit.toUpperCase())
  if(done)board(won,value,unit,stars)
 }
 const fmt=t=>Math.floor(t/60)+':'+(t%60).toFixed(2).padStart(5,'0')
 const sheet=document.createElement('div');sheet.className='scoreboard';sheet.hidden=true;document.body.append(sheet)
 function board(won,value,unit,stars){
  const key='flowrev.best.'+event.label,lower=unit==='s';let best=0
  try{best=Number(localStorage.getItem(key))||0}catch{}
  const record=!best||(lower?value<best:value>best);if(record){best=value;try{localStorage.setItem(key,String(value))}catch{}}
  const show=v=>lower?fmt(v):v.toLocaleString()+' '+unit
  const rows=[['YOU',show(value)]]
  if(won!==null)rows[won?'push':'unshift'](['RIVAL',Number.isFinite(rivalFinished)?fmt(rivalFinished):'DNF'])
  const xp=stars*2500+(won?2500:0);dispatchEvent(new CustomEvent('flowrev-xp',{detail:xp}))
  sheet.innerHTML='<div><small>'+event.label+'</small><h2>'+(won===null?'Result':won?'1st place':'2nd place')+'</h2><div class="stars">'+'★'.repeat(stars)+'<i>'+'★'.repeat(3-stars)+'</i></div><ol>'+
   rows.map(r=>'<li class="'+(r[0]==='YOU'?'me':'')+'"><b>'+r[0]+'</b><span>'+r[1]+'</span></li>').join('')+
   '</ol><p>+'+xp.toLocaleString()+' XP · '+(record?'New personal best':'Best '+show(best))+' · Top '+Math.round(top*3.6)+' km/h</p><button>Continue</button></div>'
  sheet.hidden=false;sheet.querySelector('button').onclick=()=>sheet.hidden=true
 }
 function update(dt,car){
  if(phase==='countdown'){
   if(rival&&event){const p=event.start;rival.position.set(p.x+p.dz*1.7,world.height(p.x,p.z),p.z-p.dx*1.7);rival.rotation.y=p.yaw}
   const before=Math.ceil(3-time);time+=dt;const left=Math.ceil(3-time)
   if(left>0&&left!==before)announce('RACE CONTROL',String(left),'Get ready')
   if(time>=3){phase='running';time=0;announce('RACE CONTROL','GO','');setTimeout(()=>{if(overlay.querySelector('strong').textContent==='GO')overlay.hidden=true},900)}
   return
  }
  if(phase!=='running'&&phase!=='done')return
  const speed=Math.abs(car.speed)
  if(phase==='running'){
   time+=dt;top=Math.max(top,speed)
   moveRival(dt)
   const target=event.checks[check]
   if(target&&Math.hypot(car.x-target.x,car.z-target.z)<20){
    check++;if(check===event.checks.length)finish('COMPLETE')
   }
   let distance=Infinity
   for(let i=1;i<event.points.length;i++){
    const a=event.points[i-1],b=event.points[i],dx=b.x-a.x,dz=b.z-a.z
    const t=Math.max(0,Math.min(1,((car.x-a.x)*dx+(car.z-a.z)*dz)/(dx*dx+dz*dz||1)))
    distance=Math.min(distance,Math.hypot(car.x-a.x-t*dx,car.z-a.z-t*dz))
   }
   offTime=distance>25?offTime+dt:0
   if(phase==='running'&&(offTime>=6||time>600))finish('CHALLENGE ENDED')
   const slip=Math.abs(car.slipAngle||0)
   if(phase==='running'&&event.mode==='drift'&&speed>5&&slip>.08)score+=dt*speed*slip*35
  }
  refresh+=dt;if(refresh<.1)return;refresh=0
  title.textContent=event.mode.toUpperCase()
  main.textContent=event.mode==='drift'?Math.round(score).toLocaleString()+' PTS':Math.round((phase==='done'?top:speed)*3.6)+' KM/H'
  detail.textContent=phase==='done'?result:offTime>0?'Return to route · '+Math.max(0,6-offTime).toFixed(1)+' s':(event.mode==='drift'?Math.round(score)+' / '+event.target+' PTS':time.toFixed(1)+' s')+' · '+check+'/'+event.checks.length
  bar.style.transform='scaleX('+check/event.checks.length+')'
 }
 return {start,cancel,get counting(){return phase==='countdown'||!!prepared},proximity,update,routes,get activeRoute(){return phase==='running'||phase==='countdown'?event:null},show(v){if(v)cancel();box.hidden=v||phase==='off';prompt.hidden=true}}
}
