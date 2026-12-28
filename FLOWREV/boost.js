import * as T from 'three'
// Meridian particle motion and event timing, with FLOWREV pipe anchors and ignition.
const {smoothstep,clamp}=T.MathUtils
const rng=Math.random

// A bounded set of velocity-oriented puffs. Position is world space for
// condensate and sparks, and vehicle space for the pressurised gas jets.
function sprites(parent,name,count,smoke=false){
  const g=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry())
  const data=new T.InstancedInterleavedBuffer(new Float32Array(count*12),12)
  data.setUsage(T.DynamicDrawUsage)
  for(const [i,key] of ['particle','motion','heat'].entries()){
    g.setAttribute(key,new T.InterleavedBufferAttribute(data,4,i*4))
  }
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:smoke?T.NormalBlending:T.AdditiveBlending,
    vertexShader:`
      attribute vec4 particle,motion,heat;
      varying vec2 offset;
      varying vec4 tone;
      void main(){
        vec4 centre=modelViewMatrix*vec4(particle.xyz,1.);
        vec2 v=(modelViewMatrix*vec4(motion.xyz,0.)).xy;
        vec2 f=normalize(v+vec2(0.,.0001));
        offset=uv*2.-1.;
        vec2 scale=particle.w*vec2(1.,1.+min(length(v)*.26,1.18));
        if(heat.a<0.)scale.y+=clamp(length(v)*.016,.015,.236);
        centre.xy+=mat2(f.y,-f.x,f.x,f.y)*(offset*scale);
        gl_Position=projectionMatrix*centre;
        tone=heat;
      }`,
    fragmentShader:`
      varying vec2 offset;
      varying vec4 tone;
      void main(){
        float q=dot(offset,offset);
        if(q>=1.)discard;
        float age=tone.x, strength=tone.y;
        vec2 uv=offset*3.6;
        float noise=sin(uv.x*1.75+sin(uv.y+tone.z)+age*6.)*sin(uv.y*2.4+tone.z);
        ${smoke?`
          float alpha=pow(1.-q,2.2)*(.84+noise*.16)*strength;
          gl_FragColor=vec4(vec3(.61,.648,.674),alpha);
        `:`
          vec3 rgb;
          float alpha;
          if(tone.w<0.){
            rgb=mix(vec3(4.2,2.81,1.12),vec3(3.,.58,.04),age);
            alpha=(1.-age)*(1.-q)*strength;
          }else{
            float density=max(0.,1.-q*(1.+.29*noise));
            vec3 blue=vec3(.072,.34,2.72);
            vec3 orange=mix(vec3(2.24,.118,.009),vec3(3.7,1.43,.117),density*density);
            rgb=tone.w>1.5?mix(vec3(.43,1.1,3.4),vec3(.018,.18,2.73),age):mix(blue,orange,smoothstep(.087,.42,age));
            rgb+=vec3(.56,.39,.27)*pow(density,5.);
            alpha=density*density*strength*(1.-age*age);
          }
          gl_FragColor=vec4(rgb,alpha);
        `}
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const mesh=new T.Mesh(g,material)
  mesh.name='Exhaust / '+name;mesh.frustumCulled=false
  mesh.visible=false;mesh.renderOrder=smoke?11:14
  g.instanceCount=0;parent.add(mesh)
  const pool=Array.from({length:count},()=>({p:new T.Vector3(),v:new T.Vector3()}))
  let cursor=0
  return {
    mesh,
    spawn(x,y,z,life,size,level){
      const o=pool[cursor]
      cursor=(cursor+1)%count
      o.p.set(x,y,z+.018)
      o.size=size;o.level=level;o.seed=rng()*12;o.t=0;o.life=life
      return o
    },
    reset(){for(const o of pool)o.life=0;mesh.visible=false;g.instanceCount=0},
    advance(dt,step){
      let i=0
      for(const o of pool){
        if(!o.life||(o.t+=dt)>=o.life)continue
        const age=o.t/o.life
        step(o,age,Math.min(o.t,dt))
        o.p.toArray(data.array,i);data.array[i+3]=o.radius
        o.v.toArray(data.array,i+4)
        data.array[i+8]=age;data.array[i+9]=o.gain;data.array[i+10]=o.seed
        data.array[i+11]=o.spark?-1:o.nitro?2:1
        i+=12
      }
      if(i){data.clearUpdateRanges();data.addUpdateRange(0,i);data.needsUpdate=true}
      mesh.visible=i>0
      return g.instanceCount=i/12
    }
  }
}

function makeFlameRoots(root,pipes){
 const g=new T.CylinderGeometry(.135,1,1,16,1,true);g.rotateX(Math.PI/2);g.translate(0,0,.5)
 const uniforms={heat:{value:0},blue:{value:0},clock:{value:0}}
 const m=new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
  vertexShader:[
   'varying float axial;varying vec3 facing,look;',
   'void main(){axial=position.z;vec4 v=modelViewMatrix*vec4(position,1.);facing=normalize(normalMatrix*normal);look=normalize(-v.xyz);gl_Position=projectionMatrix*v;}'
  ].join('\n'),
  fragmentShader:[
   'varying float axial;varying vec3 facing,look;uniform float heat,blue,clock;',
   'void main(){',
   ' float rim=pow(abs(dot(normalize(facing),normalize(look))),.54);',
   ' float stream=(1.-smoothstep(.41,1.,axial))*(.91+.09*sin(8.*axial-32.*clock));',
   ' vec3 orange=mix(vec3(1.92,1.06,.38),vec3(2.25,.52,.044),smoothstep(.09,.86,axial));',
   ' vec3 azure=mix(vec3(.29,1.08,2.70),vec3(.09,.42,2.03),smoothstep(.03,.79,axial));',
   ' gl_FragColor=vec4(mix(orange,azure,blue),heat*stream*(.32+.61*rim));',
   ' #include <tonemapping_fragment>',
   ' #include <colorspace_fragment>',
   '}'
  ].join('\n')})
 const meshes=pipes.map(([x,y,z])=>{const o=new T.Mesh(g,m);o.name="Continuous flame at exhaust lip";o.position.set(x,y,z-.012);o.visible=false;o.renderOrder=13;root.add(o);return o})
 let time=0
 function update(dt,warm,boost){
  time+=dt;const energy=clamp(Math.max(warm*.96,boost),0,1)
  uniforms.heat.value=energy;uniforms.blue.value=clamp(boost*1.23,0,1);uniforms.clock.value=time
  for(const o of meshes){o.visible=energy>.036;if(o.visible){const r=.027+.017*energy;o.scale.set(r,r,.10+.16*energy+.07*boost)}}
 }
 return {update,meshes}
}

function makeExhaust(scene,car){
  const pipes=car.dimensions.pipes?car.dimensions.pipes.map(([x,z,y])=>[x,y,z]):/GT-R/i.test(car.root.name)?[-.691,-.551,.551,.691].map(x=>[x,.285,Math.abs(x)>.63?2.272:2.305]):[[-.677,.503,2.577],[.677,.503,2.577]]
  const root=car.root,core=makeFlameRoots(root,pipes),smoke=sprites(scene,'vapour',96,true)
  const jets=sprites(root,'flame',208),sparks=sprites(scene,'sparks',52)
  const stats={bursts:0,pops:0,flame:0,smoke:0,sparks:0,flash:0}
  const queue=[],last=new T.Vector3()
  let active=false,gear=1,peak=0,throttle=0,cooldown=0,fade=0,vent=0,flash=0,boost=0,jetClock=0
  function burst(power,pops){
    const level=clamp(power,.2,1)
    queue.length=0
    queue.push({t:0,level,duration:.12+.2*level,main:true,phase:0})
    if(pops){
      let delay=.06
      const count=2+Math.floor(rng()*3)
      for(let i=0;i<count;i++){
        delay+=.05+rng()*.09
        queue.push({t:-delay,level:level*.6,duration:.035+rng()*.04,main:false,phase:0})
      }
    }
    throttle=0;cooldown=.35;stats.bursts++
  }
  function fire(event,dt,state,p){
    const {level,duration,main}=event
    event.t+=dt
    if(event.t<0)return
    if(!event.started){
      event.started=true
      if(!main)stats.pops++
      flash=Math.max(flash,level)
      if(p.sparks&&(main||rng()<.5))for(const [x,y,z] of pipes){
        const n=Math.round((3+7*level)*.4)
        for(let j=0;j<n;j++){
          const a=sparks.spawn(x,y,z,.18+.29*rng(),.005+rng()*.004,level)
          a.spark=true;a.p.applyMatrix4(root.matrixWorld)
          a.v.set((rng()-.5)*4,rng()*2.61-.33,5+7*rng()-.92*state.speed).applyQuaternion(root.quaternion)
        }
      }
    }
    const progress=Math.min(.97,event.t*.88/duration)
    event.phase+=Math.min(dt,duration)*145
    while(event.phase>=1){
      event.phase--
      for(const [x,y,z] of pipes){
        const strength=level*(1-smoothstep(progress,.49,1))
        const a=jets.spawn(x,y,z,.098+.061*rng(),(.054+.028*rng())*(.63+.56*strength),strength)
        a.nitro=false
        a.v.set((rng()-.5)*.81,.08+.22*rng(),(5+3*level)*(.85+.27*rng()))
        a.p.x+=(rng()-.5)*.029;a.p.y+=(rng()-.5)*.022
        // Sub-frame birth times keep the newest pulse at the pipe rim
        // even if a low frame rate emits many puffs in one update.
        a.t=Math.min(dt,Math.floor(event.phase)/145+.001)-dt
      }
    }
  }
  function update(dt,state,p={}){
    const speed=Math.abs(state.speed),kmh=speed*3.6
    const jump=last.distanceToSquared(root.position)>(2+speed*dt*1.5)**2
    last.copy(root.position)
    if(!state.engine||!active||jump){
      if(active||state.engine){
        smoke.reset();jets.reset();sparks.reset();queue.length=0
        stats.flame=stats.smoke=stats.sparks=stats.flash=0
        gear=state.gear;peak=throttle=flash=cooldown=vent=boost=jetClock=0
        fade=1-smoothstep(kmh,1,5)
      }
      active=!!state.engine
      if(!active){stats.warm=stats.blue=0;core.update(0,0,0)}
    }
    if(!active||dt<=0)return
    dt=Math.min(.1,dt)
    root.updateWorldMatrix(true,false)
    peak=Math.max(state.rpm||0,peak-5000*dt)
    const gas=state.gas||0
    throttle=Math.max(gas,throttle-2*dt)
    cooldown-=dt
    if(gear!==state.gear){
      if(cooldown<=0&&gear>=1&&state.gear>gear&&kmh>12)burst(.34+.53*smoothstep(peak,2100,6900),false)
      else if(cooldown<=0&&state.gear>=1&&state.gear<gear&&kmh>25)burst(.5,true)
      gear=state.gear
    }else if(cooldown<=0&&gear>0&&throttle>.75&&gas<.15&&state.rpm>4800)burst(.45,true)
    const target=1-smoothstep(kmh,1,5)
    fade+=(target-fade)*Math.min(1,dt*(target<fade?4:1.5))
    vent+=dt*13*fade
    while(vent>=1){
      vent--
      for(const [x,y,z] of pipes){
        const a=smoke.spawn(x,y,z,.76+rng()*.51,.085+.064*rng(),fade*(.088+.032*(p.rain||0)))
        a.p.applyMatrix4(root.matrixWorld)
        a.v.set((rng()-.5)*.34,.12+.18*rng(),.93+.58*rng()-.68*state.speed).applyQuaternion(root.quaternion)
      }
    }
    flash*=Math.exp(-14*dt)
    boost+=(clamp(state.nitroActive||0,0,1)-boost)*Math.min(1,dt*(state.nitroActive?17:7))
    if(boost>.035){
      jetClock+=dt*159
      while(jetClock>=1){
        jetClock--
        for(const [x,y,z] of pipes){
          const a=jets.spawn(x,y,z,.112+.047*rng(),.061+.024*rng(),boost*(.58+rng()*.37))
          a.nitro=true
          a.v.set((rng()-.5)*.32,(rng()-.38)*.29,8.1+3.7*boost+1.05*rng())
          a.t=Math.min(dt,Math.floor(jetClock)/159+.001)-dt
        }
      }
    }
    for(let i=queue.length-1;i>=0;i--){
      const event=queue[i]
      fire(event,dt,state,p)
      if(event.t>=event.duration)queue.splice(i,1)
    }
    stats.smoke=smoke.advance(dt,(o,a,h)=>{
      o.v.multiplyScalar(Math.exp(-2*h))
      o.v.y+=h*.69;o.v.x+=h*(p.wind||0)*.38
      o.p.addScaledVector(o.v,h)
      o.gain=o.level*(1-a)**2;o.radius=o.size*(.55+3.8*a)
    })
    stats.flame=jets.advance(dt,(o,a,h)=>{
      o.v.z*=Math.exp(-5*h);o.v.y+=h*1.78
      o.p.addScaledVector(o.v,h)
      o.radius=o.size*(.73+.54*Math.sin(a*Math.PI))
      o.gain=.69*o.level*(1-.68*a)
    })
    stats.sparks=sparks.advance(dt,(o,a,h)=>{
      o.v.multiplyScalar(Math.exp(-.72*h));o.v.y-=9.8*h
      o.p.addScaledVector(o.v,h)
      if(o.p.y<root.position.y+.013){
        o.p.y=root.position.y+.013
        o.v.y=Math.abs(o.v.y)*.31
      }
      o.gain=.95*o.level;o.radius=o.size
    })
    stats.flash=Math.max(flash,.78*boost)*(.33+.29*(p.night||0)+.16*(p.wet||0))
    stats.warm=flash*(.35+.21*(p.wet||0));stats.blue=boost
    core.update(dt,flash,boost)
  }
  function reset(){
    active=false;smoke.reset();jets.reset();sparks.reset();queue.length=0;core.update(0,0,0)
    stats.flame=stats.smoke=stats.sparks=stats.flash=stats.warm=stats.blue=0
  }
  return {update,stats,reset,group:jets.mesh,pipes,cores:core.meshes}
}

export function makeNitro(scene){
 const rigs=new WeakMap(),hidden={visible:false},empty={smoke:0,flame:0,sparks:0,flash:0,warm:0,blue:0,bursts:0,pops:0}
 let carBefore=null,active=null
 function update(car,drive,running,motorRpm,motorGas,dt,weather,profile){
  if(carBefore!==car){active?.reset();carBefore=car;active=rigs.get(car)||null}
  if(running&&!active){active=makeExhaust(scene,car);rigs.set(car,active)}
  if(!active)return
  const bursts=active.stats.bursts
  active.update(dt,{engine:running,speed:drive.speed,rpm:motorRpm,gas:motorGas,gear:drive.gear,nitroActive:drive.nitroPower,inside:drive.inside},
    {wind:.38,rain:weather.rain,wet:weather.wet,sparks:profile!=="performance",night:Math.max(0,1-weather.ambient*.64)})
  if(active.stats.bursts>bursts)drive.flame=Math.max(drive.flame||0,.47)
 }
 return {update,reset(){active?.reset()},get stats(){return active?.stats??empty},get group(){return active?.group??hidden},get nozzles(){return active?.pipes??[]},get cores(){return active?.cores??[]}}
}
