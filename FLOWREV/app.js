import {drivingEvents} from './driving-events.js'
import {makeTraffic} from './traffic.js'
import {ambientTraffic} from './ambient-traffic.js'
import {makeVehicleLOD} from './vehicle-lod.js'
import * as T from 'three'
import {createWorld,clamp} from './world.js'
import {Drive} from './alderwick-drive.js'
import {drivingView} from './alderwick-view.js'
import {AudioEngine} from './audio.js'
import {loadCar as loadPorsche} from './porsche.js'
import {garageSpecs,loadGarageVehicle} from './garage-fleet.js'
import {makeParking} from './parking.js'
import {bodyFeel} from './body-feel.js'
import {makeWheelContact} from './wheel-contact.js'
import {makeDamage} from './crash-damage.js'
import {reflectionBuffers,setHeadReflections} from './body-reflections.js'
import {makeHeadlamps} from './headlamps.js'
import {mobileControls} from './mobile-controls.js'
import {Drive as SportDrive} from './drive.js'
import {createForest} from './forest.js'
import {makeNitro} from './boost.js'
import {makeFlares} from './pass.js'
import {makeEffects} from './effects.js'
import {makeClimate,makeFilm,climates} from './climate.js'
import {loadTerrainTextures,makeGround} from './ground.js'
import {dressValley} from './valley.js'
import {names,makeMap} from './map.js'
import {dressBiomes} from './biomes.js'
import {makeSkills} from './skills.js'
import {makeNav} from './navfx.js'
import {toggleFullscreen} from './fullscreen.js'
import {prepareMobileVehicle} from './mobile-vehicles.js'
import {frameMonitor} from './frame-monitor.js'
const $=id=>document.getElementById(id),canvas=$('world')
const next=()=>new Promise(r=>requestAnimationFrame(r))
function progress(v,s){$('stage').textContent=s;$('bar').style.width=v+'%';$('loadPercent').textContent=String(v).padStart(2,'0')+'%'}
progress(8,'Terrain and weather')
const renderer=new T.WebGLRenderer({canvas,alpha:false,antialias:false,powerPreference:'high-performance',stencil:false})
const timing=frameMonitor(renderer)
let graphicsLost=false,gameReady=false
canvas.addEventListener('webglcontextlost',e=>{
 e.preventDefault();graphicsLost=true
 $('loading').hidden=false;$('stage').textContent='Graphics paused. Waiting for the browser to restore the scene.'
 $('retryGame').hidden=false
})
canvas.addEventListener('webglcontextrestored',()=>{
 graphicsLost=false;force=true
 $('retryGame').hidden=true
 if(gameReady)$('loading').hidden=true
})
renderer.toneMapping=T.ACESFilmicToneMapping;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap
renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true
const scene=new T.Scene(),camera=new T.PerspectiveCamera(55,innerWidth/innerHeight,.13,2360)
scene.matrixAutoUpdate=false
const film=makeFilm(renderer,scene,camera)
let quality=1,scale=1,active=true,paused=false,muted=false,hidden=false,updating=false,welcoming=false
let menuScene=null
let shakePercent=112
try{const saved=localStorage.getItem('flowrev.camera.shake');if(saved!==null)shakePercent=clamp(Number(saved)||0,0,150)}catch{}
const mobile=matchMedia('(pointer:coarse)').matches||(navigator.maxTouchPoints>0&&innerWidth<1000)
const modestMobile=mobile&&((navigator.deviceMemory??6)<=4||(navigator.hardwareConcurrency??8)<6)
const presets={
 ultra:{scale:1.13,range:1,shadows:true,reflect:2,aa:2,blur:true,glow:2,air:2,wind:1,budget:2900000},
 medium:{scale:1,range:.72,shadows:true,reflect:1,aa:1,blur:true,glow:1,air:1,wind:1,budget:1590000},
 performance:{scale:.78,range:.43,shadows:false,reflect:0,aa:0,blur:false,glow:0,air:0,wind:.55,budget:600000}
}
const lowSpec=(navigator.deviceMemory??8)<=4||(navigator.hardwareConcurrency??8)<=4
const economy={scale:.78,range:.43,shadows:false,reflect:0,aa:0,blur:false,glow:0,air:0,wind:.55,budget:600000}
const mobileEconomy={...economy,scale:.90,range:.35,wind:.25,budget:780000}
if(mobile){
 presets.performance={...mobileEconomy}
 presets.medium={...presets.medium,scale:.97,shadows:false,reflect:0,aa:1,blur:false,glow:0,air:0,budget:1250000}
}
const autoMobile={...presets.medium,scale:modestMobile?.77:.88,range:modestMobile?.60:.73,reflect:modestMobile?0:1,aa:1,blur:false,glow:1,air:modestMobile?0:1,wind:.92,budget:modestMobile?900000:1270000}
const autoBase=()=>mobile?{...mobileEconomy}:lowSpec?{...economy}:{...presets.medium}
let autoTier=mobile||lowSpec?2:0,slowWindows=0,fastWindows=0
function autoProfile(tier){
 const base=mobile?{...autoMobile,scale:.97,budget:1150000,shadows:false,reflect:0,air:0,aa:1,glow:0}:autoBase()
 if(tier===2)return {...(mobile?mobileEconomy:economy)}
 if(tier===1)return {...base,range:Math.min(base.range,.55),shadows:false,reflect:0,aa:0,blur:false,glow:0,air:0,wind:.65,budget:Math.min(base.budget,850000)}
 return base
}
if(mobile)autoTier=1
let adaptHold=0,profile='auto',gfx=autoProfile(autoTier),autoFactor=1, fpsOn=false,custom=false
const minScale=mobile?.48:.60
function setGfx(name){
 if(name!=='auto'&&!presets[name])return
 profile=name;custom=false;autoFactor=1
 autoTier=mobile?1:lowSpec?2:0;slowWindows=fastWindows=0
 gfx={...(name==='auto'?autoProfile(autoTier):presets[name])}
 resize();settings();force=true;if(paused)render(0)
}
function graphicsPanel(value){$('graphicsPanel').hidden=!value}
function syncGraphics(){
 for(const button of document.querySelectorAll('[data-gfx]'))button.setAttribute('aria-pressed',String(!custom&&button.dataset.gfx===profile))
 $('graphicsSummary').textContent=custom?'Custom settings':profile==='auto'?'Auto adjusts resolution, detail and effects for your device.':'You can fine-tune this preset below.'
 $('shakeSetting').value=shakePercent;$('shakeLabel').value=shakePercent+'%'
 $('resolutionSetting').value=Math.round(gfx.scale*100);$('scaleLabel').value=Math.round(gfx.scale*autoFactor*100)+'%'
 $('forestSetting').value=gfx.range;$('shadowSetting').checked=gfx.shadows;$('reflectSetting').value=gfx.reflect
 $('aaSetting').value=gfx.aa;$('blurSetting').checked=gfx.blur;$('glowSetting').value=gfx.glow;$('airSetting').value=gfx.air;$('windSetting').value=gfx.wind;$('fpsSetting').checked=fpsOn
}
function effectiveGfx(){
 return gfx
}
function resize(){
 camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix()
 const pix=Math.max(1,innerWidth*innerHeight),qualityRatio=Math.sqrt(gfx.budget/pix)
 const ratio=Math.min(devicePixelRatio,qualityRatio)*(gfx.scale*autoFactor)
 scale=gfx.scale*autoFactor;quality=gfx.range>.75?2:gfx.range>.6?1:0
 film.size(Math.max(8,Math.round(innerWidth*ratio)),Math.max(8,Math.round(innerHeight*ratio)),gfx.aa===2)
}
addEventListener('resize',resize);resize()
const world=createWorld(),parking=makeParking(world,scene,1+garageSpecs.length),audio=new AudioEngine(),motion=bodyFeel()
const [weather,tex]=await Promise.all([makeClimate(renderer,scene,camera,mobile),loadTerrainTextures(mobile)])
film.setSun(weather.sun);reflectionBuffers(weather.envMap,weather.reflection)
progress(28,'Valley roads, Offroad and Mountain')
await next()
dressValley(scene,world,tex)
const lowRam=mobile&&(navigator.deviceMemory??4)<=4
const biomes=dressBiomes(scene,world,lowRam)
biomes.setNight(weather.weather.night)
const [porsche,extras,forest]=await Promise.all([
 loadPorsche(scene,weather.envMap),
 Promise.all(garageSpecs.map(s=>loadGarageVehicle(scene,weather.envMap,s))),
 createForest(scene,world,renderer,mobile)
])
porsche.dimensions.gas=1
const garage=[porsche,...extras].map((car,i)=>({car,dims:car.dimensions,slot:parking.slots[i],parked:{...parking.slots[i]}}))
if(mobile)for(const entry of garage)prepareMobileVehicle(entry.car.root)
const vehicleLODs=garage.map(g=>makeVehicleLOD(g.car.root,mobile?.17:.11))
const traffic=makeTraffic(scene,world,garage,vehicleLODs)
const ambient=ambientTraffic(scene,world,vehicleLODs)
let showGrass=true
try{const saved=localStorage.getItem('flowrev.grass');if(saved!==null)showGrass=saved==='on'}catch{}
forest.setGrass(showGrass)
let activeCar=garage[0],car=activeCar.car,drive=new Drive(world)
drive.reset(activeCar.parked.x,activeCar.parked.z,activeCar.parked.yaw)
const visual=Object.assign(Object.create(drive),{wheelY:[0,0,0,0]})
function parkVisual(entry){
 const {car,parked}=entry
 const settle=wheelContact.park(car,parked)
 damage.settle(car,0);wheelContact.correct(car,settle)
 car.update(0,{lights:false,speed:0,wheelY:settle});car.cabin.visible=false
 if(entry.contact){
   entry.contact.position.set(parked.x,ground.surface(parked.x,parked.z)+.012,parked.z)
   entry.contact.quaternion.copy(car.root.quaternion);entry.contact.rotateX(-Math.PI/2)
 }
}
const shadowCanvas=document.createElement('canvas')
shadowCanvas.width=shadowCanvas.height=64
const shadowPaint=shadowCanvas.getContext('2d'),rad=shadowPaint.createRadialGradient(32,32,2,32,32,32)
rad.addColorStop(0,'rgba(0,0,0,.78)');rad.addColorStop(.55,'rgba(0,0,0,.56)');rad.addColorStop(1,'rgba(0,0,0,0)')
shadowPaint.fillStyle=rad;shadowPaint.fillRect(0,0,64,64)
const shadowTex=new T.CanvasTexture(shadowCanvas)
const shadowMat=new T.MeshBasicMaterial({map:shadowTex,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,opacity:.88})
for(const entry of garage){
 const mat=new T.Mesh(new T.PlaneGeometry(entry.dims.w*1.32,entry.dims.l*1.22),shadowMat)
 entry.contact=mat;scene.add(mat)
}
const nitroFX=makeNitro(scene),headlamps=makeHeadlamps(scene)
if(mobile)for(const light of headlamps.rig.spots)light.visible=false
film.setHeadRig(headlamps.rig)
progress(62,'Forest and road surfaces');await next()
const ground=makeGround(scene,world,tex,forest.canopyAO,weather.envMap,parking,weather.reflection,mobile),effects=makeEffects(scene,world)
const wheelContact=makeWheelContact(ground.surface,garage.map(e=>e.car))
const damage=makeDamage(scene,ground.surface,garage.map(e=>e.car))
let pendingImpact=null,lastImpactTime=-1
function queueImpact(event){if(!pendingImpact||event.into>pendingImpact.into)pendingImpact=event}
drive.onImpact=queueImpact
for(const entry of garage)parkVisual(entry)
const present={};let lastDrawPose=null
function capturePose(){return {x:drive.x,y:drive.y,z:drive.z,yaw:drive.yaw,pitch:drive.pitch,roll:drive.roll,heave:motion.pose.y,springPitch:motion.pose.pitch,springRoll:motion.pose.roll}}
function presentation(dt){
 const n=capturePose(),p=lastDrawPose,k=dt&&p&&Math.hypot(n.x-p.x,n.z-p.z)<2?clamp(carry/dtFixed):1
 for(const field of Object.keys(n)){const delta=n[field]-(p?.[field]??n[field]);present[field]=n[field]-(1-k)*(field==='yaw'?Math.atan2(Math.sin(delta),Math.cos(delta)):delta)}
}
const viewCar=new Proxy({}, {get(_obj,key){
 if(key==='slip')return drive.slipAngle
 if(key==='boosting')return drive.nitroPower>.05
 if(key==='height')return car.dimensions.h
 if(key==='length')return car.dimensions.l
 if(key==='roll')return present.roll+present.springRoll
 if(key in present)return present[key]
 return drive[key]
}})
const drivingCamera=drivingView({
 floor:(x,z)=>world.height(x,z),
 blocked:(x,z,r,h)=>h<1.7&&Boolean(staticHit(x,z,r))
},camera,viewCar,{get root(){return car.root},get eye(){return car.cockpit}})
let previousCameraHit=0
const flares=makeFlares(scene,world)
const keys=new Set(),touchHeld=new Set(),pressed=(...codes)=>codes.some(c=>keys.has(c)||touchHeld.has(c))
const {sin,cos,atan2,abs,exp,PI,hypot}=Math,dtFixed=1/120
const challenges=drivingEvents(world,scene,garage,traffic.rivalCars)
const map=makeMap(world,()=>challenges.activeRoute,()=>foot?walker:drive),walker={...parking.start}
 const motorIdle=[830,850],starterTime=[.54,.62],motorRed=[7100,7800]
