// Level foundations reach below every sampled corner of the footprint.
export function foundation(world,x,z,width,depth,yaw=0){
 const c=Math.cos(yaw),s=Math.sin(yaw)
 let low=Infinity,high=-Infinity
 for(const u of [-.5,0,.5])for(const v of [-.5,0,.5]){
  const y=world.height(x+c*u*width+s*v*depth,z-s*u*width+c*v*depth)
  low=Math.min(low,y);high=Math.max(high,y)
 }
 return {floor:high+.12,bottom:low-.8}
}
