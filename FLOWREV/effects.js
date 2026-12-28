import * as T from 'three'

// Two bounded ring buffers. Positions are world-space tyre contact points,
// so an old trail remains in place when the car turns or the camera changes.
const clouds=1024, segments=2048
const {abs,max,min,sin,cos,hypot,floor}=Math
const {smoothstep,clamp}=T.MathUtils
const MIST=0, DROPLET=1, DUST=2, SMOKE=3

function noiseTexture(random) {
  const n=128
  const d=new Uint8Array(n*n)
  const field=new Float32Array(n*n)
  for(let cells=4;cells<=64;cells*=2){
    const lattice=Float32Array.from({length:cells*cells},random)
    const get=(x,y)=>lattice[(y%cells)*cells+x%cells]
    const strength=Math.pow(4/cells,.61)
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const u=x*cells/n,v=y*cells/n,i=floor(u),j=floor(v)
      const a=smoothstep(u-i,0,1),b=smoothstep(v-j,0,1)
      const row=(k)=>(1-a)*get(i,k)+a*get(i+1,k)
      field[y*n+x]+=(row(j)*(1-b)+row(j+1)*b)*strength
    }
  }
  for(let i=0;i<d.length;i++)d[i]=clamp((field[i]-.48)*183,0,255)
  const t=new T.DataTexture(d,n,n,T.RedFormat)
  t.wrapS=t.wrapT=T.RepeatWrapping
  t.magFilter=T.LinearFilter
  t.minFilter=T.LinearMipmapLinearFilter
  t.generateMipmaps=true
  t.needsUpdate=true
  return t
}