let ignition=0,motorRpm=0,starterLeft=0,motorGas=0,engineType=0
const skills=makeSkills(),navfx=makeNav(scene,world,map)
const nitroScreen=document.createElement('div');nitroScreen.className='nitro-fx';document.body.append(nitroScreen)
let mode=0,lights=true,foot=true,yaw=drive.yaw,tilt=drive.pitch,yawDrag=0,angleDrag=0,drag=null
let sim=0,trip=0,carry=0,last=0,force=true,stats={},toastTimer=0,hudLast=-1,mapLast=-1,wasRear=false
let speedFov=0,walking=0,frameId=0,avg=0,windowDt=0,frames=0,interacted=false
const msg=s=>{clearTimeout(toastTimer);$('toast').hidden=false;$('toast').textContent=s;toastTimer=setTimeout(()=>$('toast').hidden=true,2050)}
function settings(){
 $('weatherGlyph').setAttribute('href',weather.weather.night?'#night':'#haze')
 $('sky').classList.toggle('is-night',!!weather.weather.night)
 $('cycleSky').textContent=$('air').textContent=weather.weather.name
 for(const b of $('weatherOptions').children)b.setAttribute('aria-pressed',String(Number(b.dataset.weather)===weather.index))
 $('quality').textContent='Graphics · '+(custom?'Custom':({auto:'Auto',ultra:'Ultra',medium:'Medium',performance:'Performance'})[profile]);syncGraphics()
 $('sound').textContent=muted?'Sound Off':'Sound On'
}
function setClimate(i){weather.set(i);biomes.setNight(weather.weather.night);force=true;settings();if(paused)render(0)}
function weatherPanel(value){
 $('weatherPanel').hidden=!value
 $('sky').setAttribute('aria-expanded',String(value))
}
function sky(){setClimate((weather.index+1)%climates.length)}
function cycle(){
 if(foot)return
 mode=(mode+1)%4;if(mode===1&&car.hasCockpit===false)mode=2;force=true;drivingCamera.reset()
 yawDrag=angleDrag=0;msg(['Close chase','Cockpit','Hood','Far chase'][mode])
}
function clearInput(){keys.clear();touchHeld.clear();drag=null}
function pause(value){
 paused=value;challenges.show(value);clearInput();last=performance.now();carry=0
 $('menu').hidden=!paused;$('hud').hidden=hidden||paused;audio.setMuted(paused||muted);weatherPanel(false);graphicsPanel(false)
 if(paused){map.overview(foot?walker:drive);settings();$('toast').hidden=true}
}
function mountVehicle(p,reverse=false){
 drive.reset(p.x,p.z,p.yaw+(reverse?PI:0));pendingImpact=null;lastImpactTime=-1;car.reset();nitroFX.reset();motion.reset();effects.reset();lastDrawPose=null;carry=0
 yaw=drive.yaw;tilt=drive.pitch;yawDrag=angleDrag=speedFov=0;force=true;foot=false
 drivingCamera.reset();previousCameraHit=0;hudLast=-1;clearInput();if(paused)pause(false)
 adaptHold=performance.now()+2600;frames=windowDt=0;render(0)
}
function nearCar(){
 let closest=null,best=3.75
 for(const entry of garage){
  const d=hypot(walker.x-entry.parked.x,walker.z-entry.parked.z)
  if(d<best){best=d;closest=entry}
 }
 return closest
}
const staticHit=world.collision
world.collision=(x,z,r)=>{
 let hit=staticHit(x,z,r)
 const trafficHit=traffic.collision(x,z,r)
 if(trafficHit&&(!hit||trafficHit.depth>hit.depth))hit=trafficHit
 const ambientHit=ambient.collision(x,z,r)
 if(ambientHit&&(!hit||ambientHit.depth>hit.depth))hit=ambientHit
 for(const entry of garage){
  if(entry===activeCar&&!foot)continue
  const {parked:p,dims}=entry,dx=x-p.x,dz=z-p.z,w=dims.w*.49
  if(dx*dx+dz*dz>(dims.l+r+1)**2)continue
  const s=sin(p.yaw),c=cos(p.yaw),along=clamp(dx*s+dz*c,w-dims.l*.5,dims.l*.5-w)
  const a=dx-along*s,b=dz-along*c,d=hypot(a,b),depth=w+r-d
  if(depth>0&&(!hit||depth>hit.depth))hit={nx:d>1e-6?a/d:c,nz:d>1e-6?b/d:-s,depth}
 }
 return hit
}
function enter(entry){
 activeCar=entry;car=entry.car;engineType=garage.indexOf(entry);ignition=motorRpm=motorGas=starterLeft=0
 // The BMW shares the GT-R handling setup. Porsche uses Alderwick's solver.
 drive=entry.dims.drivetrain==='sport'?new SportDrive(world,entry.dims.handling):new Drive(world,entry.dims)
 drive.onImpact=queueImpact
 Object.setPrototypeOf(visual,drive)
 car.root.visible=true
 mountVehicle(entry.parked)
 mode=0;msg(car.root.name+' · Driving')
}
function leave(){
 if(foot){
  const entry=nearCar()
  if(!entry){msg('Walk up to a car door');return}
  enter(entry);return
 }
 if(abs(drive.speed)>1.2){msg('Stop the car to exit');return}
 const a=drive.yaw,side=car.dimensions.w*.5+.79
 let spot
 for(const [u,v] of [[-side,0],[side,0],[0,car.dimensions.l*.5+.75],[0,-car.dimensions.l*.5-.75]]){
  const x=drive.x+cos(a)*u+sin(a)*v,z=drive.z-sin(a)*u+cos(a)*v
  if(!world.collision(x,z,.32)){spot={x,z};break}
 }
 if(!spot){msg('Not enough room to exit here');return}
 Object.assign(activeCar.parked,{x:drive.x,z:drive.z,yaw:drive.yaw})
 parkVisual(activeCar)
 Object.assign(walker,spot,{yaw:atan2(spot.x-drive.x,spot.z-drive.z),pitch:-.08})
 drive.speed=drive.vx=drive.vz=0;drive.hit=0
 foot=true;ignition=motorRpm=motorGas=starterLeft=0;force=true;yawDrag=angleDrag=0;motion.reset();drivingCamera.reset();clearInput()
}
function startMotor(){
 if(foot||paused||ignition===1)return
 if(ignition===2){if(abs(drive.speed)>1.2)return;ignition=motorRpm=motorGas=0;drive.speed=drive.vx=drive.vz=0;drive.hit=0}
 else {engage();ignition=1;starterLeft=starterTime[engineType];motorRpm=200;motorGas=0}
 hudLast=-1;hud()
}
function act(code){
 if(code==='Escape')challenges.cancel()
 if(code==='Escape'&&!$('graphicsPanel').hidden){graphicsPanel(false);return}
 if(code==='Escape'&&!$('weatherPanel').hidden){weatherPanel(false);return}
 if(['KeyM','Escape','KeyP'].includes(code)){weatherPanel(false);pause(!paused);return}
 if(code==='KeyT')return
 if(paused)return
 switch(code){
 case 'KeyG':challenges.start();break
 case 'KeyR':resetCar();break
 case 'KeyC':cycle();break
 case 'KeyF':leave();break
 case 'KeyE':if(!foot)startMotor();break
 case 'KeyI':startMotor();break
 case 'KeyH':hidden=!hidden;$('hud').hidden=hidden;break

 case 'KeyL':lights=!lights;msg(lights?'Headlights on':'Headlights off');break
 case 'KeyV':$('sound').click();break
 }
}
function startInCar(){
 enter(garage[0]);engage();ignition=2;motorRpm=motorIdle[engineType];mode=0
}
function resetCar(){
 if(foot)return
 let best=null,d=Infinity
 for(const path of world.paths)for(const p of path.points){const k=(p.x-drive.x)**2+(p.z-drive.z)**2;if(k<d){d=k;best=p}}
 // face the road in whichever direction the car was already heading
 mountVehicle(best,cos(drive.yaw-best.yaw)<0);msg('Car reset to road')
}
function engage(){
 if(!interacted){interacted=true;audio.start()}
 else if(audio.ctx?.state==='suspended')audio.start()
}
addEventListener('keydown',e=>{
 if(welcoming){if(e.code==='Escape'){graphicsPanel(false);$('welcomeGuide').hidden=true}return}
 if(touchUI.editing||e.ctrlKey||e.metaKey||e.altKey||e.code==='F11')return
 if(e.code==='Space'||e.code.startsWith('Arrow'))e.preventDefault()
 if(e.repeat)return
 engage();keys.add(e.code);act(e.code)
})
addEventListener('keyup',e=>keys.delete(e.code))
addEventListener('pointerdown',engage)
addEventListener('blur',()=>{clearInput();if(interacted&&!welcoming)pause(true)})
document.addEventListener('visibilitychange',()=>{if(document.hidden&&!welcoming)pause(true);last=performance.now()})
canvas.oncontextmenu=e=>e.preventDefault()
canvas.onpointerdown=e=>{drag={id:e.pointerId,x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId)}
canvas.onpointermove=e=>{
 if(drag?.id!==e.pointerId)return
 const a=(drag.x-e.clientX)*.006,b=(drag.y-e.clientY)*.004
 if(foot){walker.yaw+=a;walker.pitch=clamp(walker.pitch+b,-1.2,1.25)}
 else if(mode===2){yawDrag+=a;angleDrag=clamp(angleDrag+b,-1,.5)}else drivingCamera.look(-a,-b,sim)
 drag.x=e.clientX;drag.y=e.clientY
}
canvas.onlostpointercapture=()=>drag=null
const touchUI=mobileControls($('touch'),$('touchLayout'),(code,down,hold)=>{
 if(!down){touchHeld.delete(code);return}
 if(paused||touchUI.editing)return
 engage()
 if(hold)touchHeld.add(code)
 else act(code)
})
$('touchEdit').onclick=()=>{
 graphicsPanel(false);clearInput()
 const restore=paused
 pause(false)
 touchUI.edit(()=>{clearInput();if(restore)pause(true)})
}
$('pauseButton').onclick=$('navMap').onclick=()=>pause(true);$('resume').onclick=()=>pause(false)
$('sky').onclick=$('cycleSky').onclick=()=>weatherPanel($('weatherPanel').hidden);$('view').onclick=cycle
$('boarding').onclick=()=>{if(foot)leave()}
$('engineToggle').onclick=startMotor
for(const [i,p] of climates.entries()){
 if(climates.length===1)continue
 const button=document.createElement('button'),title=document.createElement('strong'),hint=document.createElement('small')
 button.type='button';button.className='weather-option';button.dataset.weather=String(i)
 const icon=document.createElementNS('http://www.w3.org/2000/svg','svg'),glyph=document.createElementNS('http://www.w3.org/2000/svg','use')
 icon.setAttribute('class','preset-icon');icon.setAttribute('aria-hidden','true')
 glyph.setAttribute('href',p.night?'#night':'#haze');icon.append(glyph);button.append(icon)
 title.textContent=p.name;hint.textContent=p.hint
 button.append(title,hint);button.onclick=()=>setClimate(i);$('weatherOptions').append(button)
}
$('weatherClose').onclick=()=>weatherPanel(false)
$('weatherForest').hidden=true
addEventListener('pointerdown',e=>{
 if(!$('weatherPanel').hidden&&e.target instanceof Element&&!e.target.closest('#weatherPanel,#sky,#cycleSky'))weatherPanel(false)
})
$('quality').onclick=()=>graphicsPanel($('graphicsPanel').hidden)
$('graphicsClose').onclick=()=>graphicsPanel(false)
$('welcomeSettings').onclick=()=>graphicsPanel(true)
$('welcomeControls').onclick=()=>{$('welcomeGuide').hidden=false}
$('guideClose').onclick=()=>{$('welcomeGuide').hidden=true}
$('backWelcome').onclick=()=>{
 welcoming=true;$('menu').hidden=true;$('hud').hidden=true;$('welcome').hidden=false
 graphicsPanel(false);clearInput();menuScene?.show()
}
$('startGame').onclick=()=>{
 welcoming=false;$('welcome').hidden=true;$('welcomeGuide').hidden=true
 menuScene?.hide();pause(false);force=true
 if(foot&&trip===0)startInCar()
}
for(const b of document.querySelectorAll('[data-fullscreen]'))b.onclick=()=>toggleFullscreen()
for(const type of ['fullscreenchange','webkitfullscreenchange'])document.addEventListener(type,()=>resize())
addEventListener('orientationchange',()=>setTimeout(resize,300))
for(const b of document.querySelectorAll('[data-gfx]'))b.onclick=()=>setGfx(b.dataset.gfx)
for(const [id,prop,type] of [['resolutionSetting','scale','range'],['forestSetting','range','select'],['shadowSetting','shadows','checkbox'],['reflectSetting','reflect','select'],['aaSetting','aa','select'],['blurSetting','blur','checkbox'],['glowSetting','glow','select'],['airSetting','air','select'],['windSetting','wind','select']]){
 const control=$(id)
 control.onchange=()=>{
  gfx[prop]=type==='range'?Number(control.value)/100:type==='checkbox'?control.checked:Number(control.value)
  custom=true;autoFactor=1;resize();settings();force=true;if(paused)render(0)
 }
}
$('shakeSetting').oninput=()=>{shakePercent=Number($('shakeSetting').value);$('shakeLabel').value=shakePercent+'%';try{localStorage.setItem('flowrev.camera.shake',String(shakePercent))}catch{}}
$('grassSetting').checked=showGrass
$('grassSetting').onchange=()=>{
 showGrass=$('grassSetting').checked;forest.setGrass(showGrass)
 try{localStorage.setItem('flowrev.grass',showGrass?'on':'off')}catch{}
 force=true
}
$('fpsSetting').onchange=()=>{fpsOn=$('fpsSetting').checked;$('fpsReadout').hidden=!fpsOn;if(fpsOn)$('fpsReadout').value='FPS · '+Math.round(avg)}
$('sound').onclick=()=>{muted=!muted;audio.setMuted(muted||paused);settings()}
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();pause(true);msg('Recovering graphics')})
canvas.addEventListener('webglcontextrestored',()=>location.reload())
const input={}
function advance(dt){
 input.throttle=+pressed('KeyW','ArrowUp')*(car.dimensions.gas||1);input.brake=+pressed('KeyS','ArrowDown')
 input.turn=+pressed('KeyA','ArrowLeft')-pressed('KeyD','ArrowRight')
 input.handbrake=pressed('Space');input.nitro=pressed('ShiftLeft','ShiftRight')
 if(!foot&&!ignition&&(input.throttle||input.brake))startMotor()
 if(challenges.counting&&!foot){input.throttle=0;input.brake=1;input.nitro=false;input.handbrake=true}
 if(input.throttle||input.brake||foot)$('help').style.opacity=0
 if(foot){
  walker.yaw+=dt*1.6*(+pressed('KeyQ')-pressed('KeyE'))
  const r=walker.yaw,s=sin(r),c=cos(r),v=input.throttle-input.brake,t=-input.turn
  const d=(input.nitro?6.5:2.35)*dt/Math.max(1,hypot(v,t))
  let x=walker.x+d*(t*c-v*s),z=walker.z+d*(-v*c-t*s)
  const hit=world.collision(x,z,.29)
  if(hit){x+=hit.nx*hit.depth;z+=hit.nz*hit.depth}
  if(abs(x)<2140&&abs(z)<1400){
   walker.x=x;walker.z=z;walking+=hypot(t,v)*d
  }
 }else{
  if(ignition===1){
   starterLeft-=dt;motorRpm=215+62*Math.sin((starterTime[engineType]-starterLeft)*42)
   if(starterLeft<=0){ignition=2;motorRpm=motorIdle[engineType]*1.43;hudLast=-1}
  }
  if(ignition===2){
   const stationary=abs(drive.speed)<.85,freeRev=stationary&&input.throttle>0&&(input.brake>0||input.handbrake)
   motorGas=input.throttle
   const damageHandling=damage.handling(car)
   drive.wheelDamage=damageHandling
   input.throttle*=(.88+.12*clamp(abs(drive.speed)/7))*damage.traction(car)
   if(damageHandling.n){
    const pull=damageHandling.bias*T.MathUtils.smoothstep(abs(drive.speed),.12,2.8)*Math.sign(drive.speed||1)
    input.turn=clamp(input.turn*damageHandling.steer+pull,-1,1);input.nitro=false;
   }
   if(freeRev){input.throttle=input.brake=0;input.handbrake=true;input.nitro=false;drive.speed=drive.vx=drive.vz=0}
   carry+=dt
   while(carry+1e-9>=dtFixed){lastDrawPose=capturePose();drive.step(dtFixed,input);motion.step(drive,dtFixed);carry=Math.max(0,carry-dtFixed);trip+=abs(drive.speed)*dtFixed}
   const idle=motorIdle[engineType],red=motorRed[engineType]
   const aim=freeRev?idle+.91*(red-idle)*motorGas:stationary&&motorGas<.05?idle:clamp(drive.rpm+(idle-850),idle,red)
   motorRpm+=(aim-motorRpm)*(1-exp(-dt*(freeRev?5.6:aim>motorRpm?12:6)))
  }else{carry=0;motorGas=0}
  if(abs(drive.x)>2150||abs(drive.z)>1405){
   drive.x=clamp(drive.x,-2150,2150);drive.z=clamp(drive.z,-1405,1405)
   drive.speed=drive.vx=drive.vz=0;drive.hit=1
  }
 }
 if(!foot&&ignition===2)challenges.update(dt,drive)
 if(!foot)skills.update(dt,drive,false,traffic)
 sim+=dt
}
const target=new T.Vector3(),local=new T.Vector3(),lightingAnchor=new T.Vector3()
const wheelPosePosition=new T.Vector3(),wheelPoseRotation=new T.Quaternion()
function position(dt){
 presentation(dt)
 const rear=pressed('KeyB')&&!foot,inside=mode===1&&!foot&&!rear
 drivingCamera.select([1,3,0,2][mode])
 drive.inside=inside;drive.lights=lights;drive.time=sim;drive.wet=weather.weather.wet
 if(!foot){
  const v={y:present.heave,pitch:present.springPitch,roll:present.springRoll},{z,track}=car.dimensions
  car.root.visible=true;car.root.position.set(present.x,present.y+v.y+.003,present.z)
  car.root.rotation.set(present.pitch+v.pitch,present.yaw,present.roll+v.roll,'YXZ')
  for(let i=0;i<4;i++){
   const j=i>>1,side=i&1?1:-1
   visual.wheelY[i]=clamp((drive.wheelY?.[i]||0)-v.y+v.pitch*z[j]-v.roll*track[j]*side,-.135,.15)
  }
  if(!drive.airborne){
   const fade=T.MathUtils.smoothstep(abs(drive.speed),.16,1.8)
   if(fade<1){
    wheelPosePosition.copy(car.root.position);wheelPoseRotation.copy(car.root.quaternion)
    const settle=wheelContact.park(car,{x:present.x,z:present.z,yaw:present.yaw})
    car.root.position.lerp(wheelPosePosition,fade);car.root.quaternion.slerp(wheelPoseRotation,fade)
    for(let i=0;i<4;i++)visual.wheelY[i]=T.MathUtils.lerp(settle[i],visual.wheelY[i],fade)
   }
  }
  damage.settle(car,dt,drive.airborne)
  wheelContact.correct(car,visual.wheelY,!drive.airborne)
  car.update(dt,visual)
 }
 const focus=foot?walker:drive
 for(const entry of garage){
  if(entry===activeCar&&!foot){entry.contact.visible=false;continue}
  entry.contact.visible=entry.car.root.visible=(entry.parked.x-focus.x)**2+(entry.parked.z-focus.z)**2<14161
 }
 const r=drive.yaw-drive.slipAngle*.36
 yaw+=atan2(sin(r-yaw),cos(r-yaw))*(force?1:1-exp(-dt*9))
 tilt+=(drive.pitch-tilt)*(force?1:1-exp(-dt*6))
 if(!drag){yawDrag*=exp(-dt*4);angleDrag*=exp(-dt*4)}
 const v=clamp(abs(drive.speed)/72),lateral=drive.lateralG
 speedFov+=(v*9+drive.nitroPower*9-speedFov)*(1-exp(-dt*5))
 const kick=drive.hit*.061*sin(sim*23)*shakePercent/100
 const cam=camera.position
 camera.near=inside?.026:.152;camera.far=gfx.range<.53?950:gfx.range<.8?1550:2290
 if(foot){
  cam.set(walker.x,world.height(walker.x,walker.z)+1.68+.032*sin(walking*3.2),walker.z)
  camera.rotation.set(walker.pitch,walker.yaw,0,'YXZ');camera.fov=69
 }else if(!rear&&mode===2){
  local.set(0,1.067,-1.13)
  cam.copy(local).applyQuaternion(car.root.quaternion).add(car.root.position)
  camera.rotation.set(drive.pitch-.075+angleDrag+kick*.29,drive.yaw+clamp(yawDrag,-1.9,1.9),drive.roll*.79-lateral*.007,'YXZ')
  camera.fov=66+speedFov*.5
 }else{
  const hit=drive.hit||0
  if(hit>previousCameraHit+.1)drivingCamera.impact(hit)
  previousCameraHit=hit
  camera.fov=drivingCamera.update(dt,sim,rear,present.pitch+.35*present.springPitch,shakePercent/100)
 }
 wasRear=rear
 camera.fov+=clamp(1.29-camera.aspect,0,.8)*25;camera.updateProjectionMatrix();camera.updateMatrixWorld()
 car.cabin.visible=inside
}
function hud(){
 if(hidden||sim-hudLast<.043&&!force)return
 const player=foot?walker:drive
 $('cluster').hidden=foot;$('help').hidden=foot
 const near=foot?nearCar():null
 const board=$('boarding')
 board.hidden=!foot||!near
 board.disabled=!near
 board.textContent=near?(mobile?'Enter ':'F · Enter ')+near.car.root.name:mobile?'Walk up to a car':'WASD · Walk up to a car'
 $('place').textContent=names[world.info(player.x,player.z).zone]
 $('speed').textContent=Math.round(abs(drive.speed)*3.6);$('gear').textContent=drive.gear<0?'R':drive.gear
 $('distance').textContent=(trip/1000).toFixed(1)+' KM'
 const engineButton=$('engineToggle')
 engineButton.hidden=foot||mobile||(ignition===2&&abs(drive.speed)>1.2);engineButton.disabled=ignition===1
 engineButton.textContent=ignition===1?'Starting…':ignition===2?'E · Stop engine':'E · Start engine'
 touchUI.setIgnition(ignition,abs(drive.speed)>1.2)
 $('rpm').style.transform='scaleX('+clamp(motorRpm/motorRed[engineType])+')'
 $('charge').style.transform='scaleX('+clamp(drive.boost)+')';$('nitroPercent').textContent=Math.round(clamp(drive.boost)*100)+'%';$('charge').parentElement.setAttribute('aria-valuenow',String(Math.round(clamp(drive.boost)*100)))
 if(force||sim-mapLast>=(mobile?.20:gfx.range<.6?.10:.05)){
  map.update(player,drive,foot,foot?garage.map(e=>e.parked):[]);mapLast=sim
 }
 hudLast=sim
}
function render(dt){
 traffic.update(paused?0:dt,foot?walker:drive,camera,audio)
 ambient.update(paused?0:dt,foot?walker:drive)
 touchUI.sync(!foot);position(dt)
 challenges.proximity(foot?walker:drive,foot,paused,ignition===2)
 if(pendingImpact){
  if(!foot&&sim-lastImpactTime>.16){damage.impact(car,pendingImpact);lastImpactTime=sim}
  pendingImpact=null
 }
 damage.update(dt)
 const {x,y,z,yaw:a}=drive,wet=weather.weather.wet
 ground.update(present.x,present.y,present.z,present.yaw,wet,weather.weather.forest)
 const opt=effectiveGfx()
 const anchor=foot?walker:drive
 lightingAnchor.set(anchor.x,world.height(anchor.x,anchor.z),anchor.z)
 ground.setDetail(anchor.x,anchor.z,mobile||opt.range<.54)
 if(renderer.shadowMap.enabled!==opt.shadows){renderer.shadowMap.enabled=opt.shadows;renderer.shadowMap.needsUpdate=true}
 if(force||frameId%3===0)renderer.shadowMap.needsUpdate=true
 forest.update(camera,dt,sim,opt.range,opt.wind*(.71+.52*weather.weather.rain+.22*weather.weather.forest),foot?walker:drive)
 weather.update(lightingAnchor,forest,opt.reflect===0?-1:opt.reflect,force,dt)
 ground.uniform.reflectLevel.value=opt.reflect===0?0:opt.reflect===1?.72:1
 headlamps.update(car,weather.weather,!foot&&lights,!mobile&&opt.shadows)
 setHeadReflections(weather.envMap,headlamps.rig)
 const lampRig=headlamps.rig,headContrast=1.-Math.min(.82,weather.weather.ambient*.42)
 ground.uniform.headFill.value=lampRig.power*(opt.shadows?.46:.65)*headContrast
 ground.uniform.headNear.value=lampRig.power*(.26+.29*headContrast)
 ground.uniform.headNose.value=lampRig.nose;ground.uniform.headSpacing.value=lampRig.spacing
 ground.uniform.headProfile.value.set(lampRig.halfWidth,lampRig.spread,lampRig.reach)
 effects.update(dt,drive,wet)
 flares.update(sim,camera,canvas.height,true)
 nitroFX.update(car,drive,!foot&&ignition===2,motorRpm,motorGas,dt,weather.weather,profile)
 ground.uniform.boostGlow.value=nitroFX.stats.blue||0
 ground.uniform.exhaustGlow.value=nitroFX.stats.warm||0
 film.protectCar(foot||drive.inside||mode===2||wasRear?null:car.root,car.dimensions)
 const leanMobile=mobile&&!opt.shadows&&!opt.blur&&opt.glow===0&&opt.air===0
 stats=leanMobile
  ?(opt.aa?film.drawMobile(weather.weather):film.drawFast(weather.weather))
  :film.draw(dt,sim,drive,weather.weather,drive.inside,opt.aa,opt.blur,opt.glow,opt.air)
 biomes.update(camera.position)
 navfx.update(dt,foot?walker:drive,challenges.activeRoute,foot||paused||welcoming)
 nitroScreen.classList.toggle('on',!foot&&!paused&&drive.nitroPower>.12)
 hud();force=false;frameId++
}
function run(now){
 if(!active)return
 if(graphicsLost){last=now;requestAnimationFrame(run);return}
 if(!paused&&mobile&&!gfx.shadows&&now-last<31){requestAnimationFrame(run);return}
 try{
 const elapsed=Math.max(0,(now-last)/1000)
 last=now
 if(!paused){
  const dt=Math.min(.1,elapsed)
  timing.begin(fpsOn)
  if(!touchUI.editing)advance(dt);render(dt)
  timing.end()
  if(interacted)audio.update(dt,drive,car===porsche?0:2,foot?0:ignition,motorRpm,motorGas)
  windowDt+=elapsed;frames++
  if(windowDt>=1.75){
   avg=frames/windowDt
   if(fpsOn)$('fpsReadout').value='FPS '+Math.round(avg)+' | CPU '+timing.cpu.toFixed(1)+' ms'+(timing.gpu===null?'':' | GPU '+timing.gpu.toFixed(1)+' ms')
   if(profile==='auto'&&!custom&&frameId>32&&performance.now()>adaptHold){
    const target=mobile||lowSpec?30:55
    slowWindows=avg<target*.9?slowWindows+1:0
    fastWindows=avg>target*(mobile?.98:1.12)?fastWindows+1:0
    const floorTier=lowSpec&&!mobile?2:0
    let changed=false
    if(mobile&&avg<15&&autoTier<2){
     autoTier=2;gfx=autoProfile(2);autoFactor=.72;changed=true;slowWindows=fastWindows=0
    }else if(slowWindows>=2){
     if(autoFactor>minScale+.02)autoFactor=Math.max(minScale,autoFactor-.10)
     else if(autoTier<2){autoTier++;gfx=autoProfile(autoTier);autoFactor=.86}
     changed=true;slowWindows=fastWindows=0
    }else if(fastWindows>=6){
     if(autoFactor<.99){autoFactor=Math.min(1,autoFactor+.07);changed=true}
     else if(autoTier>floorTier){autoTier--;gfx=autoProfile(autoTier);autoFactor=.90;changed=true}
     fastWindows=0
    }
    if(changed){
     resize();$('scaleLabel').value=Math.round(gfx.scale*autoFactor*100)+'%'
     adaptHold=performance.now()+3500
    }
   }
   frames=windowDt=0
  }
 }
 requestAnimationFrame(run)
 }catch(e){active=false;window.flowrevReportError?.(e)}
}
progress(80,'Reflections and instruments')
settings();render(0);await next()
progress(94,'Getting ready to drive')
const startOnFoot=foot;foot=false;mode=1;render(0);foot=startOnFoot;mode=0;render(0)
 // Warm all programs and immutable buffers, including the pass and the distant tile rings.
 const viewDir=new T.Vector3()
 for(const p of mobile?[]:[world.at(3,197),world.at(0,1310),world.at(1,275)]){
  camera.position.set(p.x,p.y+1.8,p.z)
  viewDir.copy(camera.position);viewDir.x+=p.dx;viewDir.z+=p.dz
  camera.lookAt(viewDir);camera.updateMatrixWorld()
  forest.update(camera,0,0);film.draw(0,0,drive,weather.weather,false)
 }
 force=true;render(0)
await next()
if(foot)$('help').style.opacity=0
progress(100,'Ready')
gameReady=true;welcoming=true;paused=true;$('hud').hidden=true;$('welcome').hidden=false
$('loading').hidden=true;window.chrome?.webview?.postMessage('ready')
if(new URLSearchParams(location.search).has('test')){
 window.flowrev={get drive(){return drive},get car(){return car},walker,garage,parking,motion,world,forest,nitroFX,headlamps,renderer,camera,scene,weather,map,audio,ground,wheelContact,effects,damage,film,render,advance,act,pause,
  setClimate,setGfx,get gfx(){return {...gfx,profile,autoFactor,mobile}},
  get state(){return {avg,sim,frameId,scale,paused,foot,mode,trip,stats,quality,lights,muted,shakePercent,ignition,motorRpm,motorGas,engineType,mem:renderer.info.memory}},
  stop(){active=false},start(){if(!active){active=true;last=performance.now();requestAnimationFrame(run)}}}
}
last=performance.now();requestAnimationFrame(run)


















