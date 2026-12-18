// Keep the animation in browser chrome, above the native page view.
;(()=>{
 const button=$('downloadFox'),fox=button.querySelector('svg')
 const jobs=new Map()
 let hide
 function catchFile(){
  for(const a of fox.getAnimations({subtree:true}))a.cancel()
  if(!motionEnabled())return
  const run=Math.min(370,fox.getBoundingClientRect().left*.48)
  const start='translateX(-'+run+'px)'
  fox.animate([{transform:start+' scale(.6)',opacity:0},{transform:start,opacity:1,offset:.12},
   {transform:start,offset:.4},{transform:'translateX(4px)',offset:.94},{transform:'none'}],1450)
  function move(selector,origin,frames,duration,delay=0,iterations=1){
   for(const part of fox.querySelectorAll(selector)){
    part.style.transformOrigin=origin
    part.animate(frames.map(transform=>({transform})),{duration,delay,iterations,easing:'ease-in-out'})
   }
  }
  fox.querySelector('.morsel').animate([
   {transform:'translate(70px,-15px) rotate(24deg)',opacity:0},
   {transform:'translate(40px,-7px)',opacity:1,offset:.3},
   {transform:'translate(6px,0)',opacity:1,offset:.75},
   {transform:'translate(60px,23px) scale(0)',opacity:1}],{duration:420,delay:80})
  move('.jaw','44px 23px',['none','rotate(19deg)','none'],310,190)
  move('.head','47px 26px',['none','rotate(-13deg)','rotate(9deg)','none'],430,170)
  move('.pup','42px 34px',['none','translateY(-4px)','none'],160,560,5)
  move('.brush','34px 32px',['none','rotate(16deg)','none'],200,0,7)
  for(const [selector,angle] of [['.paw:first-child',30],['.other',-30]]){
   move(selector,'42px 32px',['none','skewX('+angle+'deg)','skewX('+(-angle)+'deg)','none'],160,560,5)
  }
 }
 tail.downloadStatus(job=>{
  const fresh=!jobs.has(job.id)
  if(job.done)jobs.delete(job.id)
  else jobs.set(job.id,job)
  if(fresh&&job.state==='Отменено')return
  clearTimeout(hide)
  const current=Array.from(jobs.values()).at(-1)||job
  button.hidden=false
  button.toggleAttribute('data-done',!jobs.size)
  const warn=current.done&&current.risk&&current.state==='Загружено'
  button.toggleAttribute('data-risk',!!warn)
  button.title=current.title+' · '+current.state+' (Ctrl+J)'
  button.setAttribute('aria-label','Загрузки: '+button.title)
  button.querySelector('span').textContent=(jobs.size>1?jobs.size+' ↓  ':'')+(warn?'⚠ Осторожно':current.state)
  button.style.setProperty('--received',current.state.endsWith('%')?current.state.replace(' ',''):'0%')
  if(fresh)catchFile()
  if(!jobs.size)hide=setTimeout(()=>{button.hidden=true},3200)
 })
})()
