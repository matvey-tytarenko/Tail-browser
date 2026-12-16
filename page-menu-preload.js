const {ipcRenderer}=require('electron')
const paths={
 back:'M20 12H4m7-7-7 7 7 7',forward:'M4 12h16m-7-7 7 7-7 7',
 reload:'M20 4v7h-7m7 0a8 8 0 1 0-2 7',
 copy:'M10 14a5 5 0 0 0 7 0l4-4a5 5 0 0 0-7-7l-2 2M14 10a5 5 0 0 0-7 0l-4 4a5 5 0 0 0 7 7l2-2',
 print:'M6 9V3h12v6M6 17H3V9h18v8h-3M6 14h12v7H6zM17 11h1',
 translate:'M2 5h12M8 2v3m3 0q-1 8-9 12m3-9q2 5 6 7m1 6 5-12 5 12m-8-4h6',
 dev:'M7 6l-6 6 6 6m10-12 6 6-6 6m-3-15-4 18',
 inspect:'M9 3H3v6m12-6h6v6M3 15v6h6m1-11 11 4-5 2-2 5z',
 selector:'M10 3 6 21M18 3l-4 18M3 9h18M2 15h18',
 source:'M5 3h10l4 4v14H5zM14 3v5h5M9 12l-2 2 2 2m6-4 2 2-2 2',
 tools:'M3 4h18v16H3zM6 9l3 3-3 3m6 0h5',
 hard:'M13 2 4 14h7l-1 8 10-13h-8z'
}
const svg=id=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[id]+'"/></svg>'
ipcRenderer.on('display',(_,data)=>{
 const main=document.querySelector('main'),nav=document.querySelector('nav')
 const {theme,back,forward,source}=data
 for(const key of ['accent','panel','fg'])main.style.setProperty('--'+key,theme[key])
 main.style.setProperty('--radius',theme.radius+'px')
 function item(id,label,shortcut='',disabled=false,compact=false){
  const button=document.createElement('button')
  button.id=id
  button.setAttribute('role','menuitem')
  button.setAttribute('aria-label',label)
  button.disabled=disabled
  button.innerHTML=svg(id)
  if(compact)button.title=label+(shortcut?' · '+shortcut:'')
  else{
   button.append(label)
   const k=document.createElement('kbd')
   k.textContent=shortcut
   button.append(k)
  }
  button.onclick=()=>ipcRenderer.send('choose',id)
  ;(compact?nav:main).append(button)
 }
 item('back','Назад','Alt+←',!back,true)
 item('forward','Вперёд','Alt+→',!forward,true)
 item('reload','Обновить','Ctrl+R',false,true)
 item('copy','Копировать адрес страницы','',false,true)
 item('translate','Перевести страницу','',!source)
 item('print','Печать','Ctrl+P')
 const label=document.createElement('small')
 label.innerHTML=svg('dev')+'Разработка'
 main.append(label)
 item('inspect','Проверить элемент')
 item('selector','Копировать CSS-селектор')
 item('source','Исходный код страницы','Ctrl+U',!source)
 item('tools','Инструменты разработчика','F12')
 item('hard','Обновить без кеша','Ctrl+Shift+R')
 if(theme.motion)main.animate([{opacity:0,transform:'scale(.97)'},{opacity:1,transform:'scale(1)'}],{duration:115,easing:'ease-out'})
 ipcRenderer.send('sized',main.offsetHeight+16)
})
window.addEventListener('keydown',e=>{
 if(e.key==='Escape'){ipcRenderer.send('choose','dismiss');return}
 if(!['ArrowDown','ArrowUp','ArrowLeft','ArrowRight','Home','End','Tab'].includes(e.key))return
 e.preventDefault()
 const buttons=[...document.querySelectorAll('button:enabled')]
 const i=buttons.indexOf(document.activeElement)
 const prev=['ArrowUp','ArrowLeft'].includes(e.key)||e.shiftKey
 const index=e.key==='Home'?0:e.key==='End'?buttons.length-1:i<0?(prev?buttons.length-1:0):(i+(prev?-1:1)+buttons.length)%buttons.length
 buttons[index].focus()
})
window.addEventListener('contextmenu',e=>e.preventDefault())
window.addEventListener('pointerdown',e=>{if(!e.target.closest('main'))ipcRenderer.send('choose','dismiss')})
