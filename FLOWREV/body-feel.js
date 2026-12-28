import {clamp,smooth} from './world.js'

// Graveline road corrugations and a damped sprung body, evaluated at the
// fixed physics rate. This is a presentation layer; contact physics stay intact.
export function bodyFeel(){
 const pose={y:0,pitch:0,roll:0}
 let yv=0,pv=0,rv=0,metres=0,impact=0,lastY,lastGrade
 function reset(){
  Object.assign(pose,{y:0,pitch:0,roll:0});yv=pv=rv=metres=impact=0;lastY=lastGrade=undefined
 }
 function step(d,h){
  if(!(h>0))return
  const u=Math.abs(d.speed),travel=smooth(.33,5,u),roughness=clamp(d.dirt||0)
  metres+=u*h
  const rough=(.005+.042*roughness)*travel
  const heave=rough*(.68*Math.sin(metres*.72)+Math.sin(metres*1.59)+.38*Math.sin(metres*4.59))
  const pitch=travel*clamp((d.longitudinalG||0)*.031,-.045,.038)+.36*rough*Math.sin(metres*.92)
  const roll=travel*clamp((d.lateralG||0)*-.064,-.084,.084)+.31*rough*Math.sin(metres*1.3)
  const hit=clamp(d.hit||0)
  if(hit>impact+.075){
   const j=hit-impact
   yv-=.88*j;pv-=.96*j*Math.sign(d.speed||1)
   rv+=clamp((d.steer||d.slipAngle||0)*3,-1,1)*1.27*j
  }
  impact=hit
  if(lastGrade!==undefined&&lastY!==undefined&&!d.airborne&&travel>.35){
   const normalKick=clamp((d.pitch-lastGrade)*u*.27,-.30,.30)
   yv+=normalKick*h*11
  }
  lastY=d.y;lastGrade=d.pitch
  const flying=d.airborne?.24:1
  yv+=(134*(flying*heave-pose.y)-(yv<0?11:15)*yv)*h
  pv+=(106*(flying*pitch-pose.pitch)-12.4*pv)*h
  rv+=(82*(flying*roll-pose.roll)-10.2*rv)*h
  pose.y=clamp(pose.y+yv*h,-.071,.087)
  pose.pitch=clamp(pose.pitch+pv*h,-.085,.085)
  pose.roll=clamp(pose.roll+rv*h,-.108,.108)
 }
 return {pose,step,reset}
}

