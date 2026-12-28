// UltraDrive 2013 Veneno. Cars in the donor use +Z forward, while Alderwick
// moves toward -Z. A local Rapier road keeps the original wheel and suspension
// simulation independent of the display mesh, including its shorter wheelbase.
import RAPIER from './drivingRapier.js'
import {profile,rig,surfaces} from './drivingProfiles.js'
import {suspension} from './suspension.js'
import {createVehicle} from './drivingTyres.js'
import {assistedThrottle,limitedSpeed} from '../driving-assist.js'

await RAPIER.init()

const hz=120,step=1/hz,G=9.81
const states=new WeakMap()
const {min,max,abs,sign,sin,cos,hypot,atan2}=Math
const limit=(x,a,b)=>min(b,max(a,x))
const approach=(x,y,rate,dt)=>x<y?min(x+rate*dt,y):max(x-rate*dt,y)
const delta=(a,b)=>atan2(sin(b-a),cos(b-a))
const heading=q=>atan2(2*(q.w*q.y+q.x*q.z),1-2*(q.y*q.y+q.x*q.x))
const surfaceFor=id=>id==='road'?surfaces.asphalt:id==='city'?surfaces.sidewalk:surfaces[id]||surfaces.grass
const tune={
 mass:profile.mass,idle:profile.engine.idleRpm,redline:profile.engine.redlineRpm,limit:profile.engine.limiterRpm,
 torque:profile.engine.torqueCurve,ratios:profile.gearbox.ratios,reverse:profile.gearbox.reverse,
 shift:profile.gearbox.shiftTime,final:profile.gearbox.finalDrive,brakeAssist:profile.arcade.brakeAssist,
 lock:profile.steering.maxAngle,top:profile.arcade.terminalKph,forwardLimit:profile.arcade.forward.maxSpeed,
 accel:profile.arcade.forward.accel,boost:profile.arcade.nitro.accel
}

function simulation(){
 const world=new RAPIER.World({x:0,y:-G,z:0}),events=new RAPIER.EventQueue(true)
 world.timestep=step
 world.numSolverIterations=4
 const ground=world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0,-.5,0))
 world.createCollider(RAPIER.ColliderDesc.cuboid(2000,.5,2000).setFriction(1),ground)
 let listener
 const state={
  world,events,surface:surfaces.asphalt,speed:0,slip:0,yaw:0,turn:0,
  getSurface(){return state.surface},
  addStepListener(l){listener=l},
  removeStepListener(){listener=null},
  tick(dt){
   if(dt!==world.timestep)world.timestep=dt
   listener.preStep(dt)
   world.step(events)
   events.clear()
  }
 }
 const vehicle=state.vehicle=createVehicle({
  RAPIER,physics:state,config:structuredClone(profile),rig,
  spawn:{position:[0,.08,0],yaw:0}
 })
 // Same 90 fixed steps with the parking brake held as the donor spawn.
 vehicle.setInput({throttle:0,brake:0,steer:0,handbrake:1})
 for(let i=0;i<90;i++)state.tick(step)
 state.yaw=heading(vehicle.body.rotation())
 state.restY=vehicle.body.translation().y
 state.springs=suspension(state)
 state.grade=null
 return state
}

export function configureDrive(car,spec={}){
 car.model=spec.name||'turbo'
 car.tune=tune
 car.width=spec.w||2.04;car.length=spec.l||4.56;car.height=spec.h||1.306
 car.zAxles=spec.z||[-1.26,1.19];car.track=spec.track||[.795,.806]
 car.base=abs(car.zAxles[1]-car.zAxles[0])
 // The render shell uses the Porsche's axle stations and reversed Z axis.
 const bodyCentreZ=-profile.centerOfMass[2]
 car.cgHeight=profile.centerOfMass[1]
 car.toFront=bodyCentreZ-car.zAxles[0]
 car.toRear=car.zAxles[1]-bodyCentreZ
 car.radius=spec.radius?.[1]||spec.r||.359
 car.dynamicWheelbase=rig.wheelbase
}
export function disposeDrive(car){
 const s=states.get(car)
 if(!s)return
 s.events.free()
 s.world.free()
 states.delete(car)
}
export function resetDrive(car){
 if(!car.tune)configureDrive(car)
 disposeDrive(car)
 Object.assign(car,{
  speed:0,input:0,steeringCommand:0,gas:0,throttleInput:0,brakeInput:0,pedal:0,brakeLoad:0,
  handbrake:false,steer:0,braking:false,rpm:car.engine===false?0:tune.idle,gear:1,shift:0,
  slip:0,yawRate:0,drifting:false,driftDir:0,nitro:car.nitro??1,nitroActive:0,boosting:false,
  lateralG:0,longitudinalG:0,automatic:car.automatic??true,assists:car.assists??true,starting:0,
  launch:'off',needle:0,grade:'',horn:false,gradeAngle:0,heat:0,escActive:false,absActive:false,tcsActive:false,
  rearAxle:{kappa:0,fx:0},frontAxle:{kappa:0,fx:0},groundContacts:0,forwardSpeed:0,
  rideY:null,ridePitch:null,rideRoll:null,wheelTravel:[0,0,0,0],
  airborne:false,lift:0,flightPitch:0,landing:0,verticalSpeed:0
 })
}
function ready(car){
 if(!states.has(car)){
  const s=simulation()
  states.set(car,s)
  s.vehicle.addNitro(limit(car.nitro??1,0,1)-1)
  s.vehicle.setAutomatic(car.automatic)
 }
 return states.get(car)
}
export function shiftDrive(car,dir){
 if(car.automatic||!car.engine||!dir)return false
 const {vehicle:v}=ready(car),box=v.drivetrain
 v.setAutomatic(false)
 return box.requestShift(box.state.gear+sign(dir))
}

