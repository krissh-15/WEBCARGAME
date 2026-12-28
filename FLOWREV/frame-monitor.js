// Non-blocking timing. GPU results are read only once the driver reports ready.
export function frameMonitor(renderer){
 const gl=renderer.getContext(),ext=gl.getExtension('EXT_disjoint_timer_query_webgl2')
 let pending=null,query=null,frame=0,cpu=0,gpu=null
 return {
  begin(enabled){
   this.start=performance.now();frame++
   if(!enabled||!ext)return
   if(pending&&gl.getQueryParameter(pending,gl.QUERY_RESULT_AVAILABLE)){
    if(!gl.getParameter(ext.GPU_DISJOINT_EXT))gpu=gl.getQueryParameter(pending,gl.QUERY_RESULT)/1e6
    gl.deleteQuery(pending);pending=null
   }
   if(!pending&&frame%30===0){query=gl.createQuery();gl.beginQuery(ext.TIME_ELAPSED_EXT,query)}
  },
  end(){
   cpu+=(performance.now()-this.start-cpu)*.12
   if(query){gl.endQuery(ext.TIME_ELAPSED_EXT);pending=query;query=null}
  },
  get cpu(){return cpu},get gpu(){return gpu}
 }
}
