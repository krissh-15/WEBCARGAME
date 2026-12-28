// FLOWREV | Vehicle dynamics in metres and seconds. +Y up, north = -Z, positive yaw turns left.
// Port of Morax Highvale's two-axle UltraDrive solver (drive.js and drivingTyres.js).
// NISMO GR6 ratios and geometry are vehicle-specific. Tyre and assist parameters are game tuning.
const {PI, abs, sin, cos, tan, atan, atan2, max, min, sign, hypot} = Math
const G=9.81, deg=PI/180, mass=1720, base=2.78, halfTrack=.80
const frontArm=base*.46, rearArm=base*.54, yawInertia=2510, lock=33*deg
const ratios=[3.383,4.056,2.301,1.595,1.248,1.001,.796], finalDrive=3.70
const idle=850, redline=7200, limit=7500, shiftTime=.135
const curve=[[850,270],[1500,380],[2200,513],[3000,615],[3600,652],[5600,652],[6200,645],[6800,619],[7500,515]]
const clamp=(x,a=0,b=1)=>min(b,max(a,x))
const mix=(a,b,k)=>a+(b-a)*k
const drift=(a,b,rate,h)=>mix(a,b,1-Math.exp(-h*rate))
const approach=(a,b,d)=>a+clamp(b-a,-d,d)
function smooth(a,b,x) { const t=clamp((x-a)/(b-a)); return t*t*(3-2*t) }

function tyreCurve(stiffness,falloff){
  const C=2-2/PI*Math.asin(clamp(falloff,.3,.99)),B=stiffness/C
  const E=min(.97,(B-Math.tan(PI/(2*C)))/(B-Math.atan(B)))
  return slip=>{
    const x=B*slip
    return sin(C*Math.atan(x-E*(x-Math.atan(x))))
  }
}
const longCurve=tyreCurve(3,.72)
const frontCurve=tyreCurve(2.6,.84),rearCurve=tyreCurve(2.8,.80)

// Highvale supplies an axle torque request instead of individual wheel RPM.
// Invert the rising branch once to find the rolling slip for a given demand.
const inverse=new Float32Array(257)
for(let i=1;i<256;i++){
  let a=0,b=1
  for(let j=0;j<16;j++){
    const m=(a+b)*.5
    if(longCurve(m)<i/256)a=m
    else b=m
  }
  inverse[i]=(a+b)*.5
}
inverse[256]=1

function axle(mu,peak,front,radius){
  return {mu,peak:Math.tan(peak*deg),radius,curve:front?frontCurve:rearCurve,
    relaxation:front?.28:.30,kappa:0,tanAlpha:0,combined:0,fx:0,fy:0,load:0}
}
// kE: longitudinal and side forces share the same friction budget. Loads
// are per tyre for the sensitivity curve, per axle for the applied forces.
function contact(a,h,load,surface,forward,side,request,lateralScale,locked){
  a.load=load
  const mu=a.mu*surface*clamp(1-.16*(load*.5-3800)/3800,.65,1.25)
  const limit=mu*load
  const demand=clamp(abs(request)/max(1,limit*1.04))*256
  const i=min(255,demand|0)
  const target=locked?-Math.sign(forward):.10*Math.sign(request)*mix(inverse[i],inverse[i+1],demand-i)
  const v=max(abs(forward),1),relax=v/clamp(1-a.combined*a.combined,.06,1)
  a.kappa=drift(a.kappa,target,relax/.12,h)
  a.tanAlpha=drift(a.tanAlpha,clamp(-side/v,-6,6),relax/a.relaxation,h)
  const x=a.kappa/.1,y=a.tanAlpha*lateralScale/a.peak
  const combined=a.combined=Math.sqrt(x*x+y*y)
  if(combined<1e-7){a.fx=a.fy=0;return}
  const px=x/combined,py=y/combined
  const force=limit*(longCurve(combined)*px*px+a.curve(combined)*py*py)
  a.fx=force*px*1.04
  a.fy=force*py*lateralScale
}

const axleZ=[-1.402,-1.402,1.378,1.378]

export class Drive {
  constructor(world,setup=null) {
    this.world=world
    this.setup=setup
    this.wheelY=[0,0,0,0]
    this.wheelSteer=[0,0]
    this.heights=[0,0,0,0]
    const start=world.spawn||{x:0,z:0,yaw:0}
    this.reset(start.x,start.z,start.yaw)
  }