// Control.js owns world-space movement and collision response. Feed externally
// changed speed/slip/yaw back into Rapier rather than restoring pre-impact speed.
function syncImpact(s,car){
 if(s.speed===car.speed&&s.slip===car.slip&&s.turn===car.yawRate)return
 const v=s.vehicle,body=v.body,old=body.linvel(),rot=body.angvel()
 const angle=s.yaw-car.slip
 body.setLinvel({x:car.speed*sin(angle),y:old.y,z:car.speed*cos(angle)},true)
 body.setAngvel({x:rot.x,y:car.yawRate,z:rot.z},true)
 if(abs(car.speed)<abs(s.speed)*.2){
  for(const wheel of v.wheels){
   wheel.omega=car.speed/wheel.radius
   wheel.kappa=wheel.tanAlpha=wheel.slipCombined=0
  }
  v.drivetrain.state.locked=false
 }
 return true
}

function controls(car,v,dt,turn,gas,brake,hand,nitro,analog){
 const t=limit(abs(v.telemetry.speed)/38,0,1)
 const rise=3.8-1.6*t,release=7-1.3*t
 const input=analog?sign(turn)*abs(turn)**1.6:turn
 const rate=analog?9:!turn?release:car.input*turn<0?release+rise:rise
 car.steeringCommand=car.input=approach(car.input,input,rate,dt)
 const pedal=max(+gas,+nitro)
 car.throttleInput=approach(car.throttleInput,pedal,analog?12:pedal?5:9,dt)
 car.brakeInput=approach(car.brakeInput,+brake,analog?22:20,dt)
 const a=v.config.assists
 a.abs=a.tcs=!!car.assists
 a.countersteer=car.assists?profile.assists.countersteer:0
 a.esc=car.assists?profile.assists.esc:0
 v.setAutomatic(car.automatic)
 v.setInput({throttle:car.throttleInput,brake:car.brakeInput,steer:car.input,
  handbrake:+hand,nitro:+nitro,assistLevel:analog?.7:1})
}
function axle(out,a,b){
 out.fx=a.fx+b.fx;out.fy=a.fy+b.fy
 out.kappa=(a.kappa+b.kappa)*.5
 out.load=a.Fz+b.Fz
 out.combined=(a.slipCombined+b.slipCombined)*.5
}
function dynamics(car,s,dt){
 const v=s.vehicle,t=v.telemetry,body=v.body
 const yaw=heading(body.rotation()),vel=body.linvel()
 const forward=vel.x*sin(yaw)+vel.z*cos(yaw)
 const speed=hypot(vel.x,vel.z)*(forward<0?-1:1)
 const slip=abs(speed)<.02?0:delta(atan2(vel.x*sign(speed),vel.z*sign(speed)),yaw)
 car.forwardSpeed=forward
 // Suppress stationary wheel jitter in the city transform only.
 car.speed=s.speed=abs(speed)<.02&&!car.throttleInput?0:speed
 car.slip=s.slip=slip
 car.yawRate=s.turn=delta(s.yaw,yaw)/dt
 s.yaw=yaw
 car.rpm=t.rpm;car.gear=t.gear
 car.shift=t.shifting?limit(v.drivetrain.state.shiftTimer/tune.shift,0,1):0
 car.steer=t.steer;car.gas=t.throttle;car.pedal=t.brake
 car.handbrake=v.input.handbrake>.1;car.braking=car.handbrake||car.pedal>.05
 car.brakeLoad=car.handbrake?0:car.pedal
 car.nitro=t.nitroCharge;car.nitroActive=t.nitro;car.boosting=!!t.nitro
 car.drifting=t.drifting;car.driftDir=t.driftDir
 car.launch=t.launch;car.needle=t.launchNeedle;car.grade=t.launchGrade
 car.escActive=t.escActive;car.absActive=t.absActive;car.tcsActive=t.tcsActive
 car.longitudinalG=t.longitudinalG;car.lateralG=t.lateralG
 car.groundContacts=t.wheelsOnGround
 axle(car.frontAxle,v.wheels[0],v.wheels[1]);axle(car.rearAxle,v.wheels[2],v.wheels[3])
 const p=body.translation()
 // The solver runs in a moving tangent frame. Read actual spring extension,
 // free flight and touchdown from the ray contacts, independently of wheel spin.
 const lift=max(0,p.y-s.restY),wasFlying=car.airborne
 car.airborne=car.groundContacts===0&&lift>.045
 car.landing=wasFlying&&car.groundContacts>0?max(0,-car.verticalSpeed):0
 car.verticalSpeed=vel.y
 car.lift=car.airborne?lift:max(0,lift-.006)*limit(lift/.083,0,1)
 car.flightPitch=limit(car.airborne?(car.flightPitch+s.gradeDelta)*Math.exp(-1.4*dt):approach(car.flightPitch,0,1.4,dt),-.25,.25)
 if(abs(p.x)>512||abs(p.z)>512)body.setTranslation({x:0,y:p.y,z:0},true)
}
export function impactDrive(car,deltaSpeed,side=0,longitudinal){
 states.get(car)?.springs.strike(car,deltaSpeed,side,longitudinal)
}
export function stepDrive(car,dt,turn,gas,back,hand,surface,wet,nitro=false,grade=0,analog=false,floor,height){
 if(!(dt>0)||car.engine===false)return
 const s=ready(car)
 const impact=syncImpact(s,car)
 s.surface=surfaceFor(surface)
 // The donor's stock weatherGrip already includes its road factor. Avoid
 // applying a second multiplier for the renderer's rain effect.
 grade=s.springs.sample(car,dt,floor,height)??grade
 car.gradeAngle=grade
 const slope=-G*sin(grade)
 // Normal acceleration v*d(theta)/dt. Crests unload the tyres and hollows
 // compress them. Warping to a new location cannot inject vertical speed.
 s.gradeDelta=s.grade==null||impact?0:s.grade-grade
 s.grade=grade
 const bend=limit(s.gradeDelta*car.forwardSpeed/dt,-4*G,3.8*G)
 const bank=G*sin(s.springs.bank)
 s.world.gravity={x:slope*sin(s.yaw)+bank*cos(s.yaw),y:-G*cos(grade)*cos(s.springs.bank)+bend,z:slope*cos(s.yaw)-bank*sin(s.yaw)}
 // An untouched gamepad remains the active input source until another
 // command arrives. Its spring-back rate differs from a released key.
 s.analog=analog||!!(s.analog&&!turn&&!gas&&!back&&!hand&&!nitro)
 const recovery=s.springs.steer
 if(recovery)turn=limit(turn+recovery,-1,1)
 controls(car,s.vehicle,dt,turn,assistedThrottle(gas,car.speed,nitro),back,hand,nitro,s.analog)
 s.tick(dt)
 // Limit the horizontal velocity in the physics body as well as the HUD.
 const body=s.vehicle.body,velocity=body.linvel(),horizontal=hypot(velocity.x,velocity.z)
 const cap=limitedSpeed(horizontal,nitro&&car.nitro>0,dt)
 if(horizontal>cap&&horizontal>0){
  const ratio=cap/horizontal
  body.setLinvel({x:velocity.x*ratio,y:velocity.y,z:velocity.z*ratio},true)
 }
 const damage=car.wheelDamage
 if(damage?.n){
  const body=s.vehicle.body,v=body.linvel(),u=hypot(v.x,v.z)
  if(u>.015&&s.vehicle.telemetry.wheelsOnGround>0){
   const force=(damage.drag+Math.max(0,u-damage.limit)*1.9)*limit(u*.85,0,1)
   const keep=Math.max(0,1-force*dt/u)
   body.setLinvel({x:v.x*keep,y:v.y,z:v.z*keep},true)
  }
 }
 dynamics(car,s,dt)
 s.springs.finish(car,dt)
 if(impact){
  // Teleporting the velocity at a city wall can appear as hundreds of g
  // for one tick. Do not send that discontinuity to the body and camera.
  car.lateralG=limit(car.lateralG,-3,3)
  car.longitudinalG=limit(car.longitudinalG,-3,3)
 }
}
