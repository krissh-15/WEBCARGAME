// iPhone browsers have no element fullscreen; the only true fullscreen there is a Home Screen app.
export async function toggleFullscreen(){
 const d=document,el=d.documentElement
 const request=el.requestFullscreen||el.webkitRequestFullscreen,exit=d.exitFullscreen||d.webkitExitFullscreen
 try{
  if(d.fullscreenElement||d.webkitFullscreenElement)return await exit.call(d)
  if(!request)throw 0
  await request.call(el)
  await screen.orientation?.lock?.('landscape').catch(()=>{})
 }catch{sheet()}
}
function sheet(){
 if(document.querySelector('.ios-sheet'))return
 const standalone=navigator.standalone||matchMedia('(display-mode: standalone),(display-mode: fullscreen)').matches
 const s=document.createElement('div');s.className='ios-sheet'
 s.innerHTML='<div><h2>'+(standalone?'You’re in full screen':'Play full screen on iPhone')+'</h2>'+(standalone?'<p>Turn your phone sideways for the widest view.</p>':'<ol><li>Tap the <b>Share</b> button in your browser.</li><li>Choose <b>Add to Home Screen</b>.</li><li>Open <b>FLOWREV</b> from the new icon.</li></ol>')+'<button>Got it</button></div>'
 s.querySelector('button').onclick=()=>s.remove();document.body.append(s)
}
