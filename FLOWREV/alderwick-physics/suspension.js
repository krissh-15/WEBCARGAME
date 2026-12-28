// The original UltraDrive controller casts four suspension rays into its own
// Rapier world. Translate each query vertically to the corresponding contact
// patch in Alderwick. The rigid body, damper, bump stops, tyre forces and
// anti-roll bars stay in the original solver and share the same contacts.
const {abs,min,max,hypot,cos,sin,atan2,sqrt}=Math
const clamp=(x,a,b)=>min(b,max(a,x))
const pitch=q=>Math.asin(clamp(2*(q.y*q.z-q.w*q.x),-1,1))
const roll=q=>atan2(-2*(q.x*q.y+q.w*q.z),1-2*(q.x*q.x+q.z*q.z))
const zero=()=>0

export function suspension(s){
 const {world,vehicle:v}=s,b=v.body
 const cast=world.castRayAndGetNormal.bind(world)
 const road=new Float64Array(4),pad=new Float64Array(4),lock=new Float64Array(4)
 const rest=b.rotation(),restPitch=pitch(rest),restRoll=roll(rest)
 const neutral=v.wheels.map(w=>w.suspensionLength)
 const duration=.60
 let ray=0,active=false,initialized=false,ground=0,bank=0,angle=0,wall=0
 let pitchKick=0,rollKick=0,deflection=0
 world.castRayAndGetNormal=function(r,...args){
   if(!active)return cast(r,...args)
   const offset=pad[ray++]
   if(!offset)return cast(r,...args)
   const y=r.origin.y
   r.origin.y=y-offset
   try{return cast(r,...args)}
   finally{r.origin.y=y}
 }
 // For a round tyre that meets a vertical step h, the edge normal has
 // components sqrt(2Rh-h²)/R and (R-h)/R. Couple only the velocity NORMAL
 // to the kerb. Driving parallel to a sidewalk cannot trigger a jump.
 function kerb(car,i,x,z,rise,floor){
   const wheel=v.wheels[i]
   if(!wheel.contact||lock[i]>0||abs(car.speed)<2||rise<.024)return
   const r=wheel.radius,h=min(r*.56,rise)
   const gx=floor(x+.2,z)-floor(x-.2,z),gz=floor(x,z+.2)-floor(x,z-.2)
   const d=hypot(gx,gz)
   const dir=car.yaw-car.slip
   const approach=d>.022?max(0,-car.speed*(gx*sin(dir)+gz*cos(dir))/d):abs(car.speed)
   if(approach<2)return
   const tangent=sqrt(h*(2*r-h))/r
   const coupling=clamp((h-.018)/.1,0,1)*.245
   const vertical=min(4,approach*tangent*(1-h/r)*coupling)
   const impulse=v.config.mass*.25*vertical
   // Contact impulse is applied at this wheel, allowing an oblique strike
   // to articulate the chassis. Convert part of the horizontal momentum
   // into lift and take the remainder as a small inelastic loss.
   const vel=b.linvel(),factor=1-min(.055,vertical*(vertical+.55*approach)/max(1,4*car.speed**2))
   b.setLinvel({x:vel.x*factor,y:vel.y,z:vel.z*factor},true)
   // Recompute the arm in the current local frame. Old hubWorld can be
   // hundreds of metres away just after the floating origin recentres.
   const p=b.translation(),c=cos(s.yaw),sn=sin(s.yaw),[u,,longitudinal]=wheel.hub
   b.applyImpulseAtPoint({x:0,y:impulse,z:0},
     {x:p.x+c*u+sn*longitudinal,y:p.y,z:p.z-sn*u+c*longitudinal},true)
   lock[i]=.12
 }
 function sample(car,dt,floor,base=zero){
   active=typeof floor==='function'&&Number.isFinite(car.x+car.z+car.yaw)
   wall=max(0,wall-dt)
   if(!active)return
   const c=cos(car.yaw),sn=sin(car.yaw)
   ray=0
   let mean=0
   for(let i=0;i<4;i++){
     const axle=i>>1,side=(i&1?1:-1)*car.track[axle],zLocal=car.zAxles[axle]
     const x=car.x+c*side+sn*zLocal,z=car.z-sn*side+c*zLocal
     road[i]=base(x,z)
     const h=clamp(floor(x,z)-road[i],-.09,.22)
     lock[i]=max(0,lock[i]-dt)
     if(initialized)kerb(car,i,x,z,h-pad[i],floor)
     pad[i]=h
     mean+=h*.25
   }
   if(!initialized&&mean){
      const p=b.translation()
      b.setTranslation({x:p.x,y:p.y+mean,z:p.z},true)
   }
   initialized=true
   const front=.5*(road[0]+road[1]),rear=.5*(road[2]+road[3])
   angle=atan2(front-rear,car.base)
   bank=atan2(road[1]-road[0]+road[3]-road[2],2*(car.track[0]+car.track[1]))
   ground=front+(rear-front)*(-car.zAxles[0]/car.base)
   return angle
 }
 function finish(car,dt){
   if(!active)return
   const q=b.rotation(),height=b.translation().y-s.restY
   const bodyPitch=clamp(pitch(q)-restPitch,-.31,.31),bodyRoll=clamp(roll(q)-restRoll,-.34,.34)
   // With tyres unloaded, the normal spring dampers no longer oppose
   // the pitch/roll impulse. Retain yaw authority and damp only those
   // two axes, like the rotational drag of the body in free flight.
   if(car.groundContacts<3&&height>.05){
      const w=b.angvel(),c=cos(s.yaw),sn=sin(s.yaw)
      const pitchRate=c*w.x-sn*w.z,rollRate=sn*w.x+c*w.z
      const pitchDelta=(bodyPitch*13-pitchRate*5.5)*dt
      const rollDelta=(bodyRoll*15-rollRate*6.5)*dt
      b.setAngvel({x:w.x+pitchDelta*c+rollDelta*sn,y:w.y,z:w.z-pitchDelta*sn+rollDelta*c},true)
   }
   // A bumper load rotates the chassis around the loaded axle. Keep the
   // tyre contact patch fixed, with no vertical kick to the rigid body.
   // One pulse peaks after 150 ms, settling with zero velocity.
   const t=wall/duration,pulse=(1-t)*t*t*t*(256/27)
   const dp=pitchKick*pulse,dr=rollKick*pulse
   const axle=dp<0?0:1
   const rise=sin(dp)*car.zAxles[axle]+abs(sin(dr))*car.track[axle]
   car.rideY=ground+height+rise
   car.ridePitch=angle+car.flightPitch+bodyPitch+dp
   car.rideRoll=bank+bodyRoll+dr
   for(let i=0;i<4;i++){
     const w=v.wheels[i]
     car.wheelTravel[i]=clamp(neutral[i]-w.suspensionLength,-w.susp.travelDown,w.susp.travelUp)
   }
   car.lift=max(0,height-(pad[0]+pad[1]+pad[2]+pad[3])*.25)+rise
 }
 function strike(car,speed,side=0,longitudinal){
   if(wall>0||car.airborne||!Number.isFinite(speed+side)||speed<1.65)return
   const lateral=clamp(side,-1,1)
   const rearward=Number.isFinite(longitudinal)?clamp(longitudinal,-1,1)
     :Math.sign(car.speed||1)*sqrt(max(0,1-lateral*lateral))
   pitchKick=-rearward*clamp((speed*abs(rearward)-4)/34,0,1)*min(.153,.40/car.base)
   rollKick=lateral*clamp((speed*abs(lateral)-4)/32,0,1)*.068
   // Positive input turns the nose toward -X. Ease the steering back out
   // of a scrape for the first 180 ms, including when backing up.
   deflection=-lateral*Math.sign(car.speed)*clamp(speed/16,0,1)*.46
   wall=duration
 }
 return {sample,finish,strike,get bank(){return active?bank:0},
   get steer(){return deflection*max(0,1-(duration-wall)/.18)}}
}
