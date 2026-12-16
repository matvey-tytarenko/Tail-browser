const checkButton=$('checkUpdates')
const badge=$('updateBadge')
const autoCheck=$('autoUpdates')
let nextCheck
async function checkVersion(){
 checkButton.disabled=true
 $('versionInfo').textContent='Проверяю обновления…'
 try{
  const {current,available,failed}=await tail.updates('check')
  badge.hidden=!available
  $('openRelease').hidden=!available
  if(available)badge.textContent='↑ Доступно обновление '+available
  $('versionInfo').textContent='Tail '+current+' · '+(available?'Доступна версия '+available:failed?'Не удалось проверить обновления':'Установлена актуальная версия')
 }catch{$('versionInfo').textContent='Не удалось проверить обновления'}
 finally{checkButton.disabled=false;scheduleCheck(4*60*60*1000)}
}
function scheduleCheck(ms){
 clearTimeout(nextCheck)
 if(autoCheck.checked)nextCheck=setTimeout(checkVersion,ms)
}
autoCheck.checked=db.autoUpdates!=='off'
autoCheck.onchange=()=>{
 db.autoUpdates=autoCheck.checked?'on':'off'
 scheduleCheck(1000)
}
checkButton.onclick=checkVersion
badge.onclick=$('openRelease').onclick=async()=>{
 badge.disabled=checkButton.disabled=$('openRelease').disabled=true
 const title=badge.textContent
 try{
  const error=await tail.updates('install')
  if(error&&confirm(error+'\n\nОткрыть страницу релиза?'))await tail.updates('open')
 }catch{alert('Не удалось запустить обновление. Проверьте соединение и повторите попытку.')}
 finally{
  badge.textContent=title
  badge.disabled=checkButton.disabled=$('openRelease').disabled=false
  $('openRelease').textContent='Обновить'
 }
}
tail.progress(p=>badge.textContent=$('openRelease').textContent=typeof p==='string'?p:p===100?'Проверка…':'Загрузка '+p+'%')
tail.state(rows=>{
 const url=rows.find(t=>t.active)?.url||''
 $('extensionInstall').hidden=!/^https:\/\/chromewebstore\.google\.com\/detail\/(?:[^/]+\/)?[a-p]{32}\/?(?:[?#]|$)/.test(url)
})
$('extensionInstall').onclick=()=>tail.send('extension')
scheduleCheck(6000)
