export function eventRoutes(world){
 // path, style, from, to (fractions of the road), name, drift target
 return [[0,'speed',.035,.50,'Coastal Sprint'],[0,'speed',.53,.98,'Circuit Run'],[3,'drift',.06,.94,'Mountain Drift',350],
  [4,'speed',.04,.96,'Deepwood Sprint'],[5,'duel',.04,.96,'Skyline Duel'],[6,'speed',.04,.96,'Southbank Night Run'],
  [2,'time',.04,.96,'Valley Time Attack'],[4,'drift',.55,.97,'Deepwood Drift',600],
  [7,'trap',.1,.62,'Dune Speed Trap',190],[7,'speed',.45,.95,'Desert Raid'],[8,'duel',.05,.93,'Neon City Showdown'],[9,'drift',.08,.92,'Downtown Drift',500],
  [10,'zone',.1,.9,'Azure Coast Speed Zone',130],[11,'speed',.06,.94,'Sunset Shore Run'],[12,'time',.05,.95,'Ironworks Time Attack'],[13,'drift',.1,.9,'Freight Yard Drift',500],[2,'speed',.1,.9,'Village Rally']].map(([id,mode,from,to,label,target=0])=>{
  const path=world.paths[id].points,length=world.paths[id].length,start=length*from,end=length*to
  let points=[world.at(id,start),...path.filter(p=>p.s>start&&p.s<end),world.at(id,end)]
  // slide gates along the road until both pylons stand clear of every carriageway
  const free=p=>[-1,1].every(d=>world.roadClear(p.x-p.dz*d*(p.width+1.8),p.z+p.dx*d*(p.width+1.8),1))
  const a=Math.max(0,points.findIndex(free));let b=points.length-1;while(b>a+20&&!free(points[b]))b--
  points=points.slice(a,b+1);const from2=points[0].s,to2=points.at(-1).s
  const checks=Array.from({length:12},(_,i)=>world.at(id,from2+(to2-from2)*(i+1)/12))
  return {id,mode,label,target,points,checks,start:points[0],end:points.at(-1)}
 })
}