function cloudPool(scene,time,noise) {
  const geo=new T.InstancedBufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute([
    -1,-1,0, 1,-1,0, 1,1,0,-1,1,0
  ],3))
  geo.setIndex([0,1,2,0,2,3])
  const attrs=['seedPoint','velocityLife','parameters'].map(name=>{
    const a=new T.InstancedBufferAttribute(new Float32Array(clouds*4),4)
    geo.setAttribute(name,a.setUsage(T.DynamicDrawUsage))
    return a
  })
  geo.instanceCount=0
  const mat=new T.ShaderMaterial({
    uniforms:{clock:time,noise:{value:noise}},
    transparent:true,depthWrite:false,
    vertexShader:`
      attribute vec4 seedPoint,velocityLife,parameters;
      uniform float clock;
      varying vec2 xy;
      varying vec4 style;
      void main(){
        float age=clock-seedPoint.w,life=velocityLife.w;
        if(age>=life || age<0. || life<.001){
          gl_Position=vec4(2.,2.,2.,1.);
          return;
        }
        float t=age/life;
        float type=parameters.x, radius=parameters.y, rot=parameters.w;
        float alpha=parameters.z;
        vec3 v=velocityLife.xyz;
        vec3 p=seedPoint.xyz;
        bool drop=type>.5 && type<1.5;
        vec2 offset;
        if(drop){
          p+=v*age;
          p.y-=4.905*age*age;
          v.y-=9.81*age;
          vec2 direction=(mat3(viewMatrix)*v).xy;
          float magnitude=length(direction);
          direction=magnitude>.0001?direction/magnitude:vec2(0.,1.);
          offset=direction*(radius+.004*magnitude)*position.y+vec2(direction.y,-direction.x)*radius*position.x;
          alpha*=1.-smoothstep(.42,1.,t);
        }else{
          bool spray=type<.5;
          float drag=spray?3.1:2.1;
          float glide=(1.-exp(-drag*age))/drag;
          p+=v*glide;
          p.x+=.36*age*age;
          p.y+=spray?-.86*age*age:(type>2.5?.72:.28)*age;
          float r=radius*(.22+1.14*sqrt(t));
          float angle=rot+sin(rot)*t;
          offset=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*position.xy*r;
          offset.y*=spray?.66:.89;
          // Keep the lower edge of a soft particle clear of the pavement.
          // Otherwise terrain cuts through each billboard as a straight seam.
          float height=p.y-seedPoint.y+.032;
          offset.y*=clamp(height/(r*(spray?.66:.89)),.16,1.);
          alpha*=smoothstep(0.,.09,t)*(1.-smoothstep(.1,1.,t));
        }
        vec4 mv=viewMatrix*vec4(p,1.);
        alpha*=smoothstep(.45,1.8,-mv.z)*(1.-smoothstep(34.,95.,-mv.z));
        mv.xy+=offset;
        gl_Position=projectionMatrix*mv;
        xy=position.xy;
        style=vec4(type,alpha,rot,t);
      }`,
    fragmentShader:`
      uniform sampler2D noise;
      varying vec2 xy;
      varying vec4 style;
      void main(){
        float type=style.x,alpha=style.y;
        if(alpha<.002)discard;
        float distance2=dot(xy,xy);
        if(distance2>1.)discard;
        vec3 pigment;
        if(type>.5&&type<1.5){
          pigment=vec3(.75,.84,.92);
          alpha*=1.-smoothstep(0.,1.,distance2);
        }else{
          vec2 uv=xy*.34+vec2(style.z,style.z*.4+style.w*.12);
          float detail=.66*texture2D(noise,uv).r+.34*texture2D(noise,uv*2.7).r;
          float opacity=smoothstep(.0,.95,1.-distance2+.45*(detail-.5));
          alpha*=opacity*(.15+.96*detail)*(1.-smoothstep(.7,1.,distance2));
          if(type<.5)pigment=vec3(.47,.56,.63);
          else if(type<2.5)pigment=mix(vec3(.39,.355,.307),vec3(.61,.576,.527),detail);
          else pigment=vec3(.51,.535,.55);
        }
        gl_FragColor=vec4(pigment,alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const mesh=new T.Mesh(geo,mat)
  mesh.name='Light drift dust'
  mesh.frustumCulled=false
  mesh.renderOrder=6
  mesh.visible=false
  scene.add(mesh)
  let at=0,until=0,dirty=false
  return {
    add(x,y,z,vx,vy,vz,life,kind,size,strength,rot){
      attrs[0].setXYZW(at,x,y,z,time.value)
      attrs[1].setXYZW(at,vx,vy,vz,life)
      attrs[2].setXYZW(at,kind,size,strength,rot)
      at=(at+1)%clouds
      geo.instanceCount=min(clouds,geo.instanceCount+1)
      until=max(until,time.value+life)
      dirty=true
    },
    commit(){
      if(dirty)for(const attr of attrs)attr.needsUpdate=true
      dirty=false
      mesh.visible=time.value<until
      if(!mesh.visible)geo.instanceCount=at=0
    },
    reset(){geo.instanceCount=at=until=0;mesh.visible=false}
  }
}

function skidPool(scene,time,noise) {
  const geo=new T.BufferGeometry()
  const points=new T.BufferAttribute(new Float32Array(segments*12),3).setUsage(T.DynamicDrawUsage)
  const stripe=new T.BufferAttribute(new Float32Array(segments*16),4).setUsage(T.DynamicDrawUsage)
  const indices=new Uint16Array(segments*6)
  for(let i=0;i<segments;i++){
    const j=i*4
    indices.set([j,j+1,j+2,j+2,j+1,j+3],6*i)
  }
  geo.setAttribute('position',points)
  geo.setAttribute('stripe',stripe)
  geo.setIndex(new T.BufferAttribute(indices,1))
  geo.setDrawRange(0,0)
  const mat=new T.ShaderMaterial({
    uniforms:{clock:time,noise:{value:noise}},
    transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,
    vertexShader:`
      attribute vec4 stripe;
      varying vec3 tyre;
      uniform float clock;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        float age=clock-stripe.w;
        float fade=(1.-smoothstep(19.,35.,age))*(1.-smoothstep(70.,125.,-p.z));
        tyre=vec3(stripe.xy,stripe.z*fade);
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      uniform sampler2D noise;
      varying vec3 tyre;
      void main(){
        float x=abs(tyre.x),t=tyre.y;
        float rubber=1.-smoothstep(.73,1.,x);
        float grooves=smoothstep(.02,.085,min(abs(x-.54),abs(x-.125)));
        float grain=texture2D(noise,vec2(x*1.8,t*.65)).r;
        float alpha=tyre.z*rubber*(.49+.51*grooves)*(.65+.42*grain);
        gl_FragColor=vec4(.006,.007,.008,alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const mesh=new T.Mesh(geo,mat)
  mesh.name='Rubber laid on asphalt'
  mesh.frustumCulled=false
  mesh.renderOrder=0
  mesh.visible=false
  scene.add(mesh)
  let at=0,count=0,until=0,dirty=false
  return {
    add(last,x,y,z,dx,dy,dz,power,t){
      const j=4*at
      points.setXYZ(j,last.x-last.dx,last.y-last.dy,last.z-last.dz)
      points.setXYZ(j+1,last.x+last.dx,last.y+last.dy,last.z+last.dz)
      points.setXYZ(j+2,x-dx,y-dy,z-dz)
      points.setXYZ(j+3,x+dx,y+dy,z+dz)
      stripe.setXYZW(j,-1,last.t,last.power,time.value)
      stripe.setXYZW(j+1,1,last.t,last.power,time.value)
      stripe.setXYZW(j+2,-1,t,power,time.value)
      stripe.setXYZW(j+3,1,t,power,time.value)
      at=(at+1)%segments
      count=min(count+1,segments)
      until=time.value+35
      dirty=true
    },
    commit(){
      if(dirty){
        points.needsUpdate=stripe.needsUpdate=true
        geo.setDrawRange(0,6*count)
        dirty=false
      }
      mesh.visible=time.value<until
      if(!mesh.visible)at=count=0
    },
    reset(){at=count=until=0;mesh.visible=false;geo.setDrawRange(0,0)}
  }
}

export function makeEffects(scene,world) {
  let seed=8021
  const random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
  const time={value:0},noise=noiseTexture(random)
  const particles=cloudPool(scene,time,noise),skids=skidPool(scene,time,noise)
  const wheels=Array.from({length:4},()=>({
    ready:false,x:0,y:0,z:0,emit:new Float32Array(4),last:{on:false,t:0}
  }))
  let dustThisFrame=0
  function update(dt,d,wet=0) {
    dustThisFrame=0
    if(!(dt>0))return
    time.value+=dt
    wet=clamp(wet,0,1)
    const u=abs(d.speed),active=u>1.5&&!d.airborne&&dt<.25
    const s=sin(d.yaw),c=cos(d.yaw),travel=Math.sign(d.speed)
    const fast=smoothstep(u,2,45)
    for(let i=0;i<4;i++){
      const w=wheels[i],front=i<2,side=i%2?1:-1
      if(!active){w.ready=w.last.on=false;continue}
      const axle=front?d.front:d.rear,arm=front?-1.402:1.378
      const x=d.x+c*.8*side+s*arm,z=d.z-s*.8*side+c*arm
      const sample=world.sample(x,z)
      const dirt=sample.dirt||sample.distance>sample.width
      const y=sample.height+.012
      const slipAngle=abs(axle?.tanAlpha||0)
      const scrub=max(smoothstep(slipAngle,.145,.44),.42*smoothstep(axle?.combined||0,1.15,2.4))
      const lock=!front&&d.handbrake?1:0
      const slide=clamp(max(lock,scrub,(d.slip||0)*(front?.5:1))*smoothstep(u,2,8),0,1)
      const distance=hypot(x-w.x,z-w.z)
      if(!w.ready||distance>max(5,u*dt*2.5)){
        w.ready=true;w.last.on=false
        w.x=x;w.y=y;w.z=z
        continue
      }
      const wheelYaw=d.yaw+(front?(d.wheelSteer?.[i]??d.steer??0):0)
      const px=cos(wheelYaw),pz=-sin(wheelYaw)
      const mark=!dirt&&slide>.23
      const last=w.last
      if(mark||last.on){
        const length=last.on?hypot(x-last.x,z-last.z):0
        if(!last.on||length>.12||!mark){
          const half=front?.105:.119,dx=px*half,dz=pz*half
          const dy=(world.height(x+dx,z+dz)-world.height(x-dx,z-dz))*.5
          const power=mark?min(.71,(slide-.16)*.9)*(1-.65*wet):0
          const t=last.t+length
          if(last.on&&length<5&&length>.008)skids.add(last,x,y,z,dx,dy,dz,power,t)
          last.x=x;last.y=y;last.z=z;last.dx=dx;last.dy=dy;last.dz=dz
          last.power=last.on?power:0;last.t=t;last.on=mark
        }
      }
      // A soft, short dust veil is tied to deliberate slip, not ordinary wheel speed.
      const lateralDrift=abs(d.slipAngle||0)>.15||(d.slip||0)>.28
      const drift=(d.drifting||lateralDrift||d.handbrake)?smoothstep(slide,.23,.76):0
      const amount=w.emit[DUST]+min(distance,4)*drift*(front?.31:.80)*(dirt?1.06:.84)
      const count=floor(amount)
      w.emit[DUST]=drift>.001?amount-count:0
      for(let k=0;k<count;k++){
        const f=(k+random())/count,trail=travel*(.13+random()*.19),sideShift=(random()-.5)*.22
        const xx=w.x+(x-w.x)*f+c*sideShift+s*trail,zz=w.z+(z-w.z)*f-s*sideShift+c*trail
        const yy=w.y+(y-w.y)*f+.045+random()*.055
        const spread=side*.16+(random()-.5)*.68,push=.36+.58*random()
        particles.add(xx,yy,zz,c*spread+s*push*travel,.12+random()*.29,-s*spread+c*push*travel,.61+random()*.55,DUST,.36+random()*.39+fast*.14,(.065+.074*drift)*(1-.21*wet),random()*6.283)
        dustThisFrame++
      }
      w.x=x;w.y=y;w.z=z
    }
    particles.commit()
    skids.commit()
  }
  function reset(){
    time.value=0
    particles.reset();skids.reset()
    for(const w of wheels){w.ready=w.last.on=false;w.last.t=0;w.emit.fill(0)}
  }
  return {update,reset,get dustThisFrame(){return dustThisFrame}}
}
