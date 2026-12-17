;(()=>{
 const get=id=>document.getElementById(id)
 const box=get('review'),form=get('reviewForm'),link=get('reviewLink'),status=get('reviewStatus')
 const key='tail.review.dismissed'
 let timer,remaining=60000,started,busy=false
 const stop=()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',schedule)}
 function dismissed(){try{return !!localStorage.getItem(key)}catch{return true}}
 function remember(){stop();try{localStorage.setItem(key,'1')}catch{}}
 function close(){
  remember()
  box.hidden=true
  if(!link.hidden)link.focus({preventScroll:true})
 }
 function open(manual){
  stop()
  box.hidden=false
  if(manual)get('dismissReview').focus({preventScroll:true})
 }
 function schedule(){
  clearTimeout(timer)
  if(document.hidden){
   if(started!==undefined)remaining-=performance.now()-started
   started=undefined
  }else{
   started=performance.now()
   timer=setTimeout(()=>{if(!dismissed())open(false)},remaining)
  }
 }
 for(let i=1;i<=5;i++){
  const label=document.createElement('label'),input=document.createElement('input')
  input.type='radio';input.name='rating';input.value=i;input.required=true
  input.setAttribute('aria-label',i+' из 5')
  label.append(input,'★')
  form.querySelector('.stars').append(label)
 }
 link.onclick=()=>open(true)
 get('dismissReview').onclick=get('declineReview').onclick=close
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!box.hidden)close()})
 window.addEventListener('storage',e=>{if(e.key===key&&e.newValue){stop();box.hidden=true}})
 form.onsubmit=async e=>{
  e.preventDefault()
  if(busy)return
  busy=true
  const submit=form.querySelector('[type=submit]')
  submit.disabled=true
  status.textContent='Отправляем…'
  try{
   const response=await fetch('/api/reviews',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({rating:Number(form.elements.rating.value),text:get('reviewText').value.trim()}),signal:AbortSignal.timeout(20000)})
   if(!response.ok){
    status.textContent=response.status===429?'Отзыв недавно отправлен. Попробуйте позже.':'Не удалось отправить. Попробуйте ещё раз.'
    return
   }
   remember()
   form.reset()
   form.hidden=true
   status.textContent='Спасибо! Отзыв отправлен разработчику.'
   link.hidden=true
  }catch{status.textContent='Проверьте соединение и попробуйте ещё раз.'}
  finally{busy=false;submit.disabled=false}
 }
 fetch('/api/reviews',{signal:AbortSignal.timeout(6000)}).then(r=>r.json()).then(data=>{
  if(!data.enabled)return
  link.hidden=false
  if(!dismissed()){document.addEventListener('visibilitychange',schedule);schedule()}
 }).catch(()=>{})
})()