  reset(x,z,yaw) {
    Object.assign(this,{
      x,z,yaw, y:0, pitch:0,roll:0, vx:0,vy:0,vz:0, yawRate:0, speed:0, slipAngle:0, slip:0,
      brake:0,throttle:0,handbrake:false,steer:0,turn:0, gasInput:0,backInput:0,
      gear:1,rpm:idle,shift:0,reverseTime:0,boost:1,nitro:false,nitroPower:0,
      drifting:false,driftDir:0,grip:1, longitudinalG:0,lateralG:0,
      dirt:0,hit:0,flame:0,fireDelay:0,wheelSpin:0,airborne:false,
      pitchBounce:0,rollBounce:0,heave:0,heaveVel:0,travel:0,groundLoad:1,
      front:axle(1.29,6.8,true,.356), rear:axle(1.33,7.4,false,.35375)
    })
    this.wheelSteer.fill(0)
    this.suspend(0,true)
  }

  // The two pedals exchange functions only after a deliberate pause near zero.
  transmission(h,u) {
    this.shift=max(0,this.shift-h/shiftTime)
    const forward=this.gear>0
    const swap=forward ? this.speed<.32 && this.backInput>.2 && this.gasInput<.05
                      : this.speed>-.42 && this.gasInput>.1 && this.backInput<.05
    this.reverseTime=swap&&!this.handbrake ? this.reverseTime+h : 0
    if(this.reverseTime>(forward?.32:.16)) {
      this.gear=forward?-1:1
      this.shift=1
      this.reverseTime=0
    }
    const reverse=this.gear<0
    this.throttle=reverse?this.backInput:this.gasInput
    this.brake=reverse?this.gasInput:this.backInput
    const shaft=u*30/(PI*this.rear.radius)*finalDrive
    if(!reverse&&!this.shift) {
      const up=mix(3900,redline,clamp(this.throttle*1.18))
      const down=mix(2600,4500,clamp((this.throttle-.54)/.4))
      const rev=shaft*ratios[this.gear]
      if(this.gear<6 && rev>up && this.throttle>.05) {
        this.gear++
        this.shift=1
        if(this.throttle>.58)this.flame=.48+.52*clamp((this.rpm-4800)/2200)
      } else if(this.gear>1 && rev<down && shaft*ratios[this.gear-1]<up*.93) {
        this.gear--
        this.shift=1
      }
    }
    const ratio=ratios[reverse?0:this.gear], rev=shaft*ratio
    const clutchSlip=clamp(1-rev/4700)*this.throttle*(this.handbrake?4350:3100)
    const aim=clamp(rev+clutchSlip,idle,limit)
    this.rpm=drift(this.rpm,aim,this.shift?25:15,h)
    let i=1
    while(i<curve.length-1&&this.rpm>curve[i][0])i++
    const [a,lo]=curve[i-1], [b,hi]=curve[i]
    const torque=mix(lo,hi,clamp((this.rpm-a)/(b-a)))
    const power=torque*ratio*finalDrive*.91/(mass*this.rear.radius)
    const clutch=clamp((.7-this.shift)*2.15)
    return this.throttle*clutch*(reverse?-5.9*clamp((14-u)/3):min(9.18,power))*(this.setup?.power??1)
  }

  steering(h,turn,u) {
    const fast=clamp(u/39), rise=(4.55-1.55*fast)*(this.setup?.steeringRate??1),release=7-1.4*fast
    const rate=!turn?release:turn*this.turn<0?release+rise:rise
    this.turn=approach(this.turn,turn,h*rate)
    const hand=this.handbrake
    if(!this.drifting && hand && this.speed>4.5 && (abs(this.turn)>.08||abs(this.slipAngle)>.08)) {
      this.drifting=true
      this.driftDir=sign(abs(this.turn)>.1?this.turn:this.slipAngle)
      this.yawRate+=this.driftDir*.51
    }
    if(this.drifting && (this.speed<2.8 || (!hand && abs(this.slipAngle)<.065))) {
      this.drifting=false
      this.driftDir=0
    }
    const hold=hand?1:max(0,this.turn*this.driftDir)
    this.grip=drift(this.grip,this.drifting?.38+.41*(1-hold):1,this.drifting?18:9,h)
    const allowance=mix(5.45,1.25,clamp((u-18)/30))*deg
    const maxSteer=min(lock,1.11*G*base/max(1,u*u)+allowance)
    const counter=-.75*this.slipAngle*smooth(.075,.25,abs(this.slipAngle))
    const angle=this.drifting ? -.78*this.slipAngle+this.turn*lock*.28 : this.turn*maxSteer+counter
    this.steer=approach(this.steer,clamp(angle,-lock,lock),h*4)
    const k=tan(this.steer)
    this.wheelSteer[0]=atan(k/(1-halfTrack*k/base))
    this.wheelSteer[1]=atan(k/(1+halfTrack*k/base))
  }

