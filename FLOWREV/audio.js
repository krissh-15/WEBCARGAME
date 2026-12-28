// Stereo engine and environment synthesis adapted from Morax Highvale / Graveline.
// One 720° cycle holds six uneven-strength pulses through two three-cylinder banks.
export function motorSignal(rate,model=0) {
  const spec=[{idle:830,bank:[-1,1,-1,1,-1,1],tone:[101,175,355,672,1400],low:1.03,high:1.10,air:.85,pipe:.0049},{idle:910,bank:[-1,1,-1,1,-1,1],tone:[122,203,464,801,1685],low:.87,high:1.42,air:1.50,pipe:.0038},{idle:850,bank:[-1,1,-1,1,1,-1,1,-1],tone:[112,208,427,945,2180],low:1.12,high:1.65,air:0,pipe:.0029,race:true}][model]
  const tau=2*Math.PI,N=4096
  const sat=x=>x/(1+Math.abs(x))
  const cap=x=>Math.min(1,Math.max(0,x))
  const decay=t=>Math.exp(-1/(t*rate))
  const pole=f=>1-Math.exp(-tau*f/rate)
  let random=0x1e0fb5c9
  function noise() {
    random^=random<<13;random^=random>>>17;random^=random<<5
    return random/2147483648
  }
  function lp(cutoff) {
    let y=0
    const alpha=pole(cutoff)
    return x=>y+=alpha*(x-y)
  }
  function cavity(cutoff,q) {
    const w=tau*Math.min(rate*.4,cutoff)/rate,alpha=Math.sin(w)/(2*q)
    const a=alpha/(1+alpha),b=2*Math.cos(w)/(1+alpha),c=(alpha-1)/(1+alpha)
    let u=0,v=0,y=0,z=0
    return x=>{
      const out=a*(x-v)+b*y+c*z
      v=u;u=x;z=y;y=out
      return out
    }
  }
  function delay(t) {
    const data=new Float32Array(Math.round(t*rate))
    let cursor=0
    return x=>{
      const y=data[cursor]
      data[cursor++]=x
      if(cursor===data.length)cursor=0
      return y
    }
  }
  const {bank}=spec,events=bank.length,power=[1,.91,1.05,.96,.92,1.1,.99,.87]
  const main=new Float32Array(N), side=new Float32Array(N), growl=new Float32Array(N)
  const idleCycle=new Float32Array(N)
  for(let j=0;j<N;j++){
    const r=j/N*tau
    // One exhaust event. Harmonics carry the idle on small speakers too.
    idleCycle[j]=.69*Math.sin(r)+.43*Math.sin(2*r-.55)+.28*Math.sin(3*r-1.4)+
      .143*Math.sin(4*r-.17)+.092*Math.sin(6*r+.8)+.045*Math.sin(9*r)
    main[j]=.73*Math.sin(r*events)+.39*Math.sin(r*events*.5+.42)+.24*Math.sin(r*events*2+1.7)+.17*Math.sin(r*events*3-.52)
    side[j]=.42*Math.sin(r*3+.3)+.28*Math.sin(r*9)+.18*Math.sin(r*5)+.13*Math.sin(r*7-.46)
    growl[j]=.31*Math.sin(r*9-.82)+.19*Math.sin(r*12)+.32*Math.sin(r*18+1.52)+
      .15*Math.sin(r*24)+.17*Math.sin(r*27-.2)+.11*Math.sin(r*30)+.068*Math.sin(r*36-1.2)
  }
  const rumble=cavity(spec.tone[0],1.5),caseTone=cavity(spec.tone[1],1.4),can=cavity(spec.tone[2],2.1),intake=cavity(spec.tone[3],1.9)
  const valves=cavity(spec.tone[4],2),intakeAir=cavity(2160,1.1),lowPipe=lp(1220),highPipe=lp(3570)
  const roughIdle=lp(12),removeDC=lp(28),collector=delay(spec.pipe*.66),pipe=delay(spec.pipe)
  const diff=cavity(430,1.4),pedal=cavity(72,1.8),rubber=cavity(745,3.1)
  const roadL=cavity(645,1.44),roadR=cavity(772,1.66),tread=lp(272),stones=cavity(2130,1.14)
  const gust=lp(3.8),airL=lp(783),airR=lp(864),body=lp(148),sway=lp(96)
  const airSpool=cavity(3260,1.35), squealL=cavity(1230,15),squealR=cavity(1485,17)
  const hiss=cavity(4210,1.65), flutterNoise=lp(13),scrape=cavity(1210,1.5)
  const deckLow=cavity(61,1.18),deckHigh=cavity(218,1.87)
  const inL=lp(588),inR=lp(598),glassL=lp(2710),glassR=lp(2720)
  const roadsideL=delay(.058),roadsideR=delay(.072),slapL=lp(1875),slapR=lp(2063)
  const leftWind=cavity(3140,1.6),rightWind=cavity(3280,1.8)
  const slow=1-decay(.06),fast=1-decay(.014),smooth=1-decay(.035),view=1-decay(.145)
  const discharge=decay(.00085),pebbleDecay=decay(.0032),thumpDecay=decay(.041),hitDecay=decay(.18)
  let rpm=spec.idle,speed=0,throttle=0,drift=0,gravel=0,enclosed=0,boost=0,lean=0
  let phase=0,firing=-1,shock=0,pop=0,leftPulse=0,rightPulse=0
  let idleMix=0,idleWave=0,flutter=0
  const idleBody=cavity(173,1.28),idleBreath=lp(2.2)
  let gear=1,impact=0,collision=0,pebble=0,stonePan=0,rev=0
  let frame=new Float32Array(14)
  let lastGas=0,lift=0,compressor=0,turbine=0,rubberPhase=0,rubberGlow=0
  let previousFlame=0,launchPhase=0,ignition=0,motorGain=0,starterGain=0
  const blowDecay=decay(.125),startDecay=decay(.15),turboIn=1-decay(.21)
  frame[0]=850
  function set(f){
    frame=f
    if(f[14]===1&&ignition!==1)launchPhase=0
    ignition=f[14]||0
    if(lastGas>.52&&f[1]<=.52&&rpm>3100)lift=compressor
    if(f[12]>previousFlame+.15)pop=Math.max(pop,.72*f[12])
    previousFlame=f[12]
    lastGas=f[1]
    if(f[7]!==gear){
      shock=.36+.64*throttle
      if(f[7]>gear&&throttle>.55){pop=.65*throttle;lift=.45*compressor}
      gear=f[7]
    }
    if(f[8]>impact+.07)collision=Math.max(collision,f[8])
    impact=f[8]
  }
  function render(l,r){
    const f=frame
    const idleRpm=spec.idle
    for(let i=0;i<l.length;i++){
      motorGain+=smooth*((ignition===2?1:0)-motorGain);starterGain+=fast*((ignition===1?1:0)-starterGain)
      rpm+=fast*(Math.max(180,f[0]||idleRpm)-rpm);throttle+=smooth*(f[1]-throttle);speed+=smooth*(f[2]-speed)
      drift+=smooth*(f[3]-drift);gravel+=slow*(f[4]-gravel);enclosed+=view*(f[5]-enclosed)
      boost+=smooth*(f[6]-boost);lean+=slow*(f[9]-lean)
      const a=noise(),b=noise(),c=noise(),load=throttle*(1-.78*f[11])
      const energy=cap((rpm-750)/5700), motion=cap(speed/41)
      const rough=roughIdle(a)
      const nearIdle=cap(1-(rpm-idleRpm-90)/780)*cap(1-2.25*throttle)
      idleMix+=slow*(nearIdle-idleMix)
      flutter=idleBreath(b)
      phase+=rpm*(1+rough*(.42-.36*energy)+idleMix*flutter*1.24)*N/(120*rate)
      if(phase>=N)phase-=N
      const which=(phase*events/N)|0
      if(which!==firing){
        firing=which
        const p=power[which]*(.96+.082*noise())
        if(bank[which]===-1)leftPulse+=p
        else rightPulse+=p
      }
      leftPulse*=discharge;rightPulse*=discharge
      const bursts=leftPulse+rightPulse
      const cyc=phase|0
      const delta=leftPulse-rightPulse
      const pulse=bursts+.33*delta+(a*.31+b*.12)*bursts
      const front=main[cyc]+.54*side[cyc]+.84*pulse
      const core=front-removeDC(front)
      const induction=growl[cyc]*(.08+.45*load+.44*energy)+pulse
      const low=lowPipe(.53*core+.67*rumble(core)+.47*caseTone(core)+.74*can(induction))
      const high=highPipe(.62*intake(induction)+.59*valves(pulse)+.27*induction+
        intakeAir((bursts+.08)*c)*(.19+.34*load))
      const motor=spec.low*(.58*low+.72*collector(low))+spec.high*((.18+.67*energy+.3*load)*high+.28*pipe(high))
      const pulsePhase=(cyc*events)&(N-1)
      const note=idleCycle[pulsePhase]*(1+.21*side[cyc]+flutter*3)
      const warmth=idleBody(note+.6*pulse)
      idleWave=note*.108+warmth*.069+low*.061+high*.043
      const raceBark=spec.race? .19*load*energy*Math.sin(phase/N*tau*events*2):0
      const engine=sat(motor*(.55+.65*load+.45*energy)+raceBark)*(.24+.35*load+.23*energy)+
        idleWave*idleMix*(1+.27*enclosed)
      const width=(.38*delta+.11*side[cyc])*(.11+.055*load)
      rev=(rev+speed*17/rate)%1
      const gearTone=gear<0?.065*main[(rev*N)|0]*motion:0
      const event=pedal(a*(shock+.65*collision+pop))*2.74+diff(b*(.54*shock+collision+pop))
      shock*=thumpDecay;pop*=pebbleDecay;collision*=hitDecay
      const gain=cap(speed/11)*(.41+.59*motion)*(1-f[10])
      if(noise()>.999999-(.35+3.2*gravel)*speed/rate){
        pebble=.5+.5*noise();stonePan=noise()
      }
      pebble*=pebbleDecay
      const grain=stones(a)*pebble*gain*(.14+.96*gravel)
      const scrub=drift*gain
      const tyres=(.55*tread(a)+rubber(b)*scrub*1.4+sway(c)*.85)*gain*(.38+.29*gravel)
      const friction=.11*gain*(.45+gravel+1.6*drift)
      const wind=(.019+.54*motion*motion+.22*cap((speed-32)/30))*(1+2.2*gust(c))
      const rush=body(c)*wind*1.4
      const slip=lean*drift*.52
      const boom=(2.1*deckLow(collision*b)+.85*deckHigh(collision*b))*.83
      // Twin-turbo air noise, bypass chatter on lift, small starter transient.
      compressor+=turboIn*(energy*load-compressor)
      turbine=(turbine+(750+2460*compressor+330*energy)/rate)%1
      const whistle=Math.sin(tau*turbine)*.016*compressor
      const spool=airSpool(c)*(.118*compressor+.28*boost)
      const dump=hiss(b)*lift*(.56+.28*Math.sin(80*lift))
      lift*=blowDecay
      launchPhase+=tau*(34+4*rough)/rate
      const crank=starterGain*(.09*Math.sin(launchPhase)*(.7+.25*Math.cos(launchPhase*.22))+.03*Math.sin(launchPhase*3.7)+.29*scrape(a+.42*bursts))
      // Narrow tyre resonances vary with slip and tread vibration.
      rubberPhase=(rubberPhase+(735+205*scrub+135*motion+365*flutterNoise(c))/rate)%1
      rubberGlow+=fast*(scrub*(1-.91*gravel)-rubberGlow)
      const squeal=(.07*Math.sin(rubberPhase*tau)+.45*squealL(a)+.52*squealR(b))*rubberGlow
      const mono=motorGain*(engine+spec.air*(spool+whistle+dump))+event+tyres+gearTone+boom+rush+crank+squeal
      const one=mono+width*motorGain+(grain*(1-stonePan)+roadL(a)*friction)*(1-slip)+
        airL(a)*wind+leftWind(a)*boost*.22
      const two=mono-width*motorGain+(grain*(1+stonePan)+roadR(b)*friction)*(1+slip)+
        airR(b)*wind+rightWind(b)*boost*.22
      const exteriorL=one+.113*slapL(roadsideL(two))
      const exteriorR=two+.125*slapR(roadsideR(one))
      const interiorL=.58*inL(one)+.091*glassL(one)
      const interiorR=.58*inR(two)+.091*glassR(two)
      l[i]=sat(1.68*(exteriorL+(interiorL-exteriorL)*enclosed))
      r[i]=sat(1.68*(exteriorR+(interiorR-exteriorR)*enclosed))
    }
  }
  return {set,render}
}


