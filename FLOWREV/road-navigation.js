// Road graph built only when a waypoint is requested.
export function roadNavigation(world){
 let nodes=null
 function build(){
  nodes=[];const cells=new Map(),size=20
  const key=(x,z)=>x+','+z
  world.paths.forEach((path,id)=>{
   let prev=-1
   for(const p of path.points){
    const n={x:p.x,z:p.z,id,links:[]},i=nodes.length
    nodes.push(n)
    const link=(j)=>{const d=Math.hypot(n.x-nodes[j].x,n.z-nodes[j].z);n.links.push([j,d]);nodes[j].links.push([i,d])}
    if(prev>=0)link(prev)
    const cx=Math.floor(p.x/size),cz=Math.floor(p.z/size)
    for(let x=cx-1;x<=cx+1;x++)for(let z=cz-1;z<=cz+1;z++){
     for(const j of cells.get(key(x,z))||[]){
      const q=nodes[j];if(q.id!==id&&Math.hypot(q.x-p.x,q.z-p.z)<14)link(j)
     }
    }
    const k=key(cx,cz);if(!cells.has(k))cells.set(k,[]);cells.get(k).push(i);prev=i
   }
  })
 }
 function nearest(p){
  let best=Infinity,index=0
  nodes.forEach((n,i)=>{const d=(n.x-p.x)**2+(n.z-p.z)**2;if(d<best){best=d;index=i}})
  return index
 }
 return (from,to)=>{
  if(!nodes)build()
  const start=nearest(from),end=nearest(to),dist=new Float64Array(nodes.length).fill(Infinity),prev=new Int32Array(nodes.length).fill(-1)
  const heap=[]
  function push(v){let i=heap.length;heap.push(v);while(i){const p=(i-1)>>1;if(heap[p][0]<=v[0])break;heap[i]=heap[p];i=p}heap[i]=v}
  function pop(){const root=heap[0],v=heap.pop();if(heap.length){let i=0;while(i*2+1<heap.length){let j=i*2+1;if(j+1<heap.length&&heap[j+1][0]<heap[j][0])j++;if(heap[j][0]>=v[0])break;heap[i]=heap[j];i=j}heap[i]=v}return root}
  dist[start]=0;push([0,start])
  while(heap.length){
   const [d,i]=pop();if(d!==dist[i])continue;if(i===end)break
   for(const [j,w] of nodes[i].links){const next=d+w;if(next<dist[j]){dist[j]=next;prev[j]=i;push([next,j])}}
  }
  if(!Number.isFinite(dist[end]))return [from,to]
  const result=[];for(let i=end;i!==-1;i=prev[i])result.push(nodes[i])
  return [from,...result.reverse(),to]
 }
}
