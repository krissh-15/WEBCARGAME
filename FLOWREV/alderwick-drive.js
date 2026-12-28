import {Drive as FlowrevDrive} from './drive.js'
import {configureDrive,resetDrive,stepDrive,impactDrive} from './alderwick-physics/drive.js'
import {fleet,TURBO} from './alderwick-fleet.js'
const {sin,cos,atan2,abs,min,max,exp}=Math
const clamp=(x,a=0,b=1)=>min(b,max(a,x))

// Alderwick supplies controls, Rapier dynamics, tyre response and suspension.
// FLOWREV continues to supply its terrain/contact queries, obstacles, and HUD.
export class Drive extends FlowrevDrive {
 constructor(world,spec=null){
  super(world)
  this.floorAt=(x,z)=>this.world.sample(x,z).height
  this.terrainAt=(x,z)=>this.world.height?.(x,z)??this.floorAt(x,z)
  this.vehicleSpec=spec
  if(spec)this.reset(this.x,this.z,this.yaw)
 }
 reset(x,z,yaw){
  super.reset(x,z,yaw)
  this.engine=true
  this.nitro=1
  configureDrive(this,this.vehicleSpec||fleet[TURBO])
  resetDrive(this)
 }
 step(dt,input={}){
  if(!(dt>0))return
  const wet=clamp(this.wet||0)
  const surface=this.world.sample(this.x,this.z)
  const loose=surface.dirt?'gravel':surface.distance>surface.width?'grass':'road'
  this.dirt+=(+(loose!=='road')-this.dirt)*(1-exp(-dt*8))
  this.hit=max(0,this.hit-dt*4.2)
  this.flame=max(0,this.flame-dt*8.5)
  this.fireDelay=max(0,this.fireDelay-dt)
  const previousSpeed=this.speed,previousGas=this.throttle
  const turn=clamp(+input.turn||0,-1,1)
  const gas=clamp(+input.throttle||0),brake=clamp(+input.brake||0)
  stepDrive(this,dt,turn,gas,brake,!!input.handbrake,loose,wet,!!input.nitro&&brake<.05,0,!!input.analog,this.floorAt,this.terrainAt)
  this.throttle=this.gas
  this.brake=this.brakeLoad
  this.boost=this.nitro
  this.nitroPower+=(+this.boosting-this.nitroPower)*(1-exp(-dt*(this.boosting?12:7)))
  this.slipAngle=this.slip
  if(previousGas>.41&&this.throttle<=.41&&this.rpm>4800&&!this.fireDelay){this.flame=.65;this.fireDelay=.35}
  const heading=this.yaw+this.yawRate*dt*clamp(abs(this.speed)*3)
  this.yaw=atan2(sin(heading),cos(heading))
  const axis=this.yaw-this.slip
  this.vx=-sin(axis)*this.speed
  this.vz=-cos(axis)*this.speed
  this.x+=this.vx*dt
  this.z+=this.vz*dt
  const impactSpeed=this.speed
  this.collide()
  this.slip=this.slipAngle
  if(abs(this.speed-impactSpeed)>1.65)impactDrive(this,abs(this.speed-impactSpeed))
  if(this.landing>1.25)this.hit=max(this.hit,clamp(this.landing/13))
  this.y=this.rideY??surface.height
  this.pitch=this.ridePitch??0
  this.roll=this.rideRoll??0
  this.vy=this.verticalSpeed
  for(let i=0;i<4;i++)this.wheelY[i]=this.wheelTravel[i]
  this.wheelSpin+=(previousSpeed+this.speed)*.5*dt/this.radius
 }
}


