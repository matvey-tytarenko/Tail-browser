'use strict'
const get=id=>document.getElementById(id)
let token='',cursor='',version=0
const message=get('message')
function logout(){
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
async function load(append=false){
 const current=++version
 message.textContent='Загружаем…'
 try{
  const r=await fetch('/api/reviews?list=1&cursor='+encodeURIComponent(append?cursor:''),{
   headers:{Authorization:'Bearer '+token},cache:'no-store',signal:AbortSignal.timeout(15000)})
  if(current!==version)return
  if(r.status===401){logout();message.textContent='Неверный ключ.';return}
  if(!r.ok)throw Error()
  const data=await r.json()
  if(current!==version)return
  get('login').reset()
  get('login').hidden=true
  get('inbox').hidden=get('exit').hidden=false
  if(!append)get('items').replaceChildren()
  get('items').append(...data.reviews.map(card))
  cursor=data.cursor
  get('more').hidden=!cursor
  const count=get('items').childElementCount
  get('summary').textContent='Показано отзывов — '+count
  message.textContent=count?'':'Здесь появятся первые отзывы.'
 }catch{if(current===version)message.textContent='Не удалось загрузить отзывы. Проверьте подключение и настройки сервера.'}
}
get('login').onsubmit=e=>{e.preventDefault();token=get('key').value;load()}
get('exit').onclick=logout
get('refresh').onclick=()=>load()
get('more').onclick=()=>load(true)
window.addEventListener('pagehide',logout)
