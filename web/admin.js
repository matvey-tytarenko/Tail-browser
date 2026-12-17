'use strict'
const get=id=>document.getElementById(id)
let token='',cursor='',version=0
const message=get('message')
const alerts=get('alerts'),info=get('alertInfo')
let timer,enabled=false,notice
const seen=new Set()
function toggle(value,hint){
 enabled=value
 alerts.setAttribute('aria-pressed',String(enabled))
 alerts.textContent=enabled?'Отключить уведомления Windows':'Включить уведомления Windows'
 info.textContent=hint||(enabled?'Уведомления включены. Оставьте панель открытой.':'Уведомления работают, пока панель открыта. Окно можно свернуть.')
 if(!enabled){notice?.close();notice=null}
}
alerts.onclick=async()=>{
 if(enabled){toggle(false);try{localStorage.removeItem('tail.admin.alerts')}catch{};return}
 if(!window.Notification)return toggle(false,'Этот браузер не поддерживает уведомления.')
 const session=token
 try{
  const permission=await Notification.requestPermission()
  if(!session||session!==token)return
  if(permission!=='granted')return toggle(false,'Разрешите уведомления в настройках сайта и повторите попытку.')
  toggle(true)
  try{localStorage.setItem('tail.admin.alerts','on')}catch{}
 }catch{toggle(false,'Не удалось включить уведомления. Проверьте разрешения сайта.')}
}
function notify(count){
 if(!enabled||!count)return
 try{
  if(Notification.permission!=='granted')return toggle(false,'Доступ к уведомлениям отключён в браузере.')
  notice=new Notification('Tail · Новые отзывы',{body:count===1?'Получен новый отзыв. Открыть панель':'Новых отзывов: '+count+'. Открыть панель',icon:'/fox.png',tag:'tail-reviews'})
  notice.onclick=()=>{window.focus();window.scrollTo(0,0);notice?.close()}
  notice.onerror=()=>toggle(false,'Windows не показала уведомление. Проверьте настройки уведомлений.')
 }catch{toggle(false,'Не удалось показать уведомление.')}
}
function logout(){
 clearTimeout(timer)
 seen.clear()
 toggle(false)
 version++
 token=cursor=''
 get('login').reset()
 get('login').hidden=false
 get('inbox').hidden=get('exit').hidden=true
 get('items').replaceChildren()
 get('summary').textContent=message.textContent=''
}
function card(row){
 const el=document.createElement('article')
 const stars=document.createElement('strong')
 stars.textContent='★'.repeat(row.rating)+'☆'.repeat(5-row.rating)
 stars.setAttribute('aria-label',row.rating+' из 5')
 const time=document.createElement('time')
 time.textContent=new Date(row.date).toLocaleString('ru')
 const text=document.createElement('p')
 text.textContent=row.text||'Без комментария'
 el.append(stars,time,text)
 return el
}
async function load(append=false,background=false){
 clearTimeout(timer)
 const first=get("inbox").hidden
 const current=++version
 if(!background)message.textContent='Загружаем…'
 try{
  const r=await fetch('/api/reviews?list=1&cursor='+encodeURIComponent(append?cursor:''),{
   headers:{Authorization:'Bearer '+token},cache:'no-store',signal:AbortSignal.timeout(15000)})
  if(current!==version)return
  if(r.status===503){message.textContent='Сервер отзывов пока недоступен. Проверьте настройки Firebase и ключ администратора.';return}
  if(r.status===401){logout();message.textContent='Неверный ключ.';return}
  if(!r.ok)throw Error()
  const data=await r.json()
  if(current!==version)return
  get('login').reset()
  get('login').hidden=true
  get('inbox').hidden=get('exit').hidden=false
  if(first){
   try{toggle(window.Notification&&Notification.permission==='granted'&&localStorage.getItem('tail.admin.alerts')==='on')}catch{}
  }
  const fresh=data.reviews.filter(row=>!seen.has(row.id))
  const items=get('items')
  if(first||append){
   items.append(...fresh.map(card))
   cursor=data.cursor
  }else{
   items.prepend(...fresh.map(card))
   notify(fresh.length)
   if(fresh.length===data.reviews.length&&data.cursor)cursor=data.cursor
  }
  for(const row of fresh)seen.add(row.id)
  get('more').hidden=!cursor
  const count=get('items').childElementCount
  get('summary').textContent='Показано отзывов — '+count
  message.textContent=count?'':'Здесь появятся первые отзывы.'
 }catch{if(current===version)message.textContent='Не удалось загрузить отзывы. Проверьте подключение и настройки сервера.'}
 finally{
  if(current===version&&token&&!get('inbox').hidden)timer=setTimeout(()=>load(false,true),30000)
 }
}
get('login').onsubmit=e=>{e.preventDefault();token=get('key').value;load()}
get('exit').onclick=logout
get('refresh').onclick=()=>load()
get('more').onclick=()=>load(true)
window.addEventListener('pagehide',logout)
