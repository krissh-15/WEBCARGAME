// Normalized layouts, separate per orientation and walking/driving mode.
const key='flowrev.touch.layout.v3'
const defs={
 ignition:['START','KeyE',0],
 left:['LEFT','KeyA',1],right:['RIGHT','KeyD',1],gas:['GAS','KeyW',1],brake:['BRAKE','KeyS',1],
 hand:['DRIFT','Space',1],boost:['NITRO','ShiftLeft',1],view:['View','KeyC',0],rear:['Rear','KeyB',1],
 seat:['Enter','KeyF',0],exit:['Exit','KeyF',0],light:['Lights','KeyL',0],recover:['Reset','KeyR',0],
 menu:['Menu','KeyM',0],sky:['Weather','KeyT',0],lookL:['Look L','KeyQ',1],lookR:['Look R','KeyE',1]
}
const drive={
 left:[.10,.84],right:[.29,.84],gas:[.89,.83],brake:[.70,.87],hand:[.70,.66],boost:[.89,.60],
 recover:[.77,.24],exit:[.91,.24]
}
const walk={
 left:[.09,.85],right:[.24,.85],gas:[.195,.62],brake:[.195,.97],
 seat:[.84,.82]
}
const limit=(n,a,b)=>Math.min(b,Math.max(a,n))
export function mobileControls(root,editor,handler){
 let layouts={}
 try{const v=JSON.parse(localStorage.getItem(key)||'{}');if(v&&typeof v==='object'&&!Array.isArray(v))layouts=v}catch{}
 let mode='walk',layoutID='',editing=false,editMode='drive',selected='',revision=0,lastStamp='',done=null
 const pointers=new Map(),buttons=new Map()
 const currentDefaults=()=>((editing?editMode:mode)==='drive'?drive:walk)
 function release(){
  for(const state of pointers.values())if(state.code)handler(state.code,false,true)
  pointers.clear()
 }
 function update(force=false){
  const w=innerWidth,h=innerHeight
  layoutID=(w>=h?'wide:':'tall:')+(editing?editMode:mode)
  const stamp=[w,h,layoutID,editing,revision,selected].join('/')
  if(stamp===lastStamp&&!force)return
  lastStamp=stamp
  const baseline=currentDefaults(),set=layouts[layoutID]||{},size=limit(Math.min(w,h)*.17,56,88)
  for(const [id,b] of buttons){
   b.hidden=!baseline[id];if(!baseline[id])continue
   const v=set[id],def=baseline[id]
   const scale=Array.isArray(v)&&Number.isFinite(v[2])?limit(v[2],.7,1.65):1
   const half=size*scale*.56
   const [cx,cy]=Array.isArray(v)&&Number.isFinite(v[0]+v[1])?v:def
   b.style.left=limit(w*cx,half+6,w-half-6)+'px'
   b.style.top=limit(h*cy,half+5,h-half-5)+'px'
   b.style.width=b.style.height=size*scale+'px'
   b.classList.toggle('picked',editing&&id===selected)
  }
  if(editing)editor.querySelector('output').value=(editMode==='drive'?'Driving':'Walking')+' · '+(defs[selected]?.[0]||'Select a button')
 }
 function save(id,x,y,sz){
  const set=layouts[layoutID]||(layouts[layoutID]={})
  const old=set[id]||[...currentDefaults()[id],1]
  set[id]=[limit(x??old[0],.038,.962),limit(y??old[1],.043,.957),limit(sz??old[2],.7,1.65)]
  revision++;update()
 }
 for(const [id,[label,code,hold]] of Object.entries(defs)){
  const b=document.createElement('button')
  b.type='button';b.className='touchDriveButton';b.textContent=label;b.dataset.control=id
  b.setAttribute('aria-label',label);root.append(b);buttons.set(id,b)
  b.onpointerdown=e=>{
   e.preventDefault();b.setPointerCapture(e.pointerId)
   if(editing){
    selected=id;update()
    const box=b.getBoundingClientRect()
    pointers.set(e.pointerId,{id,dx:e.clientX-box.left-box.width*.5,dy:e.clientY-box.top-box.height*.5})
   }else{
    pointers.set(e.pointerId,{code:hold?code:null})
    handler(code,true,!!hold)
   }
  }
  b.onpointermove=e=>{
   const active=pointers.get(e.pointerId)
   if(!editing&&active&&(active.code==='KeyA'||active.code==='KeyD')){
    const a=buttons.get('left').getBoundingClientRect(),c=buttons.get('right').getBoundingClientRect()
    const code=e.clientX<(a.right+c.left)/2?'KeyA':'KeyD'
    if(code!==active.code){handler(active.code,false,true);active.code=code;handler(code,true,true)}
   }
   if(editing&&active?.id===id)save(id,(e.clientX-active.dx)/innerWidth,(e.clientY-active.dy)/innerHeight)
  }
  const up=e=>{
   const active=pointers.get(e.pointerId);if(!active)return
   pointers.delete(e.pointerId)
   if(active.code&&!Array.from(pointers.values()).some(v=>v.code===active.code))handler(active.code,false,true)
  }
  b.onlostpointercapture=b.onpointerup=b.onpointercancel=up
 }
 editor.onclick=e=>{
  const cmd=e.target.closest('[data-touch-edit]')?.dataset.touchEdit
  if(!cmd)return
  if(cmd==='mode'){editMode=editMode==='drive'?'walk':'drive';selected='';update();return}
  if(cmd==='reset'){delete layouts[layoutID];revision++;update();return}
  if(cmd==='done'){
   try{localStorage.setItem(key,JSON.stringify(layouts))}catch{}
   editing=false;release();root.classList.remove('layoutEditing');editor.hidden=true;update()
   const callback=done;done=null;callback?.();return
  }
  if(!selected)return
  const previous=layouts[layoutID]?.[selected]?.[2]??1
  save(selected,undefined,undefined,previous+(cmd==='larger'?.10:-.10))
 }
 addEventListener('resize',()=>update(true));addEventListener('blur',release)
 for(const type of ['contextmenu','selectstart','dblclick'])root.addEventListener(type,e=>e.preventDefault())
 document.addEventListener('gesturestart',e=>e.preventDefault())
 function sync(driving){
  const next=driving?'drive':'walk';if(next===mode)return
  mode=next;release();update()
 }
 function edit(callback){
  release();editing=true;editMode=mode;selected='';done=callback
  root.classList.add('layoutEditing');editor.hidden=false;update(true)
 }
 update(true)
 return {sync,release,edit,setIgnition(state,moving){
  const b=buttons.get('ignition'),label=state===1?'Starting…':state===2?'Stop engine':'Start engine'
  b.style.visibility=!editing&&state===2&&moving?'hidden':''
  if(b.getAttribute('aria-label')!==label){b.setAttribute('aria-label',label);b.textContent=state===1?'…':state===2?'STOP':'START'}
  b.disabled=!editing&&(state===1||(state===2&&moving))
 },get editing(){return editing}}
}