const processorSource=`
const createEngine=${motorSignal.toString()}
class FlowrevEngine extends AudioWorkletProcessor {
  constructor() {
    super()
    this.engines=[]
    this.active=false
    this.port.onmessage=({data})=>{
      this.active=!!data
      if(data){const m=data[13]|0;this.engine=this.engines[m]??createEngine(sampleRate,m);this.engines[m]=this.engine;this.engine.set(data)}
    }
  }
  process(inputs,outputs) {
    if(this.active)this.engine.render(outputs[0][0],outputs[0][1])
    return true
  }
}
registerProcessor('flowrev-v6',FlowrevEngine)`

// Start from a user gesture. All game events come from Drive, including
// cut in torque during gear changes, wheel slip and the shared exhaust flash.
export class AudioEngine {
  constructor() {
    this.muted=false
    this.frame=new Float32Array(15)
    this.frame[0]=850
    this.frame[7]=1
  }

  start() {
    const Context=globalThis.AudioContext||globalThis.webkitAudioContext
    if(!Context)return Promise.resolve(false)
    try {
      if(!this.ctx||this.ctx.state==='closed') {
        const ctx=this.ctx=new Context({latencyHint:'interactive'})
        this.output=ctx.createGain()
        this.output.gain.value=0
        this.output.connect(ctx.destination)
        this.ready=this.connect(ctx).then(()=>{
          this.setMuted(this.muted)
          return true
        }).catch(()=>false)
      }
      if(this.ctx.state!=='running')this.ctx.resume().catch(()=>{})
      return this.ready
    } catch {return Promise.resolve(false)}
  }

