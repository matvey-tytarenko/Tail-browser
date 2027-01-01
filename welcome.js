const guide=$('guide')
const steps=Array.from($('steps').children)
let step=0, waiting=false, isDefault=false, busy=false
const guideEngine=$('guideEngine')
guideEngine.innerHTML=engine.innerHTML
guideEngine.onchange=()=>setEngine(guideEngine.selectedIndex)
function syncMotion(){
 document.documentElement.dataset.motion=motionEnabled()?'on':'off'
 for(const el of [$('motion'),$('guideMotion')]){
  el.checked=motionEnabled()
  el.disabled=reducedMotion.matches
  el.title=reducedMotion.matches?'Анимации отключены в системе':''
 }
 if(!motionEnabled())for(const anim of document.getAnimations())anim.cancel()
}
for(const el of [$('motion'),$('guideMotion')])el.onchange=()=>{
 db.motion=el.checked?'on':'off'
 syncMotion()
}
reducedMotion.onchange=syncMotion
syncMotion()
function chooseLook(mode){
 theme(mode)
 for(const id of ['pickAnime','pickGame'])$(id).setAttribute('aria-pressed',String(id.toLowerCase()==='pick'+mode))
}
$('pickAnime').onclick=()=>chooseLook('anime')
$('pickGame').onclick=()=>chooseLook('game')
function showStep(number){
 step=number
 steps.forEach((s,i)=>s.hidden=step!==i)
 $('stepNumber').textContent='TAIL   /   '+(step+1)+' ИЗ 3'
 $('previous').hidden=!step
 $('skip').hidden=step===2
 $('decline').hidden=step!==2||isDefault
 $('decline').textContent=waiting?'Закончить':'Нет, спасибо'
 $('nextStep').textContent=step<2?'Далее →':isDefault?'Готово':waiting?'Открыть ещё раз':(tail.linux||tail.mac)?'Да, выбрать Tail':'Да, открыть Windows'
 $('nextStep').disabled=busy
 dialog.scrollTop=0
 animateUI(steps[step],[{opacity:0,transform:'translateX(12px)'},{opacity:1,transform:'none'}])
}
function openGuide(){
 panel()
 guide.hidden=false
 guideEngine.selectedIndex=engine.selectedIndex
 chooseLook(db.mode)
 showStep(0)
 $('nextStep').focus({preventScroll:true})
}
function finish(){
 db.welcome='done'
 dialog.close()
}
$('skip').onclick=$('decline').onclick=finish
$('tour').onclick=openGuide
$('previous').onclick=()=>showStep(step-1)
const messages={
 default:'Tail уже открывает ссылки HTTP и HTTPS.',
 other:'Выбран другой браузер. Настройки можно изменить позже.',
 unknown:'Проверь выбор в Windows → Приложения → Приложения по умолчанию.',
 unsupported:'Выбор доступен в Windows.',
 opened:'В Windows нажми «Задать по умолчанию» для Tail.',
 error:'Не удалось открыть настройки. Проверь раздел «Приложения по умолчанию» в Windows.'
}
if(tail.linux||tail.mac){
 $('defaultHelp').textContent='Разрешить Tail открывать веб-ссылки по умолчанию?'
 $('chooseDefault').textContent='Сделать браузером по умолчанию'
 messages.unknown=messages.error='Проверь выбор браузера в системных настройках.'
}
if(tail.mac)messages.opened='Подтверди выбор Tail в macOS.'
let request=0
async function browserDefault(choose=false){
 const id=++request
 busy=true
 $('chooseDefault').disabled=$('nextStep').disabled=true
 const result=await tail.browserDefault(choose?'choose':'status').catch(()=>'error')
 if(id!==request)return
 busy=false
 isDefault=result==='default'
 waiting=result==='opened'||(waiting&&result==='other')
 $('chooseDefault').disabled=isDefault
 $('nextStep').disabled=false
 $('guideStatus').textContent=$('defaultStatus').textContent=messages[result]||messages.error
 if(dialog.open&&!guide.hidden&&step===2)showStep(2)
}
$('chooseDefault').onclick=()=>browserDefault(true)
$('nextStep').onclick=()=>{
 if(step<2){
  showStep(step+1)
  if(step===2)browserDefault()
 }else if(isDefault)finish()
 else{
  db.welcome='done'
  browserDefault(true)
 }
}
window.addEventListener('focus',()=>{
 if(waiting&&!busy)browserDefault()
})
dialog.addEventListener('close',()=>{
 if(!guide.hidden){db.welcome='done';guide.hidden=true}
})
window.startWelcome=()=>{
 if(current.web)return
 if(!db.welcome)openGuide()
 const el=document.querySelector('section')
 if(!el)return
 animateUI(el,[{opacity:0,transform:'translateY(16px)'},{opacity:1,transform:'none'}],390)
 animateUI(el.querySelector('.avatar'),[{transform:'rotate(-14deg) scale(.5)'},{transform:'rotate(4deg) scale(1.08)',offset:.7},{transform:'none'}],510)
 animateUI($('links'),[{opacity:0,transform:'translateY(10px)'},{opacity:1,transform:'none'}],300,100)
}
