import * as T from 'three'
import {rng as random} from './world.js'
// Aggregate generator from Slipstream materials.js.
export function makeSlipstreamAggregate(){
  const r=random(462622),sheet=document.createElement('canvas'),n=1536
  sheet.width=sheet.height=n
  const ctx=sheet.getContext('2d'),im=ctx.createImageData(n,n)
  for(let i=0;i<im.data.length;i+=4){
    const value=130+(r()+r()-1)*117
    im.data[i]=im.data[i+1]=im.data[i+2]=value;im.data[i+3]=255
  }
  ctx.putImageData(im,0,0)
  function fracture(x,y,a,steps,w){
    ctx.beginPath()
    ctx.moveTo(x,y)
    for(let j=0;j<steps;j++){
      a+=(r()-.5)*.52
      x+=Math.cos(a)*9+(r()-.5)*7;y+=Math.sin(a)*9+(r()-.5)*7
      ctx.lineTo(x,y)
      if(r()<.18)ctx.lineTo(x+r()*12-6,y+r()*12-6)
    }
    ctx.lineWidth=w*3;ctx.strokeStyle='#25221f33';ctx.stroke()
    ctx.lineWidth=w;ctx.strokeStyle='#201f1acc';ctx.stroke()
    if(steps>10)fracture(x,y,a+.84,9,w*.63)
  }
  for(let j=0;j<29;j++)fracture(100+r()*1310,r()*n,r()*.86+1.1,5+Math.floor(r()*28),.7+r()*1.2)
  const t=new T.CanvasTexture(sheet)
  t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8
  return t
}

