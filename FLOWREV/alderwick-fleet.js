import * as T from 'three'

// Preserve the existing driving profile ID and local axle frame, in metres.
export const TURBO=7
export const fleet=[]
fleet[TURBO]={
  name:'turbo',label:'Porsche 911 Turbo S',paint:0x53563b,cockpit:false,
  l:4.56,w:2.04,h:1.306,wb:2.45,r:.34,radius:[.34,.359],
  z:[-1.26,1.19],track:[.795,.806],tail:[.606,.78,2.097],head:[.68,.697,-1.82],
  plate:[0,.524,2.241],pipes:[[-.106,2.255,.237],[.106,2.255,.237]]
}

// Highvale packed mesh. Each 14-byte vertex stores XYZ, normal, panel ID and UV.
class Shell {
  constructor(){this.p=[];this.n=[];this.r=[];this.uv=[];this.idx=[];}
  vertex(x,y,z,role,nx,ny,nz,u=0,v=0){
    this.p.push(x,y,z);this.n.push(nx,ny,nz);this.uv.push(u,v);this.r.push(role);
  }
  quad(a,b,c,d,role){
    const i=this.r.length;
    const u=new T.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
    const v=new T.Vector3(d[0]-a[0],d[1]-a[1],d[2]-a[2]);
    u.cross(v).normalize();
    for(const t of [a,b,c,d])this.vertex(...t,role,u.x,u.y,u.z);
    this.idx.push(i,i+1,i+2,i,i+2,i+3);
  }
  box(x,y,z,w,h,l,role){
    const a=x-w*.5,b=x+w*.5,c=y-h*.5,d=y+h*.5,e=z-l*.5,f=z+l*.5;
    this.quad([a,c,f],[b,c,f],[b,d,f],[a,d,f],role);
    this.quad([b,c,e],[a,c,e],[a,d,e],[b,d,e],role);
    this.quad([a,d,f],[b,d,f],[b,d,e],[a,d,e],role);
    this.quad([b,c,f],[a,c,f],[a,c,e],[b,c,e],role);
    this.quad([b,c,f],[b,c,e],[b,d,e],[b,d,f],role);
    this.quad([a,c,e],[a,c,f],[a,d,f],[a,d,e],role);
  }
  geometry(){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(this.p,3));
    g.setAttribute('normal',new T.Float32BufferAttribute(this.n,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2));
    g.setAttribute('panel',new T.Float32BufferAttribute(this.r,1));
    g.setIndex(this.idx);
    return g;
  }
  read(data){
    const view=new DataView(data),n=view.getUint32(0,true);
    if(!n || 4+14*n>=data.byteLength || (data.byteLength-4-14*n)%12)throw new Error("Invalid Turbo mesh")
    for(let i=0;i<n;i++){
      const o=i*14+4;
      this.vertex(view.getInt16(o,true)*.0001,view.getInt16(o+2,true)*.0001,view.getInt16(o+4,true)*.0001,
        view.getUint8(o+9),view.getInt8(o+6)/127,view.getInt8(o+7)/127,view.getInt8(o+8)/127,
        view.getInt16(o+10,true)*.0001,view.getInt16(o+12,true)*.0001);
    }
    for(const i of new Uint32Array(data.slice(n*14+4))){
      if(i>=n)throw new Error("Turbo index outside the vertex buffer")
      this.idx.push(i)
    }
    return this;
  }
}

function wing(s){
  // Two shaped aluminium hangers attached to the moving factory spoiler.
  function extrude(x,thickness,curve,role){
    const a=curve.map(([y,z])=>[x-thickness/2,y,z])
    const b=curve.map(([y,z])=>[x+thickness/2,y,z])
    for(let j=0;j<a.length;j++){
      const k=(j+1)%a.length
      s.quad(a[j],b[j],b[k],a[k],role)
      if(j>0&&j<a.length-1){
        s.quad(a[0],a[j],a[k],a[k],role)
        s.quad(b[0],b[k],b[j],b[j],role)
      }
    }
  }
  for(const side of [-1,1]){
    s.box(side*.39,.958,1.993,.071,.031,.175,19)
    extrude(side*.39,.026,[[.957,1.932],[1.306,2.022],[1.335,2.066],[1.342,2.16],[1.316,2.166],[1.274,2.104],[.957,2.045]],19)
    extrude(side*.935,.02,[[1.226,1.921],[1.347,1.953],[1.377,2.231],[1.276,2.244],[1.221,2.125]],19)
  }
  extrude(0,1.87,[[1.271,1.948],[1.291,1.943],[1.312,2.067],[1.347,2.227],[1.325,2.229],[1.279,2.101]],19)
  s.box(0,1.343,2.223,1.857,.026,.017,1)
}

async function read(file){
  const url=new URL('./assets/porsche/'+file+'.bin',import.meta.url)
  const response=await fetch(url)
  if(!response.ok)throw new Error('Missing Turbo part '+file+' ('+response.status+')')
  const shell=new Shell().read(await response.arrayBuffer())
  if(file==='turbo-hero')wing(shell)
  return shell.geometry()
}

export async function loadTurbo(){
  const [body,cabin,front,rear]=await Promise.all(
    ['turbo-hero','turbo-cabin','wheelF-hero','wheelR-hero'].map(read)
  )
  return {body,cabin,wheels:[front,rear]}
}