  async connect(ctx) {
    if(ctx.audioWorklet&&globalThis.AudioWorkletNode) {
      const url=URL.createObjectURL(new Blob([processorSource],{type:'text/javascript'}))
      try {
        await ctx.audioWorklet.addModule(url)
        const node=new AudioWorkletNode(ctx,'flowrev-v6',{
          numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[2]
        })
        node.connect(this.output)
        this.node=node
        this.send=data=>node.port.postMessage(data)
        return
      } catch { /* Some embedded browsers disable worklets for local origins. */ }
      finally { URL.revokeObjectURL(url) }
    }
    const node=ctx.createScriptProcessor(2048,0,2)
    const engines=[];let active=false,engine
    this.send=data=>{active=!!data;if(data){const m=data[13]|0;engine=engines[m]??motorSignal(ctx.sampleRate,m);engines[m]=engine;engine.set(data)}}
    node.onaudioprocess=({outputBuffer})=>{
      if(active)engine.render(outputBuffer.getChannelData(0),outputBuffer.getChannelData(1))
    }
    node.connect(this.output)
    this.node=node
  }

  setMuted(muted) {
    this.muted=!!muted
    if(!this.ctx||!this.output)return
    const t=this.ctx.currentTime
    this.output.gain.setTargetAtTime(this.muted?0:.72,t,.014)
    clearTimeout(this.silence)
    if(this.muted)this.silence=setTimeout(()=>{if(this.muted)this.send?.(null)},115)
    else this.send?.(this.frame)
  }

  update(dt,drive,model=0,ignition=0,motorRpm=0,gas=0) {
    const f=this.frame
    f[0]=motorRpm
    f[1]=gas
    f[2]=Math.abs(drive.speed)
    f[3]=Math.abs(drive.slip)
    f[4]=drive.dirt
    f[5]=+!!drive.inside
    f[6]=drive.nitroPower
    f[7]=drive.gear
    f[8]=drive.hit
    f[9]=Math.max(-1,Math.min(1,drive.lateralG))
    f[10]=+drive.airborne
    f[11]=drive.shift
    f[12]=drive.flame
    // The BMW uses the Porsche sound profile.
    f[13]=model===2?0:model;f[14]=ignition
    if(!this.muted&&this.ctx?.state==='running')this.send?.(f)
  }
}

