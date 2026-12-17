const send=window.privateTail.send
const address=document.querySelector('input'),nav=document.querySelector('nav')
let current
for(const button of document.querySelectorAll('[data-op]'))button.onclick=()=>send(button.dataset.op)
document.querySelector('form').onsubmit=e=>{
 e.preventDefault()
 const s=address.value.trim()
 if(!s)return
 const url=URL.parse(/^https?:\/\//i.test(s)?s:'https://'+s)
 const direct=url&&!url.username&&!url.password&&(url.hostname.includes('.')||url.hostname==='localhost'||url.hostname.startsWith('['))
 address.blur()
 send('go',direct?url.href:'https://duckduckgo.com/?q='+encodeURIComponent(s))
}
window.privateTail.address(()=>{address.focus();address.select()})
window.privateTail.tabs(tabs=>{
 const t=tabs.find(t=>t.active)
 if(!t)return
 if(current!==t.id||document.activeElement!==address)address.value=t.url||''
 current=t.id
 document.querySelector('main').hidden=!!t.url
 for(const op of ['back','forward'])document.querySelector('[data-op='+op+']').disabled=!t[op]
 const reload=document.querySelector('[data-op=reload]')
 reload.textContent=t.loading?'×':'↻'
 reload.title=t.loading?'Остановить':'Обновить'
 nav.replaceChildren()
 for(const tab of tabs){
  const row=document.createElement('div')
  const title=document.createElement('button'),close=document.createElement('button')
  title.textContent=title.title=tab.title
  title.onclick=()=>send('select',tab.id)
  close.textContent='×';close.title='Закрыть вкладку'
  close.onclick=()=>send('close',tab.id)
  row.append(title,close);nav.append(row)
  if(tab.active)row.className='on'
 }
 nav.querySelector('.on')?.scrollIntoView({inline:'nearest'})
})
