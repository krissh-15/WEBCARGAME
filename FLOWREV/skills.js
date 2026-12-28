// Forza-style skill chain: skills add points, variety raises the multiplier, a crash loses the chain.
export function makeSkills(){
 const el=document.createElement('div');el.className='skills';document.body.append(el)
 let total=0;try{total=Number(localStorage.getItem('flowrev.xp'))||0}catch{}
 let chain=0,mult=1,idle=0,cool=0,label='',kinds=new Set(),shown=0
 const level=()=>1+Math.floor(Math.sqrt(total/5000))
 const save=v=>{total+=v;try{localStorage.setItem('flowrev.xp',total)}catch{}}
 addEventListener('flowrev-xp',e=>save(e.detail))
 function end(lost){
  if(!chain)return
  if(lost)label='Chain lost';else{const v=Math.round(chain*mult);save(v);label='+'+v.toLocaleString()+' banked · Level '+level()}
  el.className='skills on '+(lost?'lost':'bank');el.textContent=label;shown=1.8;chain=0;mult=1;kinds.clear()
 }
 return {update(dt,d,foot,traffic){
  if(shown>0&&(shown-=dt)<=0&&!chain)el.className='skills'
  if(foot){end(false);return}
  const v=Math.abs(d.speed),slip=Math.abs(d.slipAngle||0);cool-=dt
  if((d.hit||0)>.3){end(true);return}
  let add=0,name=''
  const skill=(n,p)=>{add+=p;name=n;kinds.add(n)}
  if(v>50)skill('Speed',v*4*dt)
  if(v>8&&slip>.13)skill(slip>.5?'Great drift':'Drift',v*slip*70*dt)
  if(d.airborne&&v>10)skill('Air',700*dt)
  if(v>22&&cool<0&&traffic.collision(d.x,d.z,3)&&!traffic.collision(d.x,d.z,1.3)){skill('Near miss',600);cool=2}
  if(add){chain+=add;idle=0;mult=Math.min(10,Math.max(mult,kinds.size+Math.floor(chain/2500)));el.className='skills on';el.innerHTML='<small>'+name+'</small><b>'+Math.round(chain).toLocaleString()+'</b><em>x'+mult+'</em>'}
  else if(chain&&(idle+=dt)>2.2)end(false)
 }}
}
