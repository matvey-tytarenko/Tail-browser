(()=>{
 const drawer=document.createElement('aside')
 drawer.id='drawer'
 drawer.hidden=true
 drawer.setAttribute('aria-label','Меню Tail')
 document.body.append(drawer)
 const paths={
  dismiss:'M6 6l12 12M6 18L18 6',back:'M15 5l-7 7 7 7',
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
  row('history','История','Ctrl+H')
  row('downloads','Загрузки','Ctrl+J')
  element('small',drawer,'Инструменты')
  row('extensions','Расширения','›',()=>extensions())
  row('installed','Мои приложения')
  row('apps','Установить как приложение').disabled=!/^https?:/.test(current?.url)||!!current.error
  element('hr',drawer)
  row('settings','Настройки')
 }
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
    const controls=element('div',card)
    if(item.popup){
     const open=element('button',controls,'Открыть')
     open.className='launchExtension'
     open.onclick=async()=>{
      if(await tail.extensions('open',item.id))header(item.name,()=>extensions('back'),400)
     }
    }else if(item.enabled)element('span',controls,'Фоновое')
    element('button',controls,item.enabled?'Отключить':'Включить').onclick=()=>extensions(item.enabled?'disable':'enable',item.id)
    action(controls,'remove','Удалить',()=>extensions('remove',item.id),true)
   }
  }catch{element('p',drawer,'Не удалось изменить расширение. Проверь совместимость с Tail.')}
 }
 tail.drawer(state=>{
  revision++
  drawer.hidden=!state
  $('menu').setAttribute('aria-expanded',String(!!state))
  if(!state)return
  if(dialog.open)dialog.close()
  menu()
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
  if(!['ArrowDown','ArrowUp'].includes(e.key))return
  const items=[...drawer.querySelectorAll('button:enabled')]
  const i=items.indexOf(document.activeElement)
  items[(i+(e.key==='ArrowDown'?1:-1)+items.length)%items.length]?.focus()
  e.preventDefault()
 })
})()
