const sitePicker=$('permissionSite')
let permissionVersion=0
async function renderPermissions(change){
 const version=++permissionVersion
 const data=await tail.permissions(change)
 if(version!==permissionVersion)return
 const origins=[...new Set([data.current,...Object.keys(data.sites)].filter(Boolean))]
 const previous=sitePicker.value
 sitePicker.replaceChildren(...origins.map(site=>new Option(site,site)))
 if(origins.includes(previous))sitePicker.value=previous
 sitePicker.hidden=!origins.length
 $('forgetPermissions').disabled=!Object.keys(data.sites).length
 $('permissionHint').textContent=data.error?'Не удалось сохранить выбор на диске.':origins.length?'Разрешения относятся к указанному адресу.':'Открой HTTPS-сайт или сохрани выбор при запросе доступа.'
 function rows(box,site){
  box.replaceChildren()
  for(const [kind,name] of Object.entries(data.labels)){
   const row=document.createElement('label')
   const select=document.createElement('select')
   const denied=data.blocked.includes(kind)
   select.add(new Option('Спрашивать','ask'))
   if(site)select.add(new Option('Разрешить','allow'))
   select.add(new Option('Запретить','block'))
   select.value=denied?'block':data.sites[site]?.[kind]||'ask'
   select.disabled=!!site&&denied
   select.onchange=()=>renderPermissions({site,kind,mode:select.value})
   row.append(name,select);box.append(row)
  }
 }
 rows($('permissionRules'),null)
 $('exceptions').replaceChildren()
 if(sitePicker.value)rows($('exceptions'),sitePicker.value)
}
$('privacy').ontoggle=()=>{
 if($('privacy').open){sitePicker.replaceChildren();renderPermissions()}
}
sitePicker.onchange=()=>renderPermissions()
$('forgetPermissions').onclick=()=>{
 if(confirm('Удалить все сохранённые решения для сайтов? Общие запреты останутся.'))renderPermissions({reset:true})
}
dialog.addEventListener('close',()=>{$('privacy').open=false})

for(const op of ['import','clear']){
 $(op+'Passwords').onclick=async()=>{
  $('passwordStatus').textContent=await tail.passwords(op)
 }
}
