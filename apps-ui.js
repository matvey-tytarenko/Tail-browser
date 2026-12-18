function appIcon(name){
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=128
 const ctx=canvas.getContext('2d')
 ctx.fillStyle=prefs.accent
 ctx.beginPath();ctx.roundRect(4,4,120,120,32);ctx.fill()
 ctx.fillStyle=ink(prefs.accent)
 ctx.font='bold 76px Segoe UI'
 ctx.textAlign='center';ctx.textBaseline='middle'
 ctx.fillText(Array.from(name.trim())[0]?.toUpperCase()||'T',64,59,96)
 return canvas.toDataURL()
}
async function siteAction(op,data){
 const result=await tail.sites(op,data)
 if(result.error){$('appNote').textContent=result.error;return}
 $('installed').replaceChildren()
 if(op==='install'||op==='open'){dialog.close();return}
 if(!result.apps.length)$('installed').textContent='Здесь появятся установленные сайты.'
 for(const a of result.apps){
  const row=document.createElement('div')
  const launch=document.createElement('button')
  launch.textContent=a.name;launch.title=a.url
  if(a.icon){
   const image=document.createElement('img')
   image.src=a.icon;image.alt='';image.width=image.height=24
   launch.prepend(image)
  }
  launch.onclick=()=>siteAction('open',{id:a.id})
  const remove=document.createElement('button')
  remove.textContent='Удалить'
  remove.onclick=()=>{
   if(confirm('Удалить «'+a.name+'» и ярлык с рабочего стола? Данные сайта сохранятся.'))siteAction('remove',{id:a.id})
  }
  row.append(launch,remove);$('installed').append(row)
 }
}
function openApps(manage=false){
 panel()
 $('appPanel').hidden=false
 const url=current?.url||''
 const allowed=/^https?:\/\//i.test(url)&&!current.error
 $('installSite').hidden=manage||!allowed
 $('appNote').textContent=manage||allowed?'':'Откройте сайт и выберите в меню «Установить как приложение».'
 $('appName').value=allowed?new URL(url).hostname.replace(/^www\./,'').split('.')[0]:''
 $('appUrl').textContent=url
 siteAction('list')
}
$('installSite').onsubmit=async e=>{
 e.preventDefault()
 const name=$('appName').value.trim()
 if(!name)return
 $('installButton').disabled=true
 $('appNote').textContent='Загружаем значок сайта…'
 try{await siteAction('install',{url:$('appUrl').textContent,name,icon:appIcon(name)})}
 finally{$('installButton').disabled=false}
}
$('menu').onclick=()=>send('menu')
let section,records=[],poll
function downloadActions(row){
 const actions=document.createElement('div')
 actions.className='downloadActions'
 for(const [action,label] of [['open','Открыть файл'],['show','Показать в папке'],['trash','Переместить файл в корзину']]){
  const button=document.createElement('button')
  button.dataset.fileAction=action
  button.title=label
  button.setAttribute('aria-label',label+' — '+row.title)
  if(action==='trash'){
   button.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/></svg>'
  }else button.textContent=label
  button.onclick=async()=>{
   button.disabled=true
   try{
    const error=await tail.records('downloads',action,row.id)
    if(error)alert(error)
    else if(action==='trash'&&section==='downloads')await loadRecords()
   }finally{button.disabled=false}
  }
  actions.append(button)
 }
 return actions
}
function drawRecords(){
 const box=$('records')
 const query=$('filter').value.toLowerCase().trim()
 box.replaceChildren()
 for(const row of records){
  if(!(row.title+' '+(row.url||'')).toLowerCase().includes(query))continue
  const b=document.createElement(row.url?'button':'div')
  b.textContent=row.title
  const info=document.createElement('small')
  info.textContent=new Date(row.time).toLocaleString('ru')+' · '+(row.url||row.state)
  b.append(info)
  b.title=row.url||row.title
  if(row.url)b.onclick=()=>{dialog.close();send('go',row.url)}
  else{
   b.className='downloadRow'
   if(row.available&&row.risk){
    const warning=document.createElement('small')
    warning.className='downloadWarning'
    warning.textContent='⚠ Осторожно! '+row.risk
    b.append(warning)
   }
   if(row.available)b.append(downloadActions(row))
  }
  box.append(b)
 }
 if(!box.childElementCount)box.textContent=query?'Совпадений нет':'Список пуст'
 $('clearRecords').disabled=!records.length
}
async function loadRecords(action){
 const type=section
 const rows=await tail.records(type,action)
 if(section!==type||$('library').hidden||!dialog.open)return
 records=rows
 drawRecords()
 clearTimeout(poll)
 if(type==='downloads'&&records.some(r=>/Ожидание|Загрузка|Пауза|Проверка|%/.test(r.state)))poll=setTimeout(loadRecords,700)
}
$('filter').oninput=drawRecords
$('clearRecords').onclick=()=>{
 if(confirm(section==='history'?'Очистить историю посещений?':'Очистить список загрузок? Файлы останутся на диске.'))loadRecords('clear')
}
tail.menu(type=>{
 if(type==='settings')return panel()
 if(type==='apps'||type==='installed')return openApps(type==='installed')
 panel()
 section=type
 $('library').hidden=false
 $('libraryTitle').textContent=type==='history'?'История':'Загрузки'
 $('filter').value=''
 $('filter').focus()
 loadRecords()
})