  forces(h,u,drive) {
    const f=this.front,r=this.rear, road=this.groundLoad*(this.setup?.grip??1)
    const forward=this.speed*cos(this.slipAngle),side=-this.speed*sin(this.slipAngle)
    const cs=cos(this.steer),sn=sin(this.steer)
    const fSide=side+this.yawRate*frontArm, rSide=side-this.yawRate*rearArm
    const normal=mass*G*cos(this.grade), air=.5*1.225*u*u
    const frontWeight=normal*clamp((rearArm-.5*this.longitudinalG)/base,.15,.85)
    const brake=this.brake*mass*12.6*sign(this.speed)
    const split=clamp(.32+.1*abs(this.turn)+.15*abs(this.slipAngle),.32,.5)
    const hand=this.handbrake
    const torque=mass*drive
    contact(f,h,road*(frontWeight+air*.29),1-.45*this.dirtF,
      forward*cs+fSide*sn,fSide*cs-forward*sn,torque*split-brake*.635,this.grip,false)
    contact(r,h,road*(normal-frontWeight+air*.45),1-.45*this.dirtR,
      forward,rSide,torque*(1-split)-brake*.365,this.grip,hand&&!this.drifting)
    const fy=f.fy*cs+f.fx*sn
    this.sideForce=(fy+r.fy)/mass
    this.yawAccel=(fy*frontArm-r.fy*rearArm)/yawInertia
    const rolling=(r.fx+f.fx*cs-f.fy*sn)/mass
    const staticGrip=drive-sign(this.speed)*(hand?7.2:this.brake*12.15)
    return mix(road*staticGrip,rolling,smooth(1.8,5.2,u))
  }

  handling(h,u,thrust) {
    const input=this.turn,forward=this.speed*cos(this.slipAngle), beta=this.slipAngle
    const path=(this.sideForce*cos(beta)+thrust*sin(beta))/max(u,1)
    let pathRate=path
    if(this.airborne) {
      this.yawRate=drift(this.yawRate,0,.55,h)
      pathRate=0
    } else if(this.drifting) {
      const into=max(0,input*this.driftDir),counter=max(0,-input*this.driftDir)
      const hold=this.handbrake?1:into*this.throttle
      const target=(this.handbrake?.29:.035)+(.27+.17*into)*hold*(1-counter)
      const arc=this.driftDir*(.4+1.11*hold*(1-counter))*G/max(10,u)*(1-.47*this.dirt)
      pathRate+=arc
      const yawTarget=26*(target*this.driftDir-beta)+8*(arc-this.yawRate)
      this.yawRate+=h*(this.yawAccel+clamp(yawTarget,-12,12))
    } else {
      const recovery=clamp((this.grip-.22)/.78)
      const assist=smooth(6,19,forward)*recovery
      const geometric=this.speed*tan(this.steer)/base
      const maxG=mix(1.18,1.89,assist)*(1-.49*this.dirt)
      const aim=input*min(max(0,forward)*tan(lock)/base,maxG*G/max(1,forward))
      const torque=clamp((aim-this.yawRate)*7.3,-6,6)
      const align=clamp(sin(beta)*4.25,-1.22*G/max(u,1),1.22*G/max(u,1))
      const dynamic=smooth(3.5,8.2,this.speed)
      const restore=clamp((path-this.yawRate)*8-12*beta,-6,6)*smooth(.06,.24,abs(beta))*recovery
      this.yawRate+=h*mix((geometric-this.yawRate)*14,this.yawAccel+torque*assist+restore,dynamic)
      pathRate=mix(this.yawRate+beta*10,path+align*assist+beta*(1-recovery)*3,dynamic)
    }
    this.yawRate=clamp(this.yawRate,-2.7,2.7)
    this.slipAngle=clamp(beta+h*(this.yawRate-pathRate),-1.22,1.22)
    this.lateralG=drift(this.lateralG,clamp(pathRate*this.speed/G,-2,2),9,h)
    const scrub=max(smooth(.065,.39,abs(this.slipAngle)),this.handbrake?1:0,
      .52*smooth(.74,1.75,max(this.front.combined,this.rear.combined)))
    this.slip=drift(this.slip,scrub*smooth(2,9,u)*this.groundLoad,15,h)
  }

