import {deflateSync} from 'node:zlib'
import {writeFileSync} from 'node:fs'

const crcTable=Array.from({length:256},(_,i)=>{
 let c=i
 for(let j=0;j<8;j++)c=c&1?0xedb88320^(c>>>1):c>>>1
 return c>>>0
})
function chunk(type,data){
 const tag=Buffer.from(type),body=Buffer.concat([tag,data])
 let crc=0xffffffff
 for(const b of body)crc=crcTable[(crc^b)&255]^(crc>>>8)
 const out=Buffer.alloc(data.length+12)
 out.writeUInt32BE(data.length);body.copy(out,4);out.writeUInt32BE((crc^0xffffffff)>>>0,out.length-4)
 return out
}
const dark=[[3,43],[22,16],[53,16],[48,24],[29,24],[25,30],[45,30],[40,38],[20,38],[15,46],[3,46]]
const mark=[[7,43],[25,19],[52,19],[48,25],[29,25],[25,31],[44,31],[40,37],[21,37],[16,43]]
const slash=[[25,46],[30,39],[45,39],[40,46]]
function inside(x,y,poly){
 let hit=false
 for(let i=0,j=poly.length-1;i<poly.length;j=i++){
  const [a,b]=poly[i],[c,d]=poly[j]
  if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)hit=!hit
 }
 return hit
}
function pixel(x,y){
 const dx=Math.max(0,16-x,x-48),dy=Math.max(0,16-y,y-48)
 if(dx*dx+dy*dy>15*15)return [0,0,0,0]
 let c=[42-17*y/64,25-12*y/64,61-20*y/64,255]
 if((x-34)**2+(y-28)**2<19**2){
  const t=Math.max(0,Math.min(1,(y-9)/38))
  c=[255,224-165*t,113+42*t,255]
 }
 if(inside(x,y,dark))c=[33,19,47,255]
 if(inside(x,y,mark))c=[255,245,230,255]
 if(inside(x,y,slash))c=[255,78,170,255]
 if(x>=14&&x<=47&&Math.abs(y-51)<1)c=[255,178,96,255]
 return c
}
function png(size){
 const raw=Buffer.alloc((size*4+1)*size)
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const sum=[0,0,0,0]
  for(const u of [.25,.75])for(const v of [.25,.75]){
   const c=pixel((x+u)*64/size,(y+v)*64/size)
   for(let k=0;k<4;k++)sum[k]+=c[k]/4
  }
  const i=y*(size*4+1)+1+x*4
  for(let k=0;k<4;k++)raw[i+k]=Math.round(sum[k])
 }
 const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(size);ihdr.writeUInt32BE(size,4);ihdr[8]=8;ihdr[9]=6
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ihdr),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))])
}
for(const [name,size] of [['apple-touch-icon.png',180],['flowrev-192.png',192],['flowrev-512.png',512],['vale-icon.png',512]])
 writeFileSync(name,png(size))
