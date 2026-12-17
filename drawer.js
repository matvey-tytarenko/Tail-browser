(()=>{
 const drawer=document.createElement('aside')
 drawer.id='drawer'
 drawer.hidden=true
 drawer.setAttribute('aria-label','Меню Tail')
 document.body.append(drawer)
 const paths={
  shield:'M12 2 3 6v6q1 7 9 10 8-3 9-10V6zM8 12l3 3 5-6',
  translator:'M2 5h12M8 2v3m3 0q-1 8-9 12m3-9q2 5 6 7m1 6 5-12 5 12m-8-4h6',
  reload:'M20 5v6h-6m6 0a8 8 0 1 0-2 7',
  dismiss:'M6 6l12 12M6 18L18 6',back:'M15 5l-7 7 7 7',
  fillLogin:'M14 8a5 5 0 1 1 2 4L7 21H3v-4l9-9zM18 7h.01',
  private:'M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z',
  history:'M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v5l4 2',
  downloads:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  apps:'M13 4H4v16h16v-9M19 2v8m-4-4h8',
  installed:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  extensions:'M4 4h6a3 3 0 1 1 6 0h4v6a3 3 0 1 1 0 6v4h-6a3 3 0 1 0-6 0H4v-6a3 3 0 1 0 0-6z',
  settings:'M3 7h4m5 0h9M3 17h10m5 0h3M7 7a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0M13 17a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0',
  store:'M5 5h14l3 6H2zM5 11v9h14v-9m-9 9v-5h4v5',
  remove:'M4 6h16M9 6V3h6v3m-9 0 1 15h10l1-15M10 10v7m4-7v7'
 }
 function element(tag,parent,text){
  const node=document.createElement(tag)
  if(text)node.textContent=text
  parent.append(node)
  return node
 }
 function action(parent,key,label,fn,compact=false,hint=''){
  const b=element('button',parent)
  b.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[key]+'"/></svg>'
  b.title=label
  b.setAttribute('aria-label',label)
  if(!compact)element('span',b,label)
  if(hint)element('kbd',b,hint)
  b.onclick=fn
  return b
 }
 function header(title,back,width=312){
  drawer.style.width=width+'px'
  drawer.replaceChildren()
  const top=element('div',drawer)
  top.className='drawerTop'
  if(back)action(top,'back','Назад',back,true)
  else top.innerHTML='<svg viewBox="0 0 64 64"><use href="#fox"/></svg>'
  element('span',top,title)
  action(top,'dismiss','Закрыть',()=>send('dismiss'),true)
  drawer.scrollTop=0
 }
 function menu(){
  header('Tail')
  const row=(key,label,hint,fn)=>action(drawer,key,label,fn||(()=>send(key)),false,hint)
  element('small',drawer,'Библиотека')
  row('private','Окно инкогнито','Ctrl+Shift+N')
  row('history','История','Ctrl+H')
  row('downloads','Загрузки','Ctrl+J')
  element('small',drawer,'Инструменты')
  row('shield','Блокировка рекламы','›',shield)
  row('translator','Переводчик','›',()=>translator())
  row('extensions','Расширения','›',()=>extensions())
  row('fillLogin','Заполнить пароль','Ctrl+Shift+L')
  row('installed','Мои приложения')
  row('apps','Установить как приложение').disabled=!/^https?:/.test(current?.url)||!!current.error
  element('hr',drawer)
  row('settings','Настройки')
 }
 async function shield(){
  header('Защита Tail',menu)
  const data=await tail.tools('shield')
  if(!data||drawer.hidden||!drawer.querySelector('.drawerTop span')?.textContent.includes('Защита'))return
  const {site,count,enabled,allowed,rules}=data
  const card=element('div',drawer)
  card.className='shieldCount'
  element('strong',card,String(count))
  element('p',card,'Рекламных запросов заблокировано на странице')
  element('small',drawer,site||'Открой сайт для настройки')
  async function change(op){
   await tail.tools(op,site)
   shield()
  }
  if(site)action(drawer,'shield',allowed?'Включить на сайте':'Выключить на сайте',()=>change('site')).disabled=!enabled
  action(drawer,'settings',enabled?'Отключить везде':'Включить защиту',()=>change('global'))
  if(site)action(drawer,'reload','Обновить страницу',()=>{send('dismiss');send('reload')})
  element('p',drawer,'После изменения защиты обнови открытые страницы. Локальных правил фильтрации — '+rules.toLocaleString('ru')+'.')
 }
 function translator(selection=''){
  header('Переводчик',menu)
  const area=element('div',drawer)
  area.className='translateBox'
  const langs=element('select',area)
  langs.setAttribute('aria-label','Направление перевода')
  langs.add(new Option('Английский → Русский','ru'))
  langs.add(new Option('Русский → Английский','en'))
  langs.value=db.targetLanguage==='en'?'en':'ru'
  langs.onchange=()=>{db.targetLanguage=langs.value}
  const page=element('button',area,'Перевести страницу')
  page.className='launchExtension'
  const restore=element('button',area,'Показать оригинал')
  page.disabled=restore.disabled=!/^https?:/.test(current?.url)
  const input=element('textarea',area)
  input.placeholder='Введи или вставь текст'
  input.maxLength=5000
  input.value=selection.slice(0,5000)
  const text=element('button',area,'Перевести текст')
  const result=element('output',area)
  result.id='translationResult'
  result.setAttribute('aria-live','polite')
  element('p',area,'Офлайн · Текст остаётся на устройстве')
  const id=current?.id
  let running=false
  async function start(op){
   if(running){await tail.tools('stop',null,null,id);return}
   running=true
   const busy=op!=='restore'
   page.disabled=true
   text.disabled=langs.disabled=true
   result.textContent=busy?'Загружаю модель…':''
   restore.disabled=false
   restore.textContent=busy?'Остановить':'Показать оригинал'
   try{
    const reply=await tail.tools(op,langs.value,input.value,id)
    if(busy)result.textContent=reply?.error||reply?.text||(reply?.count?'Готово'+(reply.limited?' · Переведена часть страницы':''):'Нет текста для перевода')
   }catch{result.textContent='Не удалось перевести. Попробуй ещё раз.'}
   finally{
    running=false
    page.disabled=restore.disabled=!/^https?:/.test(current?.url)
    restore.textContent='Показать оригинал'
    text.disabled=langs.disabled=false
   }
  }
  page.onclick=()=>start('page')
  restore.onclick=()=>start('restore')
  text.onclick=()=>start('text')
  if(selection){
   langs.value=/[а-яё]/i.test(selection)?'en':'ru'
   start('text')
  }
 }
 tail.translating(p=>{
  const label=$('translationResult')
  if(label)label.textContent='Перевожу страницу · '+p+'%'
 })
 let revision=0
 async function extensions(op='list',id){
  const request=++revision
  header('Расширения',menu)
  action(drawer,'store','Chrome Web Store',()=>send('store'),false,'↗')
  try{
   const items=await tail.extensions(op,id)
   if(request!==revision||drawer.hidden||!items)return
   element('small',drawer,'Установлено · '+items.length)
   if(!items.length)element('p',drawer,'Выбери расширение в магазине и нажми «Установить в Tail» на панели адреса.')
   for(const item of items){
    const card=element('div',drawer)
    card.className='extensionCard'
    const title=element('strong',card,item.name)
    title.title=item.name
    if(item.builtin)element('small',card,'Встроено · HDrezka и Dream Cast')
    const controls=element('div',card)
    if(item.popup){
     const open=element('button',controls,'Открыть')
     open.className='launchExtension'
     open.onclick=async()=>{
      if(await tail.extensions('open',item.id))header(item.name,()=>extensions('back'),400)
     }
    }else if(item.enabled)element('span',controls,'Фоновое')
    element('button',controls,item.enabled?'Отключить':'Включить').onclick=()=>extensions(item.enabled?'disable':'enable',item.id)
    if(!item.builtin)action(controls,'remove','Удалить',()=>extensions('remove',item.id),true)
   }
  }catch{element('p',drawer,'Не удалось изменить расширение. Проверь совместимость с Tail.')}
 }
 tail.drawer(state=>{
  revision++
  drawer.hidden=!state
  $('menu').setAttribute('aria-expanded',String(!!state))
  if(!state)return
  if(dialog.open)dialog.close()
  if(state.selection||state.translator)translator(state.selection)
  else menu()
  animateUI(drawer,[{opacity:0,transform:'translateX(16px)'},{opacity:1,transform:'none'}],170)
  drawer.tabIndex=-1
  drawer.focus({preventScroll:true})
 })
 document.addEventListener('pointerdown',e=>{
  if(!drawer.hidden&&!drawer.contains(e.target)&&!e.target.closest('#menu'))send('dismiss')
 })
 document.addEventListener('keydown',e=>{
  if(drawer.hidden)return
  if(e.key==='Escape'){send('dismiss');$('menu').focus()}
  if(e.target.matches('textarea,select'))return
  if(!['ArrowDown','ArrowUp'].includes(e.key))return
  const items=[...drawer.querySelectorAll('button:enabled')]
  const i=items.indexOf(document.activeElement)
  items[(i+(e.key==='ArrowDown'?1:-1)+items.length)%items.length]?.focus()
  e.preventDefault()
 })
})()
