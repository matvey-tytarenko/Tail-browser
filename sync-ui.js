;(()=>{
 const box=$('profileSync'),status=$('syncStatus'),phrase=$('syncPhrase'),logins=$('syncLogins')
 const keys=['links','mode','engine','timer','motion','light','style-game','style-anime']
 let connected=false,busy=false
 function apply(preferences){
  for(const key of keys)if(typeof preferences[key]==='string')db.setItem(key,preferences[key])
  if(preferences.links){links.splice(0,links.length,...JSON.parse(db.links));render()}
  setEngine(Number(db.engine)||0)
  $('timer').value=db.timer||'0'
  $('timer').onchange()
  $('light').checked=db.light==='true'
  theme(db.mode||'anime')
  refreshStyle()
  syncMotion()
 }
 async function run(op){
  if(busy)return
  const needsPhrase=['connect','export','import'].includes(op)
  if(needsPhrase&&phrase.value.length<12){status.textContent='Введи фразу восстановления от 12 символов.';phrase.focus();return}
  busy=true
  box.querySelectorAll('button').forEach(button=>button.disabled=true)
  if(op!=='auto')status.textContent=op==='connect'?'Подтверди вход в системном браузере…':'Подожди…'
  try{
   const preferences=Object.fromEntries(keys.map(key=>[key,db.getItem(key)]))
   const data={preferences,include:logins.checked}
   if(needsPhrase){data.phrase=phrase.value;phrase.value=''}
   const result=await tail.profileSync(op,data)
   if(result.connected!==undefined){
    connected=result.connected
    $('syncConnect').hidden=connected
    $('syncDisconnect').hidden=$('syncSave').hidden=!connected
    $('syncImport').hidden=connected
    logins.disabled=connected
    logins.checked=!!result.include
   }
   if(result.message)status.textContent=result.message
   if(result.preferences){
    apply(result.preferences)
    status.textContent='Профиль восстановлен.'+(result.skipped?' Пропущено расширений: '+result.skipped+'.':'')+(result.excluded?' Пароли не импортированы.':'')+(op==='connect'&&!connected?' Автосохранение не включено, чтобы сохранить полную копию.':'')
   }
   if(result.connected&&result.sessionOnly&&op!=='auto')status.textContent+=' В этом сеансе нет защищённого хранилища. После перезапуска войди снова.'
  }catch{status.textContent='Не удалось завершить операцию с профилем.'}
  finally{busy=false;box.querySelectorAll('button').forEach(button=>button.disabled=false)}
 }
 for(const name of ['Connect','Save','Disconnect','Import','Export'])$('sync'+name).onclick=()=>run(name.toLowerCase())
 dialog.addEventListener('close',()=>{phrase.value=''})
 run('status')
 setInterval(()=>{if(connected)run('auto')},300000)
})()