  // Three overlapping discs cover the 4.70 m body. Positional separation
  // never adds velocity. A grazing impact retains most tangential motion.
  collide() {
    if(!this.world.collision)return
    const s=sin(this.yaw),c=cos(this.yaw)
    for(let i=-1;i<=1;i++) {
      const z=i*1.41, hit=this.world.collision(this.x+s*z,this.z+c*z,.9475)
      if(!hit || hit.depth<=0)continue
      const {nx,nz,depth}=hit
      this.x+=nx*(depth+.001)
      this.z+=nz*(depth+.001)
      const into=-this.vx*nx-this.vz*nz
      if(into<=0)continue
      if(into>=4)this.onImpact?.({into,nx,nz,offset:z,yaw:this.yaw,vx:this.vx,vz:this.vz})
      const across=this.vx*nz-this.vz*nx
      const lateral=nx*c-nz*s, along=-nx*s-nz*c
      const rail=hit.kind==='guard'
      const normal=rail?min(12,into*(.31-.07*clamp(into/34))):min(4.1,into*.18)
      const tangent=approach(across,0,(rail?.071:.15)*into)
      this.vx=nx*normal+nz*tangent
      this.vz=nz*normal-nx*tangent
      const fwd=-s*this.vx-c*this.vz
      const left=-c*this.vx+s*this.vz
      const direction=sign(fwd)||1
      this.slipAngle=clamp(atan2(-direction*left,abs(fwd)),-1.03,1.03)
      this.speed=direction*min(hypot(fwd,left),abs(fwd)/cos(this.slipAngle))
      this.yawRate=clamp(this.yawRate*.58+z*lateral*min(.76,into*.073),-1.68,1.68)
      const hard=clamp((into-.7)/17)
      this.hit=max(this.hit,hard)
      this.pitchBounce+=along*hard*.068
      this.rollBounce+=lateral*hard*.055
      if(into>4) {
        this.drifting=false
        this.driftDir=0
      }
    }
  }

  // Fit a plane through the four tyre contact patches. Suspension travel
  // is local to each wheel. A falling road cannot pull the car down.
  suspend(h,reset=false) {
    const s=sin(this.yaw),c=cos(this.yaw)
    const heights=this.heights
    this.dirtF=this.dirtR=0
    for(let i=0;i<4;i++) {
      const dx=i%2?halfTrack:-halfTrack,dz=axleZ[i]
      const t=this.world.sample(this.x+c*dx+s*dz,this.z-s*dx+c*dz)
      heights[i]=t.height
      if(t.dirt || t.distance>t.width) {
        if(i<2)this.dirtF+=.5
        else this.dirtR+=.5
      }
    }
    this.dirt=(this.dirtF+this.dirtR)*.5
    const [fl,fr,rl,rr]=heights
    const grade=atan((fl+fr-rl-rr)/2/base)
    const bank=atan((fr+rr-fl-rl)/4/halfTrack)
    const floor=(fl+fr+rl+rr)/4-.012*tan(grade)
    if(reset) {
      this.y=floor
      this.floor=floor
      this.pitch=this.grade=grade
      this.roll=bank
      this.normalY=floor
    } else {
      const groundV=(floor-this.floor)/h
      this.floor=floor
      this.grade=grade
      const landed=this.airborne
      this.vy-=h*G
      this.normalY+=this.vy*h
      if(this.normalY<=floor) {
        const compression=clamp(groundV-this.vy,0,15)
        if(landed&&compression>1.1) {
          this.heaveVel=-min(1.42,compression*.27)
          this.hit=max(this.hit,clamp((compression-2)/12))
        }
        this.normalY=floor
        // A sharp curb acts on the two axles in sequence. Limit its impulse
        // by the contact plane so a one-frame step cannot launch the whole car.
        const slopeV=this.speed*(sin(grade)*cos(this.slipAngle)+sin(bank)*sin(this.slipAngle))
        const targetV=clamp(groundV,slopeV-.48,slopeV+.48)
        this.vy=drift(this.vy,clamp(targetV,-28,28),75,h)
        this.airborne=false
      } else {
        this.airborne=landed || this.normalY>floor+.052
      }
      this.groundLoad=drift(this.groundLoad,this.airborne?0:1,34,h)
      const rough=this.dirt*min(1,abs(this.speed)/12)
      this.travel+=this.speed*h
      const bump=rough*(sin(this.travel*3.78)+.55*sin(this.travel*9.14))*.012
      this.heaveVel+=h*(588*(bump-this.heave)-31*this.heaveVel)
      this.heave=clamp(this.heave+this.heaveVel*h,-.053,.041)
      this.y=this.normalY+this.heave
      const aimPitch=clamp(grade,-.64,.64)+.018*this.longitudinalG+this.pitchBounce
      const aimRoll=clamp(bank,-.54,.54)-.025*this.lateralG+this.rollBounce
      this.pitch=this.airborne?max(-.5,this.pitch-.18*h):drift(this.pitch,aimPitch,20,h)
      this.roll=drift(this.roll,this.airborne?0:aimRoll,this.airborne?1.1:19,h)
      this.pitchBounce=drift(this.pitchBounce,0,8,h)
      this.rollBounce=drift(this.rollBounce,0,9,h)
    }
    const cp=cos(this.pitch),sp=sin(this.pitch),sr=sin(this.roll),cr=cos(this.roll)
    for(let i=0;i<4;i++) {
      const dx=i%2?halfTrack:-halfTrack
      const y=heights[i]-this.y+sp*axleZ[i]-cp*sr*dx
      this.wheelY[i]=clamp(y/(cp*cr),-.095,.079)
    }
  }

  step(h,input) {
    if(!(h>0))return
    const u=abs(this.speed),lastGas=this.throttle
    this.hit=approach(this.hit,0,h*4.2)
    this.flame=approach(this.flame,0,h*8.5)
    this.fireDelay=max(0,this.fireDelay-h)
    this.handbrake=!!input.handbrake
    this.gasInput=approach(this.gasInput,clamp(assistedThrottle(input.throttle||0,this.speed,!!input.nitro)),h*(input.throttle?4.2:12))
    this.backInput=approach(this.backInput,clamp(input.brake||0),h*20)
    this.steering(h,clamp(input.turn||0,-1,1),u)
    const power=this.transmission(h,u)
    if(lastGas>.41&&this.throttle<=.41&&this.rpm>4800&&!this.fireDelay) {
      this.flame=.65
      this.fireDelay=.35
    }
    const active=this.brake<.05 && (!this.handbrake||this.drifting)
    this.nitro=!!(input.nitro&&this.throttle>.1&&input.throttle>0&&active&&!this.handbrake&&
      !this.airborne&&this.gear>0&&this.speed>=0&&this.boost>0)
    this.nitroPower=drift(this.nitroPower,this.nitro?1:0,this.nitro?10:7,h)
    if(this.nitro)this.boost=max(0,this.boost-.22*h)
    else if(!input.nitro&&this.gear>0&&this.brake<.1)
      this.boost=min(1,this.boost+h*(.034+.041*clamp(u/23)+.033*this.slip))
    const boost=this.nitro?7.35*this.nitroPower*(1-.29*this.dirt)*clamp((94-u)/19):0
    const traction=this.forces(h,u,active?power:0)
    const assist=active&&this.gear>0 ? 1.43*this.throttle*clamp(1-u/68) : 0
    const thrust=traction+this.groundLoad*(assist+boost)
    const hill=-G*sin(this.grade)*this.groundLoad*(active&&this.throttle>.05?1:clamp(u))
    const drag=.5*1.225*u*u*.71/mass
    const rolling=.014*G+this.dirt*(1.12+.062*u)
    const lift=this.throttle<.05?(.56+.63*this.rpm/limit)*clamp(u/2.2):0
    const slide=this.drifting?abs(sin(this.slipAngle))*5.5+(this.handbrake?1.55:0):0
    const wheels=this.wheelDamage
    const scrape=wheels?.n?(wheels.drag+Math.max(0,u-wheels.limit)*1.9)*clamp(u*.85):0
    const dragForce=drag+this.groundLoad*(rolling+lift+slide+this.brake*2.8*(this.setup?.braking??1)+scrape)
    const before=this.speed
    const acceleration=thrust*cos(this.slipAngle)-this.sideForce*sin(this.slipAngle)+hill
    let next=approach(before+acceleration*h,0,dragForce*h)
    if((this.brake>.05||!active)&&before*next<=0)next=0
    this.speed=limitedSpeed(next,!!this.nitro,h)
    this.longitudinalG=drift(this.longitudinalG,clamp((this.speed-before)/(h*G),-2,1.55),10,h)
    this.handling(h,u,thrust)
    this.yaw+=this.yawRate*h
    const speed=this.speed*cos(this.grade)
    this.vx=-sin(this.yaw-this.slipAngle)*speed
    this.vz=-cos(this.yaw-this.slipAngle)*speed
    this.x+=this.vx*h
    this.z+=this.vz*h
    this.collide()
    this.suspend(h)
    this.wheelSpin+=this.speed*h/.355
  }
}

import {assistedThrottle,limitedSpeed} from './driving-assist.js'
